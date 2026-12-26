-- A planned pair that nobody has confirmed can also be denied: whoever says "we did not learn
-- together" removes it. Until now only an admin could, because an admin loaded the list.
-- Run once, after 0006_corrections.sql and before the version of the app that uses it. Safe while
-- the app is in use.

begin;

-- As before, and also any member for a row that is not confirmed. As with confirming, the database
-- cannot check that it is one of the two. It is kept in the history, and an admin can undo it.
drop policy remove on public.chavrutot;
create policy remove on public.chavrutot for delete to authenticated
  using ((select public.is_admin()) or ((select public.is_member()) and (unverified or created_by = (select auth.uid()))));

-- Otherwise a member could mark any confirmed row as unverified, and then delete it.
create function public.keep_confirmed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.unverified and not old.unverified and not public.is_admin() then
    raise exception 'only an admin can mark a chavruta as unverified';
  end if;
  return new;
end $$;
revoke execute on function public.keep_confirmed() from public, anon;
create trigger keep_confirmed before update on public.chavrutot for each row execute function public.keep_confirmed();

commit;
