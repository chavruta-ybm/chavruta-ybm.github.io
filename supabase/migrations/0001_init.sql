-- Chavruta tree: whole database, including who may do what.
-- Run once in a new Supabase project (SQL Editor), then follow docs/SETUP-SHARED.md.

create extension if not exists btree_gist;

-- ---------------------------------------------------------------- tables

create table public.people (
  id          uuid primary key,
  first_name  text not null check (char_length(btrim(first_name)) between 1 and 60),
  last_name   text not null default '' check (char_length(last_name) <= 60),
  is_rabbi    boolean not null default false,
  machzor     int check (machzor between 1 and 999),
  created_by  uuid references auth.users on delete set null,
  updated_at  timestamptz not null default now()
);

create table public.chavrutot (
  id          uuid primary key,
  person_a    uuid not null references public.people on delete restrict,
  person_b    uuid not null references public.people on delete restrict,
  from_year   int check (from_year between 5600 and 6100),
  to_year     int check (to_year between 5600 and 6100),
  seder       text check (seder in ('morning', 'noon', 'evening', 'emuna')),
  same_shiur  boolean not null default false,
  topic       text not null default '' check (char_length(topic) <= 120),
  created_by  uuid references auth.users on delete set null,
  updated_at  timestamptz not null default now(),
  -- Symmetric relationship, stored once.
  constraint ordered_pair check (person_a < person_b),
  constraint both_years_or_none check ((from_year is null) = (to_year is null)),
  constraint years_in_order check (from_year <= to_year),
  -- The same two may learn in two sedarim in the same year, but not twice in one.
  constraint no_overlap exclude using gist
    (person_a with =, person_b with =, (coalesce(seder, '')) with =, int4range(from_year, to_year, '[]') with &&)
    where (from_year is not null)
);
create unique index one_unknown_period on public.chavrutot (person_a, person_b, coalesce(seder, '')) where from_year is null;
create index chavrutot_person_b on public.chavrutot (person_b);

create table public.members (
  user_id    uuid primary key references auth.users on delete cascade,
  email      text,
  role       text not null default 'member' check (role in ('member', 'admin')),
  joined_at  timestamptz not null default now()
);

-- One row. No policy, so no client can read the code.
create table public.settings (
  only_row   boolean primary key default true check (only_row),
  join_code  text not null check (char_length(join_code) >= 8)
);

create table public.join_attempts (
  user_id uuid not null references auth.users on delete cascade,
  at      timestamptz not null default now()
);

-- Every change, with what was there before. This is what makes open editing safe to undo.
create table public.history (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  row_id      uuid not null,
  action      text not null,
  old_row     jsonb,
  new_row     jsonb,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- helpers

create function public.is_member() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members where user_id = auth.uid()) $$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members where user_id = auth.uid() and role = 'admin') $$;

-- Checks the yeshiva's code and, if right, makes the caller a member.
create function public.join_yeshiva(code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if public.is_member() then return true; end if;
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

-- created_by is decided here, never by the client. The role check lets the foreign key's own
-- "on delete set null" through when an account is deleted; that update runs as the table owner.
create function public.stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  elsif current_user = 'authenticated' then
    new.created_by := old.created_by;
  end if;
  new.updated_at := now();
  return new;
end $$;

create function public.record_history() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.history (table_name, row_id, action, old_row, new_row, changed_by)
  values (tg_table_name,
          case when tg_op = 'DELETE' then old.id else new.id end,
          tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          auth.uid());
  return null;
end $$;

create trigger stamp before insert or update on public.people for each row execute function public.stamp();
create trigger stamp before insert or update on public.chavrutot for each row execute function public.stamp();
create trigger history after insert or update or delete on public.people for each row execute function public.record_history();
create trigger history after insert or update or delete on public.chavrutot for each row execute function public.record_history();

revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_member(), public.is_admin(), public.join_yeshiva(text) to authenticated;

-- ---------------------------------------------------------------- who may do what
-- Members see everything, add and correct. Deleting: whoever added the row, or an admin.
-- Everyone else, signed in or not, sees nothing.

alter table public.people        enable row level security;
alter table public.chavrutot     enable row level security;
alter table public.members       enable row level security;
alter table public.settings      enable row level security;
alter table public.join_attempts enable row level security;
alter table public.history       enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on public.people, public.chavrutot to authenticated;
grant select on public.members, public.history to authenticated;

create policy read   on public.people for select to authenticated using ((select public.is_member()));
create policy add    on public.people for insert to authenticated with check ((select public.is_member()));
create policy edit   on public.people for update to authenticated using ((select public.is_member()));
create policy remove on public.people for delete to authenticated
  using ((select public.is_admin()) or ((select public.is_member()) and created_by = (select auth.uid())));

create policy read   on public.chavrutot for select to authenticated using ((select public.is_member()));
create policy add    on public.chavrutot for insert to authenticated with check ((select public.is_member()));
create policy edit   on public.chavrutot for update to authenticated using ((select public.is_member()));
create policy remove on public.chavrutot for delete to authenticated
  using ((select public.is_admin()) or ((select public.is_member()) and created_by = (select auth.uid())));

create policy read on public.members for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy read on public.history for select to authenticated using ((select public.is_admin()));
