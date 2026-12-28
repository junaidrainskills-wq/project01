-- Day 1 Migration: profiles table + RLS + auto-create trigger on signup
-- Managed via Supabase MCP (`apply_migration`).

-- 1. Create the profiles table (linked 1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

-- 2. Turn on Row Level Security (RLS)
--    By default, once RLS is enabled, NO rows can be read or written
--    until explicit policies below grant access.
alter table public.profiles enable row level security;

-- Explicit table grants (defense in depth for Data API)
grant select, update on table public.profiles to authenticated;
revoke all on table public.profiles from anon;

-- 3. RLS Policies: signed-in users can only view and update THEIR OWN profile row
create policy "Users can view their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- 4. Trigger function to auto-create a profile row when a new user signs up
--    `security definer` runs with owner privileges so it can insert even
--    without an INSERT policy for `authenticated`.
--    `set search_path = ''` prevents search-path hijacking.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, timezone)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1)),
    coalesce(nullif(new.raw_user_meta_data ->> 'timezone', ''), 'UTC')
  );
  return new;
end;
$$;

-- Prevent clients from calling this trigger function directly via the Data API.
-- Postgres triggers still invoke it automatically on auth.users inserts.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 5. Attach the trigger to auth.users
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
