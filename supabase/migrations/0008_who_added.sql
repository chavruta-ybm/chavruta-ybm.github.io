-- Every member may see who added a person or a chavruta, by name. Not by email: that stays for admins.
-- Run once, after 0007_deny_unverified.sql. Safe while the app is in use.

begin;

-- Only accounts that added something still in the tree. Whoever said who they are in the tree is given
-- as that person, and the name in their Google account is then not told.
create function public.contributors()
returns table (user_id uuid, person_id uuid, name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  return query
    select u.id, m.person_id, case when m.person_id is null then u.raw_user_meta_data ->> 'full_name' end
    from auth.users u left join public.members m on m.user_id = u.id
    where exists (select 1 from public.people p where p.created_by = u.id)
       or exists (select 1 from public.chavrutot c where c.created_by = u.id);
end $$;

revoke execute on function public.contributors() from public, anon;
grant execute on function public.contributors() to authenticated;

commit;
