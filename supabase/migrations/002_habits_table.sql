-- Day 2 Migration: habits table + CHECK constraints + index + 4 RLS policies
-- Managed via Supabase MCP (`apply_migration`).

-- 1. Create the habits table
create table if not exists public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  type text not null default 'boolean' check (type in ('boolean', 'numeric')),
  target_value integer not null default 1 check (target_value between 1 and 10000),
  unit text check (unit is null or char_length(unit) <= 24),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  constraint habits_boolean_target_is_one check (type = 'numeric' or target_value = 1)
);

-- 2. Index for fast per-user dashboard queries (also avoids FK seq scans)
create index if not exists habits_user_id_archived_created_idx
  on public.habits (user_id, is_archived, created_at desc);

-- 3. Enable Row Level Security (RLS)
alter table public.habits enable row level security;

-- Explicit table grants (defense in depth for Data API)
grant select, insert, update, delete on table public.habits to authenticated;
revoke all on table public.habits from anon;

-- 4. Full CRUD RLS policies (all scoped to `authenticated` + owner check)
create policy "Users can view their own habits"
  on public.habits
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own habits"
  on public.habits
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own habits"
  on public.habits
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own habits"
  on public.habits
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
