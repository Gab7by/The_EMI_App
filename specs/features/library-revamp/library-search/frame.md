# Frame — Server-Side Library Search

- **Status:** Approved for implementation 2026-12-10 (user: "yh" after the RPC
  design was explained).
- **Phase:** Library revamp (follow-up to L-8 recording parts).
- **Predecessor research:** [`investigation.md`](./investigation.md).

## Problem

The library search box filters only the rows already fetched
(`app/(tabs)/library.tsx` → `filteredRecordings`). The list loads 15 rows at a
time for members and 20 for admins, so a search can never see a recording that
lives beyond the loaded window until the user taps "Load more" enough times.
With 254 recording rows (~170 member-visible) and growing, this is the wrong
long-term home for search.

Direct PostgREST embedded filtering (`live_podcasts.title=ilike.*…*`) failed
live with `PGRST108` and the `or()` form failed to parse, so the join and the
text predicate must happen inside Postgres.

## Scope

1. One new read-only SQL function in `public`:
   `search_podcast_recordings(search_text text, limit_count int,
   offset_count int)` returning the recording row plus its session title,
   playlist, and cover image.
2. `lib/recording.ts` gains `searchRecordings(text)`, which calls the RPC and
   maps rows to `Recording`.
3. `app/(tabs)/library.tsx` debounces the search box (350 ms), calls the RPC
   when the query is non-empty, and pages those results by session with the
   existing "Load more" button (15 member / 20 admin per page). Browse
   pagination is unchanged.

## Non-goals

- No change to `getRecordings`, pagination, page sizes, or the browse list.
- No full-text search, ranking, or trigram index (unnecessary at this scale).
- No search over playlists as a separate filter; title + playlist substring.
- No change to playback, downloads, guest gating, or part labelling beyond
  reusing `arrangeRecordingParts` on the returned rows.

## Behaviour

- Search matches a case-insensitive substring of the session `title` or
  `playlist`. `%` and `_` typed by the user are matched literally.
- The function limits **sessions**, not rows, so every part of a matching
  session comes back together and `arrangeRecordingParts` can label it.
  Search pages by session with the same sizes as browse (15 member / 20 admin);
  "Load more" requests the next session window. The per-call maximum is 100
  sessions and there is no total cap, so search can walk the whole library.
- Results are ordered by the session's most recent part, descending.

## Security

- The function is `security invoker` and read-only. Row Level Security does the
  access control, so the caller's identity, not a client-supplied flag, decides
  visibility:
  - guest / member: `publish = true` rows on `ended` sessions;
  - admin: every completed row on an `ended` session.
- No client-supplied `is_admin` parameter (that would be spoofable).
- `execute` is revoked from `PUBLIC` and granted to `anon`, `authenticated`,
  and `service_role`.
- No new write path, policy, bucket, or edge function.

## Success criteria

- A member can find a recording that is **not** on the first loaded page.
- Guest, member, and admin each see exactly what they see today for the same
  session.
- Typing `%` or `_` does not turn into a wildcard.
- Multi-part sessions returned by search stay adjacent and labelled.
- "Load more" while searching appends the next session window without
  duplicating or splitting a session.
- `npm test`, `npm run typecheck`, and `npm run lint` stay green.
- No change to browse pagination, playback, or recording access.
