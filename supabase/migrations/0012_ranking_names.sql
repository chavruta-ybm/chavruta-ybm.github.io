-- In the game's ranking, everyone is called as who they said they are in the app, and not by the name in their Google account.
-- Run once, after 0011_game.sql. Safe while the app is in use.

begin;

-- Only for the ranking. It is not checked, so unlike person_id it gives no right to edit that person.
alter table public.members add column plays_as uuid references public.people on delete set null;

create function public.play_as(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'members only'; end if;
  update public.members set plays_as = person where user_id = auth.uid() and plays_as is distinct from person;
end $$;

-- As in 0011, with the name by that. Who is known to be a person comes first, and nobody else is then called by that name.
create or replace function public.game_ranking()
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
      select b.*, coalesce(m.person_id, case when not exists (select 1 from public.members o where o.person_id = m.plays_as) then m.plays_as end) as person_id,
        rank() over (partition by b.period order by b.streak desc) as place,
        row_number() over (partition by b.period order by b.streak desc, b.at, b.user_id) as line
      from best b join public.members m on m.user_id = b.user_id and m.role <> 'blocked'
    )
    select r.period, r.place::integer, r.streak, r.person_id, case when r.person_id is null then u.raw_user_meta_data ->> 'full_name' end, r.user_id = auth.uid()
    from ranked r join auth.users u on u.id = r.user_id
    where r.line <= 10 or r.user_id = auth.uid()
    order by r.period, r.line;
end $$;

revoke execute on function public.play_as(uuid) from public, anon;
grant execute on function public.play_as(uuid) to authenticated;

commit;
