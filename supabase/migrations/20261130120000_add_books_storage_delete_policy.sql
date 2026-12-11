-- Migration: 20261130120000_add_books_storage_delete_policy.sql
-- Purpose: L-12.4 (Library book delete) — allow admins to remove a deleted
--          book's PDF from the private `books` bucket.
--
-- Background:
--   20261122153000_add_books_table_and_policies.sql added admin delete on
--   public.books and admin insert/select on storage.objects for the `books`
--   bucket, but no DELETE policy on storage.objects. deleteBook() removes the
--   row and then the file, so without this the file removal silently fails
--   and leaves a private orphan behind (the same failure recordings had in
--   20261026120000_restore_admin_recording_access.sql).
--
-- Security:
--   - Admin-only, via profiles.role = 'admin'. Members and guests gain no new
--     storage access; the bucket stays private and PDFs are still read only
--     through short-lived signed URLs.
--
-- Rollback:
--   drop policy if exists "Admins can delete book files" on storage.objects;
--
-- Note: the row delete works without this migration; only the storage cleanup
-- needs it. Apply before relying on delete to reclaim file space.

drop policy if exists "Admins can delete book files" on storage.objects;
create policy "Admins can delete book files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'books'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);
