-- Managing members from inside the app: roles, taking access away, and the invite link.
-- Run once, after 0002_admin_tools.sql. Safe while the app is in use.

begin;

-- A blocked person keeps their row, so the invite link does not let them back in and the history
-- still says who they were.
alter table public.members drop constraint members_role_check;
alter table public.members add constraint members_role_check check (role in ('member', 'admin', 'blocked'));

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members where user_id = auth.uid() and role <> 'blocked') $$;

create or replace function public.join_yeshiva(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if public.is_member() then return true; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then return false; end if; -- blocked
  if (select count(*) from public.join_attempts
      where user_id = auth.uid() and at > now() - interval '1 hour') >= 10 then
    raise exception 'too many attempts';
  end if;
  if not exists (select 1 from public.settings where join_code = btrim(code)) then
    insert into public.join_attempts (user_id) values (auth.uid());
    return false;
  end if;
  insert into public.members (user_id, email)
    select id, email from auth.users where id = auth.uid();
  return true;
end $$;

-- Admins first, so that they are never cut off by the API's limit of 1000 rows.
create function public.member_list()
returns table (user_id uuid, email text, name text, role text, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query
    select m.user_id, m.email, u.raw_user_meta_data ->> 'full_name', m.role, m.joined_at
    from public.members m join auth.users u on u.id = m.user_id
    order by m.role <> 'admin', m.email;
end $$;

-- Nobody changes their own role, so there is always an admin left: whoever made the last change.
create function public.set_member_role(member uuid, new_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if member = auth.uid() then raise exception 'not your own role'; end if;
  -- Two admins removing each other at once: the second waits here, and is then no longer an admin.
  perform 1 from public.members m where m.role = 'admin' order by m.user_id for update;
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.members m set role = new_role where m.user_id = member;
  if not found then raise exception 'no such member'; end if;
end $$;

create function public.invite_code() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return (select join_code from public.settings);
end $$;

-- The old link stops working. Whoever already joined stays.
create function public.new_invite_code() returns text
language plpgsql security definer set search_path = '' as $$
declare fresh text := replace(gen_random_uuid()::text, '-', '');
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  insert into public.settings (join_code) values (fresh)
    on conflict (only_row) do update set join_code = excluded.join_code;
  return fresh;
end $$;

revoke execute on function public.member_list(), public.set_member_role(uuid, text),
  public.invite_code(), public.new_invite_code() from public, anon;
grant execute on function public.member_list(), public.set_member_role(uuid, text),
  public.invite_code(), public.new_invite_code() to authenticated;

commit;
