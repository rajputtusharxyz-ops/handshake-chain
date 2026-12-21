-- Handshake Chain v3 Migration
-- Run this in the Supabase SQL Editor (Project -> SQL Editor -> New Query).
-- Adds week-planner columns (`chain_title`, `status`), enforces RLS, and explicitly
-- grants API privileges to `service_role` (for projects with automatic API grants off).

-- 1. Ensure people & links tables have all required columns
alter table if exists public.links
  add column if not exists nature text not null default 'Documented connection';

-- 2. Add Week Planner columns to daily_puzzles
alter table if exists public.daily_puzzles
  add column if not exists chain_title text not null default '';

alter table if exists public.daily_puzzles
  add column if not exists status text not null default 'scheduled';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'daily_puzzles_status_check'
  ) then
    alter table public.daily_puzzles
      add constraint daily_puzzles_status_check
      check (status in ('draft', 'scheduled'));
  end if;
end $$;

create index if not exists daily_puzzles_status_date_idx
  on public.daily_puzzles (status, date);

-- 3. Explicit grants (required when Supabase automatic API grants are turned off)
grant usage on schema public to service_role, anon, authenticated;

grant all on table
  public.people,
  public.links,
  public.daily_puzzles,
  public.pairing_proposals,
  public.app_settings
  to service_role;

grant select on table
  public.people,
  public.daily_puzzles
  to anon, authenticated;

-- 4. Row Level Security (never expose links or draft/future locked puzzles to anon)
alter table public.people enable row level security;
alter table public.links enable row level security;
alter table public.daily_puzzles enable row level security;
alter table public.pairing_proposals enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "Public read people" on public.people;
create policy "Public read people"
  on public.people for select
  to anon, authenticated
  using (true);

drop policy if exists "Public read daily_puzzles" on public.daily_puzzles;
create policy "Public read daily_puzzles"
  on public.daily_puzzles for select
  to anon, authenticated
  using (
    status = 'scheduled'
    and date <= (now() at time zone 'Asia/Kolkata')::date
  );
