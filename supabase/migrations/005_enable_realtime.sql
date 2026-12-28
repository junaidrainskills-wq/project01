-- Day 4+ Feature: Enable Supabase Realtime (postgres_changes)
-- Realtime automatically respects Row Level Security (RLS) on every table,
-- so authenticated users only receive events for their OWN rows.

alter publication supabase_realtime add table public.habits;
alter publication supabase_realtime add table public.habit_logs;
alter publication supabase_realtime add table public.user_files;

-- Full replica identity ensures UPDATE and DELETE events carry all columns
-- (including user_id) so filtered Realtime subscriptions + RLS work reliably.
alter table public.habits replica identity full;
alter table public.habit_logs replica identity full;
alter table public.user_files replica identity full;
