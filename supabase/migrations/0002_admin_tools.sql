-- Admin tools: undo a change, undo everything one person did, and merge two entries of one person.
-- Run once, after 0001_init.sql. Safe while the app is in use.

begin;

-- As before, a member never decides created_by. New: the functions below run as the table owner and
-- may put back a deleted row under its original author.
create or replace function public.stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    new.created_by := case when tg_op = 'INSERT' then auth.uid() else old.created_by end;
  elsif tg_op = 'INSERT' and new.created_by is null then
    new.created_by := auth.uid();
  end if;
  new.updated_at := now();
  return new;
end $$;

-- Puts one row back as it was before a change. Refuses if the row was changed again since, so a
-- later correction by someone else is never lost. Not callable by clients.
create function public.undo_row(h public.history) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ignored constant text[] := array['updated_at', 'created_by'];
  now_row jsonb;
  person public.people;
  pair public.chavrutot;
begin
  if h.table_name = 'people' then
    select to_jsonb(p) into now_row from public.people p where p.id = h.row_id for update;
  else
    select to_jsonb(c) into now_row from public.chavrutot c where c.id = h.row_id for update;
  end if;
  if (now_row - ignored) is distinct from (h.new_row - ignored) then
    raise exception 'changed since';
  end if;

  if h.table_name = 'people' then
    person := jsonb_populate_record(null::public.people, h.old_row);
    if h.action = 'INSERT' then
      delete from public.people where id = h.row_id;
    elsif h.action = 'UPDATE' then
      update public.people set first_name = person.first_name, last_name = person.last_name,
        is_rabbi = person.is_rabbi, machzor = person.machzor where id = h.row_id;
    else
      person.created_by := (select id from auth.users where id = person.created_by);
      insert into public.people select person.*;
    end if;
  else
    pair := jsonb_populate_record(null::public.chavrutot, h.old_row);
    if h.action = 'INSERT' then
      delete from public.chavrutot where id = h.row_id;
    elsif h.action = 'UPDATE' then
      update public.chavrutot set person_a = pair.person_a, person_b = pair.person_b,
        from_year = pair.from_year, to_year = pair.to_year, seder = pair.seder,
        same_shiur = pair.same_shiur, topic = pair.topic where id = h.row_id;
    else
      pair.created_by := (select id from auth.users where id = pair.created_by);
      insert into public.chavrutot select pair.*;
    end if;
  end if;
end $$;

create function public.undo_change(change_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare h public.history;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into h from public.history where id = change_id;
  if h.id is null then raise exception 'no such change'; end if;
  perform public.undo_row(h);
end $$;

-- Undoes this change and every later one by the same person, newest first. What cannot be undone,
-- because someone else changed it since or it is still in use, is skipped and counted.
create function public.undo_from(change_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  h public.history;
  undone int := 0;
  skipped int := 0;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  for h in
    select later.* from public.history later join public.history first on first.id = change_id
    where later.id >= first.id and later.changed_by = first.changed_by
    order by later.id desc
  loop
    begin
      perform public.undo_row(h);
      undone := undone + 1;
    exception when others then
      skipped := skipped + 1;
    end;
  end loop;
  return jsonb_build_object('undone', undone, 'skipped', skipped);
end $$;

-- For someone who was entered twice: moves every chavruta of `extra` to `keep` and deletes `extra`.
-- Where both had the same chavruta in overlapping years, one row covering all the years remains.
create function public.merge_people(keep uuid, extra uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.chavrutot;
  other uuid;
  a uuid;
  b uuid;
  twins uuid[];
  lo int;
  hi int;
  topics text;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if keep = extra or (select count(*) from public.people where id in (keep, extra)) <> 2 then
    raise exception 'needs two people';
  end if;
  if exists (select 1 from public.chavrutot where person_a = least(keep, extra) and person_b = greatest(keep, extra)) then
    raise exception 'learned together'; -- so they are two different people
  end if;

  for c in select * from public.chavrutot where extra in (person_a, person_b) order by id loop
    other := case when c.person_a = extra then c.person_b else c.person_a end;
    a := least(keep, other);
    b := greatest(keep, other);
    select array_agg(x.id), least(c.from_year, min(x.from_year)), greatest(c.to_year, max(x.to_year)),
           string_agg(distinct nullif(x.topic, ''), ', ') filter (where x.topic <> c.topic)
      into twins, lo, hi, topics
      from public.chavrutot x
      where x.person_a = a and x.person_b = b and x.seder is not distinct from c.seder
        and ((x.from_year is null and c.from_year is null)
          or int4range(x.from_year, x.to_year, '[]') && int4range(c.from_year, c.to_year, '[]'))
        and (x.from_year is null) = (c.from_year is null);
    delete from public.chavrutot where id = any (twins);
    update public.chavrutot set person_a = a, person_b = b, from_year = lo, to_year = hi,
      topic = left(concat_ws(', ', nullif(c.topic, ''), topics), 120) where id = c.id;
  end loop;

  -- The same-shiur mark is about the pair, so it stays equal on all of their rows.
  update public.chavrutot x set same_shiur = true
    where keep in (x.person_a, x.person_b) and not x.same_shiur
      and exists (select 1 from public.chavrutot y
                  where y.person_a = x.person_a and y.person_b = x.person_b and y.same_shiur);

  update public.people k set
      last_name = case when k.last_name = '' then e.last_name else k.last_name end,
      machzor = coalesce(k.machzor, e.machzor),
      is_rabbi = k.is_rabbi or e.is_rabbi
    from public.people e
    where k.id = keep and e.id = extra
      and ((k.last_name = '' and e.last_name <> '') or (k.machzor is null and e.machzor is not null) or (e.is_rabbi and not k.is_rabbi));
  delete from public.people where id = extra;
end $$;

revoke execute on function public.undo_row(public.history), public.undo_change(bigint),
  public.undo_from(bigint), public.merge_people(uuid, uuid) from public, anon, authenticated;
grant execute on function public.undo_change(bigint), public.undo_from(bigint),
  public.merge_people(uuid, uuid) to authenticated;

commit;
