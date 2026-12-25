-- The lunch break is a time to learn too.
-- Run once, after 0003_members.sql. Safe while the app is in use: no row changes.

begin;

alter table public.chavrutot drop constraint chavrutot_seder_check;
alter table public.chavrutot add constraint chavrutot_seder_check
  check (seder in ('morning', 'lunch', 'noon', 'evening', 'emuna'));

commit;
