-- 1. A switch for admins: the tree is for viewing only, for everyone, admins too. Off until it is turned on.
-- Meant for moving the data elsewhere: what is copied after it is turned on has every change.
-- 2. How much the site is used, in numbers only, for the statistics page.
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

-- For every member, though the history and the list of members are for admins only: so never who, only how many.
-- A list loaded from a file is one statement, so its rows share their time. From six on they are counted apart,
-- or one list would hide what people did. A change that shows nowhere is not counted.
create function public.activity() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  return (
    with changes as (
      select h.action, h.old_row, h.new_row, (h.changed_at at time zone 'Asia/Jerusalem')::date as day,
        count(*) over (partition by h.changed_at, h.changed_by, h.action) >= 6 as loaded
      from public.history h
      where h.action <> 'UPDATE' or h.new_row - 'updated_at' - 'created_by' is distinct from h.old_row - 'updated_at' - 'created_by'
    ), days as (
      select c.day, 0 as joined,
        count(*) filter (where action = 'INSERT') as added, count(*) filter (where action = 'UPDATE') as changed, count(*) filter (where action = 'DELETE') as deleted
      from changes c where not loaded group by c.day
      union all
      select (m.joined_at at time zone 'Asia/Jerusalem')::date, count(*), 0, 0, 0 from public.members m group by 1
    ), by_day as (
      select d.day, sum(joined) as joined, sum(added) as added, sum(changed) as changed, sum(deleted) as deleted from days d group by d.day
    )
    select jsonb_build_object(
      'members', (select count(*) from public.members where role <> 'blocked'),
      'contributors', (select count(distinct h.changed_by) from public.history h join public.members m on m.user_id = h.changed_by),
      'loaded', (select count(*) from changes where loaded and action = 'INSERT'),
      'confirmed', (select count(*) from changes where action = 'UPDATE' and (old_row ->> 'unverified')::boolean and not (new_row ->> 'unverified')::boolean),
      'days', coalesce((select jsonb_agg(to_jsonb(b) order by b.day) from by_day b), '[]'))
  );
end $$;

revoke execute on function public.is_read_only(), public.set_read_only(boolean), public.guard_read_only(), public.activity() from public, anon;
grant execute on function public.is_read_only(), public.set_read_only(boolean), public.activity() to authenticated;

commit;
