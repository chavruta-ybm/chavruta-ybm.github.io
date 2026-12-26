-- Everyone edits their own details. A change to somebody else's waits for an admin.
-- Run once, after 0005_unverified.sql and before the version of the app that uses it. Safe while the
-- app is in use.

begin;

-- Which person in the tree an account is. Set once by the member, the first time they save their own
-- details. Only an admin can clear it, so nobody can become one person after another to edit them all.
alter table public.members add column person_id uuid unique references public.people on delete set null;

create table public.suggestions (
  id            uuid primary key default gen_random_uuid(),
  person_id     uuid not null references public.people on delete cascade,
  first_name    text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name     text not null check (char_length(last_name) <= 60),
  is_rabbi      boolean not null,
  machzor       int check (machzor between 1 and 999),
  suggested_by  uuid not null references auth.users on delete cascade,
  suggested_at  timestamptz not null default now(),
  unique (person_id, suggested_by)
);

alter table public.suggestions enable row level security;
revoke all on public.suggestions from anon, authenticated;
grant select, delete on public.suggestions to authenticated;
-- Whoever suggested sees it and may take it back. An admin sees and may turn down all of them.
create policy read on public.suggestions for select to authenticated
  using ((select public.is_admin()) or ((select public.is_member()) and suggested_by = (select auth.uid())));
create policy remove on public.suggestions for delete to authenticated
  using ((select public.is_admin()) or ((select public.is_member()) and suggested_by = (select auth.uid())));

-- Saving a row as it already is stays allowed: a save that failed half way is sent again whole.
-- The functions of the admin tools run as the table owner and are not held back.
create function public.guard_details() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated'
    and (new.first_name, new.last_name, new.is_rabbi, new.machzor)
        is distinct from (old.first_name, old.last_name, old.is_rabbi, old.machzor)
    and not public.is_admin()
    and not exists (select 1 from public.members where user_id = auth.uid() and person_id = old.id) then
    raise exception 'needs approval';
  end if;
  return new;
end $$;
create trigger guard_details before update on public.people for each row execute function public.guard_details();

-- False when this account is already someone else, or this person is already another account's.
create function public.claim_person(person uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  update public.members m set person_id = person
    where m.user_id = auth.uid() and (m.person_id is null or m.person_id = person)
      and not exists (select 1 from public.members o where o.person_id = person and o.user_id <> auth.uid());
  return found;
end $$;

-- A second suggestion by the same member replaces the first, under a new id, so that an admin never
-- approves something other than what they saw.
create function public.suggest_details(person uuid, new_first text, new_last text, new_rabbi boolean, new_machzor int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  delete from public.suggestions s where s.person_id = person and s.suggested_by = auth.uid();
  insert into public.suggestions (person_id, first_name, last_name, is_rabbi, machzor, suggested_by)
    values (person, new_first, new_last, new_rabbi, new_machzor, auth.uid());
end $$;

-- `seen` is the person's updated_at as the admin saw it, so a correction made meanwhile is not lost.
create function public.approve_suggestion(suggestion uuid, seen timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.suggestions;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  delete from public.suggestions where id = suggestion returning * into s;
  if s.id is null then raise exception 'no such suggestion'; end if;
  update public.people set first_name = s.first_name, last_name = s.last_name, is_rabbi = s.is_rabbi, machzor = s.machzor
    where id = s.person_id and updated_at = seen;
  if not found then raise exception 'changed since'; end if;
end $$;

-- For whoever chose the wrong person: the next time they save their own details they choose again.
create function public.unlink_member(member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.members set person_id = null where user_id = member;
end $$;

-- As in 0003, and which person each one is.
drop function public.member_list();
create function public.member_list()
returns table (user_id uuid, email text, name text, role text, joined_at timestamptz, person_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query
    select m.user_id, m.email, u.raw_user_meta_data ->> 'full_name', m.role, m.joined_at, m.person_id
    from public.members m join auth.users u on u.id = m.user_id
    order by m.role <> 'admin', m.email;
end $$;

revoke execute on function public.guard_details(), public.claim_person(uuid),
  public.suggest_details(uuid, text, text, boolean, int), public.approve_suggestion(uuid, timestamptz),
  public.unlink_member(uuid), public.member_list() from public, anon;
grant execute on function public.claim_person(uuid),
  public.suggest_details(uuid, text, text, boolean, int), public.approve_suggestion(uuid, timestamptz),
  public.unlink_member(uuid), public.member_list() to authenticated;

commit;
