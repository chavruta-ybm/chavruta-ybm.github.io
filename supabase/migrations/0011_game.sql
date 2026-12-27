-- The ranking of the game: for each member, the longest streak of right answers on each day. Every member sees the names.
-- Run once, after 0010_reports.sql. Safe while the app is in use.

begin;

create table public.game_streaks (
  user_id  uuid not null references auth.users on delete cascade,
  day      date not null,
  streak   integer not null check (streak between 1 and 10000),
  at       timestamptz not null default now(),
  primary key (user_id, day)
);
create index on public.game_streaks (day);

-- Only through the functions below, so that nobody writes for another or for another day.
alter table public.game_streaks enable row level security;
revoke all on public.game_streaks from anon, authenticated;

-- The app counts the streak, so whoever wants to cheat can. Not a change to the tree, so viewing only does not stop it.
create function public.save_streak(n integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  insert into public.game_streaks as g (user_id, day, streak) values (auth.uid(), (now() at time zone 'Asia/Jerusalem')::date, n)
  on conflict (user_id, day) do update set streak = excluded.streak, at = excluded.at where excluded.streak > g.streak;
end $$;

-- The first ten of today, of this week (from Sunday), of this month and of all times, and your own place when it is lower.
-- Those who are level share a place, the first to get there first. Whoever said who they are in the tree is given as that
-- person, as in contributors().
create function public.game_ranking()
returns table (period text, place integer, streak integer, person_id uuid, name text, mine boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Jerusalem')::date;
begin
  if not public.is_member() then raise exception 'members only'; end if;
  return query
    with periods (period, since) as (
      values ('day', today), ('week', today - extract(dow from today)::integer), ('month', date_trunc('month', today)::date), ('all', '-infinity'::date)
    ), best as (
      select distinct on (p.period, g.user_id) p.period, g.user_id, g.streak, g.at
      from periods p join public.game_streaks g on g.day >= p.since
      order by p.period, g.user_id, g.streak desc, g.at
    ), ranked as (
      select b.*, m.person_id, rank() over (partition by b.period order by b.streak desc) as place,
        row_number() over (partition by b.period order by b.streak desc, b.at, b.user_id) as line
      from best b join public.members m on m.user_id = b.user_id and m.role <> 'blocked'
    )
    select r.period, r.place::integer, r.streak, r.person_id, case when r.person_id is null then u.raw_user_meta_data ->> 'full_name' end, r.user_id = auth.uid()
    from ranked r join auth.users u on u.id = r.user_id
    where r.line <= 10 or r.user_id = auth.uid()
    order by r.period, r.line;
end $$;

revoke execute on function public.save_streak(integer), public.game_ranking() from public, anon;
grant execute on function public.save_streak(integer), public.game_ranking() to authenticated;

commit;
