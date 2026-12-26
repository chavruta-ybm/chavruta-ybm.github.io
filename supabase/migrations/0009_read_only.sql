-- A switch for admins: the tree is for viewing only, for everyone, admins too. Off until it is turned on.
-- Meant for moving the data elsewhere: what is copied after it is turned on has every change.
-- Run once, after 0008_who_added.sql. Safe while the app is in use.

begin;

alter table public.settings add column read_only boolean not null default false;

create function public.is_read_only() returns boolean
language sql volatile security definer set search_path = '' as
$$ select coalesce((select read_only from public.settings), false) $$;

-- Once this returns, no change is on its way any more: the lock waits for those that already began, and
-- those that come later look at the switch only after it.
create function public.set_read_only(on_now boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  lock table public.people, public.chavrutot, public.suggestions in share row exclusive mode;
  update public.settings set read_only = on_now where only_row;
  if not found then raise exception 'no settings'; end if;
end $$;

-- Also what the admin functions do. Not what is done in the dashboard, where nobody is signed in.
create function public.guard_read_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and public.is_read_only() then raise exception 'read only'; end if;
  return null;
end $$;
create trigger read_only before insert or update or delete on public.people for each statement execute function public.guard_read_only();
create trigger read_only before insert or update or delete on public.chavrutot for each statement execute function public.guard_read_only();
create trigger read_only before insert or update or delete on public.suggestions for each statement execute function public.guard_read_only();

revoke execute on function public.is_read_only(), public.set_read_only(boolean), public.guard_read_only() from public, anon;
grant execute on function public.is_read_only(), public.set_read_only(boolean) to authenticated;

commit;
