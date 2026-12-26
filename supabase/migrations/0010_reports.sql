-- Any member may tell the admins that something in the tree is wrong, also about two others.
-- Run once, after 0009_read_only_and_activity.sql. Safe while the app is in use.

begin;

create table public.reports (
  id            uuid primary key default gen_random_uuid(),
  -- What it is about: a chavruta or a person. When that is deleted there is nothing left to put right.
  chavruta_id   uuid references public.chavrutot on delete cascade,
  person_id     uuid references public.people on delete cascade,
  note          text not null check (char_length(btrim(note)) between 1 and 500),
  reported_by   uuid not null default auth.uid() references auth.users on delete cascade,
  reported_at   timestamptz not null default now(),
  constraint about_one check ((chavruta_id is null) <> (person_id is null)),
  unique (chavruta_id, reported_by),
  unique (person_id, reported_by)
);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;
-- Who and when are decided here, never by the client.
grant select, delete, insert (chavruta_id, person_id, note) on public.reports to authenticated;
create policy read on public.reports for select to authenticated
  using ((select public.is_admin()) or ((select public.is_member()) and reported_by = (select auth.uid())));
create policy add on public.reports for insert to authenticated
  with check ((select public.is_member()) and reported_by = (select auth.uid()));
create policy remove on public.reports for delete to authenticated
  using ((select public.is_admin()) or ((select public.is_member()) and reported_by = (select auth.uid())));

create trigger read_only before insert or update or delete on public.reports for each statement execute function public.guard_read_only();

commit;
