-- Chavrutas from an old list of planned pairs, which nobody has confirmed yet.
-- Run once, after 0004_lunch_break.sql and before the version of the app that uses it. Safe while the
-- app is in use: every row that is already there counts as confirmed.

begin;

alter table public.chavrutot add column unverified boolean not null default false;

-- As in 0002, with the new column. Rows in the history from before it do not have it: they were confirmed.
create or replace function public.undo_row(h public.history) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ignored constant text[] := array['updated_at', 'created_by'];
  added constant jsonb := '{"unverified": false}';
  now_row jsonb;
  person public.people;
  pair public.chavrutot;
begin
  if h.table_name = 'people' then
    select to_jsonb(p) into now_row from public.people p where p.id = h.row_id for update;
  else
    select to_jsonb(c) into now_row from public.chavrutot c where c.id = h.row_id for update;
    h.old_row := added || h.old_row;
    h.new_row := added || h.new_row;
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
        same_shiur = pair.same_shiur, topic = pair.topic, unverified = pair.unverified where id = h.row_id;
    else
      pair.created_by := (select id from auth.users where id = pair.created_by);
      insert into public.chavrutot select pair.*;
    end if;
  end if;
end $$;

-- For someone who was entered twice: moves every chavruta of `extra` to `keep` and deletes `extra`.
-- Where both had the same chavruta in overlapping years, one row covering all the years remains. It is
-- unverified only if all of them were.
create or replace function public.merge_people(keep uuid, extra uuid) returns void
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
  doubt boolean;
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
           string_agg(distinct nullif(x.topic, ''), ', ') filter (where x.topic <> c.topic),
           c.unverified and coalesce(bool_and(x.unverified), true)
      into twins, lo, hi, topics, doubt
      from public.chavrutot x
      where x.person_a = a and x.person_b = b and x.seder is not distinct from c.seder
        and ((x.from_year is null and c.from_year is null)
          or int4range(x.from_year, x.to_year, '[]') && int4range(c.from_year, c.to_year, '[]'))
        and (x.from_year is null) = (c.from_year is null);
    delete from public.chavrutot where id = any (twins);
    update public.chavrutot set person_a = a, person_b = b, from_year = lo, to_year = hi, unverified = doubt,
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

commit;
