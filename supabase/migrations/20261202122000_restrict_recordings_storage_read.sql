-- Migration: 20261202122000_restrict_recordings_storage_read.sql
-- Purpose: recording objects are readable only for published, ended sessions
-- (plus admins), not by every authenticated user.
--
-- Live policy before this migration:
--   "Authenticated users can read recordings"
--   FOR SELECT TO authenticated USING (bucket_id = 'recordings')
--
-- Any member could call createSignedUrl for any object path they could guess,
-- including unpublished and in-progress recordings. The metadata RLS was
-- correct, but storage ignored it.
--
-- The helper is SECURITY DEFINER on purpose: it answers only "is this object a
-- published recording from an ended podcast?" and returns a boolean, so the
-- policy does not depend on the caller's RLS visibility of the two metadata
-- tables. Fixed search_path; execute is granted only to authenticated.
--
-- Rollback:
--   drop policy if exists "Members can read published recordings" on storage.objects;
--   create policy "Authenticated users can read recordings"
--     on storage.objects for select to authenticated
--     using (bucket_id = 'recordings');
--   drop function if exists public.is_published_recording(text);

create or replace function public.is_published_recording(object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.podcast_recordings r
    join public.live_podcasts lp on lp.id = r.podcast_id
    where r.file_path = object_name
      and r.publish = true
      and lp.status = 'ended'
  );
$$;

revoke all on function public.is_published_recording(text) from public;
grant execute on function public.is_published_recording(text) to authenticated;

drop policy if exists "Authenticated users can read recordings" on storage.objects;

create policy "Members can read published recordings"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'recordings'
  and (
    public.is_published_recording(storage.objects.name)
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'admin'
    )
  )
);
