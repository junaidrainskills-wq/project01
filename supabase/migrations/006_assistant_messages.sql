-- Migration 006: assistant_messages table for persisted AI Habit Assistant chat history
-- Managed via Supabase MCP (`apply_migration`).

-- 1. Create the assistant_messages table
create table if not exists public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 8000),
  suggested_habits jsonb,
  added_at timestamptz,
  created_at timestamptz not null default now()
);

-- 2. Index for fast per-user chronological history loading
create index if not exists assistant_messages_user_created_idx
  on public.assistant_messages (user_id, created_at desc);

-- 3. Enable Row Level Security (RLS)
alter table public.assistant_messages enable row level security;

-- Explicit table grants (defense in depth for Data API)
grant select, insert, update, delete on table public.assistant_messages to authenticated;
revoke all on table public.assistant_messages from anon;

-- 4. RLS Policies (strictly scoped to authenticated owner)
create policy "Users can view their own assistant messages"
  on public.assistant_messages
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own assistant messages"
  on public.assistant_messages
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own assistant messages"
  on public.assistant_messages
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own assistant messages"
  on public.assistant_messages
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
