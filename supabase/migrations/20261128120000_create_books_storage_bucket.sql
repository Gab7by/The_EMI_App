-- Migration: 20261128120000_create_books_storage_bucket.sql
-- Purpose: L-12.2 (Library experience) — create the missing private `books`
-- storage bucket.
--
-- Context: 20261122153000_add_books_table_and_policies.sql added the
-- `public.books` table and the storage.objects policies for bucket_id =
-- 'books', but the bucket itself was left as a manual Dashboard step and was
-- never created. Uploads therefore failed with "Bucket not found".
--
-- Security:
--   - Private bucket. PDFs are only ever read through short-lived signed URLs
--     created for authenticated members/admins.
--   - The existing policies from 20261122153000 still apply unchanged:
--       insert: admins only
--       select: authenticated (members + admins)
--   - No new policy is added here.
--
-- Idempotent: `on conflict (id) do nothing`.
--
-- Rollback (only safe while empty):
--   delete from storage.buckets
--   where id = 'books'
--     and not exists (
--       select 1 from storage.objects where bucket_id = 'books'
--     );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('books', 'books', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;
