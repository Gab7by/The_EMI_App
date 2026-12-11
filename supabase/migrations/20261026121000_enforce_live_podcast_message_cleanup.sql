-- Migration: 20261026121000_enforce_live_podcast_message_cleanup.sql
-- Purpose: Make live-chat cleanup reliable and index the chat lookup path.
--
-- Why:
--   Message cleanup previously lived only in the host client's endLiveSession()
--   flow (lib/podcast.ts). If a session was ended any other way - dashboard edit,
--   older build, killed app, failed request - the entire chat history was left in
--   live_podcast_messages. One Oct 21 session alone retained 4,240 rows.
--
--   endLiveSession() also deletes messages before closeLiveKitRoom(), so even a
--   successful run leaves whatever is posted during the teardown gap (1-3 rows
--   were observed on otherwise-clean sessions).
--
-- Fix:
--   Delete the chat whenever a podcast transitions to status = 'ended', in the
--   database, regardless of which client/path performed the update.
--   SECURITY DEFINER + fixed search_path so the cleanup is not limited by the
--   caller's RLS permissions, and is scoped to the one podcast being ended.

create or replace function public.clear_live_podcast_messages_on_end()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
begin
  if new.status = 'ended' and old.status is distinct from 'ended' then
    delete from public.live_podcast_messages where podcast_id = new.id;
  end if;
  return new;
end;
$function$;

revoke all on function public.clear_live_podcast_messages_on_end() from public;

drop trigger if exists clear_messages_on_podcast_end on public.live_podcasts;
create trigger clear_messages_on_podcast_end
after update of status on public.live_podcasts
for each row
execute function public.clear_live_podcast_messages_on_end();

-- Chat history is always read as
--   where podcast_id = ? order by created_at
-- and the cleanup deletes by podcast_id. Neither had a supporting index.
create index if not exists idx_live_podcast_messages_podcast_created
on public.live_podcast_messages (podcast_id, created_at);

-- Rollback:
-- drop trigger if exists clear_messages_on_podcast_end on public.live_podcasts;
-- drop function if exists public.clear_live_podcast_messages_on_end();
-- drop index if exists public.idx_live_podcast_messages_podcast_created;
