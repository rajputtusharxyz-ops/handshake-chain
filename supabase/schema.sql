-- Handshake Chain — Gen Z Edition Supabase Postgres Schema
-- Run this in the Supabase SQL Editor before running `npm run seed`.

create table if not exists public.people (
  id text primary key,
  name text not null,
  aliases text[] not null default '{}',
  short_description text not null default '',
  image_url text not null default '',
  image_author text not null default '',
  image_license text not null default '',
  image_source_page text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.links (
  id text primary key,
  person_a text not null references public.people(id) on delete cascade,
  person_b text not null references public.people(id) on delete cascade,
  note text not null default '',
  nature text not null default 'Documented connection',
  year integer null,
  source_url text not null check (length(trim(source_url)) > 0),
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  constraint links_distinct_people check (person_a <> person_b)
);

-- Upgrade existing table if running on an earlier schema
alter table public.links add column if not exists nature text not null default 'Documented connection';

-- Prevent duplicate undirected links (A-B and B-A)
create unique index if not exists links_unique_undirected_pair
  on public.links (least(person_a, person_b), greatest(person_a, person_b));

create index if not exists links_person_a_idx on public.links(person_a);
create index if not exists links_person_b_idx on public.links(person_b);

create table if not exists public.daily_puzzles (
  date date primary key,
  person_a text not null references public.people(id) on delete cascade,
  person_b text not null references public.people(id) on delete cascade,
  chain_title text not null default '',
  subtitle text not null default '',
  difficulty text not null default 'Medium',
  difficulty_description text not null default '',
  completion_message text not null default '',
  cast_ids text[] null,
  status text not null default 'scheduled' check (status in ('draft', 'scheduled')),
  created_at timestamptz not null default now(),
  constraint daily_puzzles_distinct_people check (person_a <> person_b)
);

alter table public.daily_puzzles add column if not exists chain_title text not null default '';
alter table public.daily_puzzles add column if not exists subtitle text not null default '';
alter table public.daily_puzzles add column if not exists difficulty text not null default 'Medium';
alter table public.daily_puzzles add column if not exists difficulty_description text not null default '';
alter table public.daily_puzzles add column if not exists completion_message text not null default '';
alter table public.daily_puzzles add column if not exists cast_ids text[] null;
alter table public.daily_puzzles add column if not exists status text not null default 'scheduled';

create table if not exists public.pairing_proposals (
  id text primary key,
  person_a text not null,
  person_b text not null,
  explanation text not null,
  estimated_difficulty text not null default 'Hard',
  feasibility text not null default 'needs_verification',
  research_note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value)
values ('hide_unverified_links', 'true'::jsonb)
on conflict (key) do nothing;

-- Security: Enable Row Level Security so the public anon key NEVER exposes raw `links`
-- or admin `pairing_proposals`. Next.js server routes use SUPABASE_SERVICE_ROLE_KEY.
alter table public.people enable row level security;
alter table public.links enable row level security;
alter table public.daily_puzzles enable row level security;
alter table public.pairing_proposals enable row level security;
alter table public.app_settings enable row level security;

grant usage on schema public to service_role, anon, authenticated;
grant all on table public.people, public.links, public.daily_puzzles, public.pairing_proposals, public.app_settings to service_role;
grant select on table public.people, public.daily_puzzles to anon, authenticated;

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
