-- Migration: 20261202121000_harden_live_podcast_writes.sql
-- Purpose: bind live chat writes to the authenticated sender and a live session.
--
-- Live policies before this migration:
--   live_podcast_messages      INSERT with check (true)
--   live_podcast_participants  INSERT with check (true)
--
-- `with check (true)` let any authenticated user insert a message with another
-- user's id (including the host's) into any podcast, or add participants to a
-- session they never joined. The app itself always writes its own id, so this
-- only closes the direct-PostgREST path.
--
-- The "is this session live" check goes through a SECURITY DEFINER helper on
-- purpose. Inside a policy expression, a plain subquery on `live_podcasts` is
-- itself subject to that table's RLS: a host cannot read their own private
-- (`is_public = false`) live row, so a direct join would reject the host's own
-- messages. The helper answers only "is this podcast live" and returns a
-- boolean, so it cannot be used to read the row.
--
-- Rollback:
--   drop policy if exists "Authenticated users can insert own messages in a live session"
--     on public.live_podcast_messages;
--   create policy "Authenticated users can insert messages"
--     on public.live_podcast_messages for insert to authenticated with check (true);
--   drop policy if exists "Authenticated users can join a live session as themselves"
--     on public.live_podcast_participants;
--   create policy "Authenticated users can join sessions"
--     on public.live_podcast_participants for insert to authenticated with check (true);
--   drop function if exists public.is_live_podcast(uuid);

create or replace function public.is_live_podcast(p_podcast_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.live_podcasts lp
    where lp.id = p_podcast_id
      and lp.status = 'live'
  );
$$;

revoke all on function public.is_live_podcast(uuid) from public;
grant execute on function public.is_live_podcast(uuid) to authenticated;

drop policy if exists "Authenticated users can insert messages"
  on public.live_podcast_messages;

create policy "Authenticated users can insert own messages in a live session"
on public.live_podcast_messages
for insert
to authenticated
with check (
  sender_id = auth.uid()
  and public.is_live_podcast(podcast_id)
);

drop policy if exists "Authenticated users can join sessions"
  on public.live_podcast_participants;

create policy "Authenticated users can join a live session as themselves"
on public.live_podcast_participants
for insert
to authenticated
with check (
  profile_id = auth.uid()
  and public.is_live_podcast(podcast_id)
);
