-- Migration: 20261209120000_slice2_guest_visibility.sql
-- Purpose: Split the live_podcasts SELECT policy so anonymous visitors only
-- see listed public live sessions, while signed-in members keep unlisted
-- (public) sessions and hosts can read their own rows.
--
-- Batch A, Slice 2, backend-only half. The column revokes
-- (`livekit_room_name` from anon, `profiles.role` from anon) are NOT here:
-- they must wait for a production build that selects explicit columns.
--
-- Rollback:
--   drop policy if exists "Anonymous visitors can read listed public live podcasts" on public.live_podcasts;
--   drop policy if exists "Authenticated users can read public live podcasts" on public.live_podcasts;
--   drop policy if exists "Hosts can read their own podcasts" on public.live_podcasts;
--   create policy "Anyone can read public live podcasts"
--     on public.live_podcasts for select to anon, authenticated
--     using (is_public = true and status = 'live');

drop policy if exists "Anyone can read public live podcasts" on public.live_podcasts;

-- Guests: listed + public + live only. Direct reads of an unlisted session
-- stop resolving; the production guest feed already filters these out.
create policy "Anonymous visitors can read listed public live podcasts"
  on public.live_podcasts
  for select
  to anon
  using (is_public = true and is_unlisted = false and status = 'live');

-- Members: public live sessions, listed or unlisted (link access).
create policy "Authenticated users can read public live podcasts"
  on public.live_podcasts
  for select
  to authenticated
  using (is_public = true and status = 'live');

-- Hosts: their own rows, regardless of visibility, so a private live session
-- can still be opened by the host. This was a pre-existing gap.
create policy "Hosts can read their own podcasts"
  on public.live_podcasts
  for select
  to authenticated
  using (host_id = auth.uid());
