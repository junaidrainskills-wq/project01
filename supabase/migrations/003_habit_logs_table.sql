-- Day 3 Migration: habit_logs table + UNIQUE(habit_id, log_date) + ON DELETE CASCADE + RLS
-- Managed via Supabase MCP (`apply_migration`).

-- 1. Create the habit_logs table (one row per habit per calendar date)
create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null,
  value integer not null default 0 check (value between 0 and 10000),
  updated_at timestamptz not null default now(),
  constraint habit_logs_habit_date_unique unique (habit_id, log_date)
);

-- 2. Index for fast per-user date-range queries (streaks + insights)
create index if not exists habit_logs_user_date_idx
  on public.habit_logs (user_id, log_date desc);

-- 3. Enable Row Level Security (RLS)
alter table public.habit_logs enable row level security;

-- Explicit table grants (defense in depth for Data API)
grant select, insert, update, delete on table public.habit_logs to authenticated;
revoke all on table public.habit_logs from anon;

-- 4. RLS Policies
create policy "Users can view their own habit logs"
  on public.habit_logs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- INSERT checks BOTH: user_id matches caller AND the referenced habit belongs to caller.
create policy "Users can insert logs for their own habits"
  on public.habit_logs
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.habits h
      where h.id = habit_id
        and h.user_id = (select auth.uid())
    )
  );

create policy "Users can update their own habit logs"
  on public.habit_logs
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own habit logs"
  on public.habit_logs
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
