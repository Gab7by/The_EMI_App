-- Migration: 20261122153000_add_books_table_and_policies.sql
-- Purpose: L-2 (PDF books) — books table + storage bucket policies.
--
-- Security:
--   - Guests CAN read books metadata (name, category, storage_path, size_bytes,
--     created_at) via the table SELECT policy (public).
--   - Members and admins can read books via the table.
--   - Only admins can insert/update/delete books.
--   - No anonymous INSERT/UPDATE/DELETE anywhere.
--   - Storage bucket `books` is created in the Supabase Dashboard; policies
--     on storage.objects for bucket_id = 'books':
--       - insert: admins only
--       - select: members+admins (PDFs are read through signed URLs, which
--         only members+admins should download; guests get the Join prompt).
--
-- Rollback: delete the two storage policies; drop the tables/policies below.
--   Books bucket + files: delete via Dashboard.

create table if not exists books (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    category text,
    storage_path text not null unique,
    size_bytes bigint,
    created_at timestamptz default now()
);

alter table public.books enable row level security;

create policy "Guests and members can read books" on public.books
for select to public using (true);

create policy "Admins can insert books" on public.books
for insert to authenticated
with check (
    exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
    )
);

create policy "Admins can update books" on public.books
for update to authenticated
with check (
    exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
    )
);

create policy "Admins can delete books" on public.books
for delete to authenticated
using (
    exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
    )
);

create policy "Admins can upload books to storage" on storage.objects
for insert to authenticated
with check (
    bucket_id = 'books'
    and exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
    )
);

create policy "Members and admins can read book files" on storage.objects
for select to authenticated
using (
    bucket_id = 'books'
);
