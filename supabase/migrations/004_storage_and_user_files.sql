-- Day 4+ Feature: Supabase Storage (Private Bucket) + user_files metadata table
-- Managed via Supabase MCP (`apply_migration`).

-- 1. Create a PRIVATE storage bucket named 'user-files'
--    `public = false` means NO direct public URLs — access requires auth + RLS
--    or a short-lived signed URL.
--    `file_size_limit = 52428800` = 50 MB (Supabase Free tier max per object).
--    `allowed_mime_types = null` allows images, videos, PDFs, and any other files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('user-files', 'user-files', false, 52428800, null)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = null;

-- 2. Storage RLS policies on storage.objects
--    Every file path follows: `<auth.uid()>/<uuid>-<filename>`
--    `(storage.foldername(name))[1]` extracts the first folder segment.
--    Granting SELECT + INSERT + UPDATE + DELETE enables read, upload, upsert, and delete.

create policy "Users can view their own files in storage"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'user-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can upload their own files to storage"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'user-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can update their own files in storage"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'user-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'user-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own files in storage"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'user-files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- 3. Metadata table in public schema for fast listing & clean original filenames
create table if not exists public.user_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(trim(file_name)) between 1 and 255),
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null check (size_bytes >= 0 and size_bytes <= 52428800),
  created_at timestamptz not null default now()
);

create index if not exists user_files_user_id_created_idx
  on public.user_files (user_id, created_at desc);

alter table public.user_files enable row level security;

grant select, insert, delete on table public.user_files to authenticated;
revoke all on table public.user_files from anon;

create policy "Users can view their own file records"
  on public.user_files
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert their own file records"
  on public.user_files
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
  );

create policy "Users can delete their own file records"
  on public.user_files
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
