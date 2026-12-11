-- Migration: 20261026120000_restore_admin_recording_access.sql
-- Purpose: Restore admin read access to ALL podcast recordings and allow
--          admins to clean up recording files from storage.
--
-- Background:
--   20261021070246_add_anon_metadata_access_recordings dropped the previous
--   recordings read policy and replaced it with a policy that only allows
--   rows where publish = true. podcast_recordings.publish defaults to false,
--   so every new recording became invisible to admins too - and therefore
--   could never be published from the Library screen.
--
--   deleteRecording() deletes the database row and then removes the stored
--   file. There was no DELETE policy on the recordings bucket, so the file
--   removal silently failed and left orphaned objects behind.
--
-- Security: both policies are admin-only. Anonymous and normal member access
--           is unchanged (members/guests still only see publish = true rows
--           whose live podcast has ended).

-- 1. Admins can read every recording, published or not.
drop policy if exists "Admins can read all recordings" on public.podcast_recordings;
create policy "Admins can read all recordings"
on public.podcast_recordings
for select
to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);

-- 2. Admins can delete recording files when deleting a recording row.
drop policy if exists "Admins can delete recording files" on storage.objects;
create policy "Admins can delete recording files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'recordings'
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);

-- Rollback:
-- drop policy if exists "Admins can read all recordings" on public.podcast_recordings;
-- drop policy if exists "Admins can delete recording files" on storage.objects;
