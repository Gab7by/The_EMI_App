-- Migration: 20261210120000_search_podcast_recordings.sql
-- Purpose: server-side search for the library sermons list.
--
-- Why: the library search box currently filters only the rows already loaded
-- (15 member / 20 admin per page). It cannot see a recording beyond the loaded
-- window. PostgREST embedded-resource filters on the joined session
-- (`live_podcasts.title=ilike.*…*`) returned PGRST108 on this project, so the
-- join and text predicate are done in SQL instead.
--
-- Security: `security invoker` + RLS. There is deliberately no `is_admin`
-- parameter: the caller's row visibility is decided by the existing policies
--   - guest/member: publish = true rows whose session has ended;
--   - admin: every completed row on an ended session.
-- The function is read-only and adds no write path.
--
-- Ordering/limit: limit_count caps *sessions*, not rows, so all parts of a
-- rotated session come back together and stay adjacent/labelled on the client.

create or replace function public.search_podcast_recordings(
    search_text text,
    limit_count integer default 40,
    offset_count integer default 0
)
returns table (
    id uuid,
    podcast_id uuid,
    file_path text,
    status text,
    publish boolean,
    started_at timestamptz,
    duration_seconds integer,
    podcast_title text,
    playlist text,
    cover_image_url text
)
language sql
stable
security invoker
set search_path = public
as $$
    with term as (
        select '%' ||
            replace(
                replace(
                    replace(trim(coalesce(search_text, '')), E'\\', E'\\\\'),
                    '%', E'\\%'
                ),
                '_', E'\\_'
            ) || '%' as pattern
    ),
    matched_sessions as (
        select p.id as session_id, max(r.started_at) as latest_started
        from public.live_podcasts p
        join public.podcast_recordings r on r.podcast_id = p.id
        cross join term
        where p.status = 'ended'
          and r.status = 'completed'
          and (
              p.title ilike term.pattern
              or p.playlist ilike term.pattern
          )
        group by p.id
        order by max(r.started_at) desc nulls last
        limit greatest(least(coalesce(limit_count, 40), 100), 1)
        offset greatest(coalesce(offset_count, 0), 0)
    )
    select
        r.id,
        r.podcast_id,
        r.file_path,
        r.status,
        r.publish,
        r.started_at,
        r.duration_seconds,
        p.title as podcast_title,
        p.playlist,
        p.cover_image_url
    from public.podcast_recordings r
    join public.live_podcasts p on p.id = r.podcast_id
    join matched_sessions m on m.session_id = p.id
    where r.status = 'completed'
      and p.status = 'ended'
    order by m.latest_started desc nulls last, r.podcast_id, r.started_at asc;
$$;

comment on function public.search_podcast_recordings(text, integer, integer) is
    'Library search: title/playlist substring over ended sessions, RLS-scoped, capped by session count.';

revoke all on function public.search_podcast_recordings(text, integer, integer) from public;
grant execute on function public.search_podcast_recordings(text, integer, integer)
    to anon, authenticated, service_role;

-- Rollback:
-- drop function if exists public.search_podcast_recordings(text, integer, integer);
