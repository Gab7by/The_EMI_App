# Verification — Server-Side Library Search

- **Status:** Implemented 2026-12-10; access verified against the live database;
  Android device QA passed 2026-12-10 on the preview build (runtime
  `0419f5fe…`). iOS not run.
- **Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md) ·
  **Research:** [`investigation.md`](./investigation.md)

## What was implemented

| Piece | Change |
|---|---|
| `supabase/migrations/20261210120000_search_podcast_recordings.sql` | New read-only RPC `public.search_podcast_recordings(search_text, limit_count, offset_count)`. Session-capped, RLS-scoped (`security invoker`), literal `%`/`_`/`\` escaping, grants to `anon`, `authenticated`, `service_role` |
| `lib/recording.ts` | `searchRecordings(text, limit = 40, offset = 0)` calls the RPC, maps flat rows to `Recording`, throws on error so the screen can retry |
| `app/(tabs)/library.tsx` | 350 ms debounce; `useQuery(['recordings','search',term])`; search results replace the browse list; loading/error/retry/refresh states follow the active source; "Load more" pages search by session (15 member / 20 admin) and appends; results still go through `arrangeRecordingParts` |

No change to `getRecordings`, browse pagination, playback, downloads, storage,
policies, or edge functions. The function performs no writes.

## Security evidence (live, 2026-12-10)

Simulated roles with `set local role` + `request.jwt.claims`, then called the
function. Session used: `VISIONS` (2 completed rows: 1 published, 1 unpublished).

| Caller | `VISIONS` rows | Unpublished rows |
|---|---|---|
| `anon` | 1 | 0 |
| `member` (`8ed75ebe-…`) | 1 | 0 |
| `admin` (`b6deffb4-…`) | 2 | 1 |

So the function inherits the existing policies exactly: guests/members see only
`publish = true` rows on ended sessions, admins see every completed row. There
is no client-supplied admin flag.

Literal-input probes (no accidental wildcards):

| Search text | Rows |
|---|---|
| `GREAT FAITH` | 3 |
| `great faith` | 3 |
| `%` | 0 |
| `_` | 0 |
| `\` | 0 |
| `` (empty) | 42 |
| `zzzz-no-match` | 0 |

Session paging and parts behaviour:

| Probe | Result |
|---|---|
| `GREAT FAITH`, `limit_count = 1` | 2 rows, 1 distinct session (both parts returned) |
| `GREAT FAITH`, `limit_count = 1, offset_count = 1` | 1 distinct session (the next one) |
| empty search, pages of 15 (`offset` 0 / 15 / 30) | 15 / 15 / 15 sessions, **0 overlap** between adjacent pages |

So the client's "Load more" walks sessions without duplicating or splitting a
session's parts.

REST as `anon` (PostgREST, not just SQL):

- `POST /rest/v1/rpc/search_podcast_recordings` with `{"search_text":"GREAT FAITH"}` → **200**, 3 rows.
- The two parts of `7f704e82-…` arrive together and ascending (`11:59:07`, then `15:02:25`), so `arrangeRecordingParts` labels them `Part 1 of 2` / `Part 2 of 2`.

Security advisors: no new finding for this function. The remaining advisories
(`get_home_data` search path, `pg_net` in `public`, pre-existing definer
functions, leaked-password protection) predate this change.

## Automated checks

| Check | Result |
|---|---|
| `npm run typecheck` | Pass (2026-12-10) |
| `npm test -- --runInBand` | 14 suites, 144 tests, all pass |
| `npm run lint` | 0 errors (32 pre-existing warnings) |
| `eas` / runtime | No native, config, or dependency change; OTA-compatible |

## Manual QA — Android, passed 2026-12-10

- [x] Member: search a title that is not on the first loaded page; it appears.
- [x] Member: an unpublished recording never appears in search.
- [x] Admin: an unpublished recording appears with its publish/delete controls.
- [x] Guest: search results are visible; tapping still opens the join prompt.
- [x] Typing `%` or `_` yields no accidental matches.
- [x] A multi-part session found by search shows `Part n of N` and plays in order.
- [x] "Load more" while searching appends the next matching sessions without
      duplicates or a split part.
- [x] Clearing search restores the browse list and its own "Load more".
- [x] Result count matches the number of cards shown.

## Known limits (accepted)

- Search pages by **session** at the browse sizes (15 member / 20 admin); a
  single RPC call may request up to 100 sessions. There is no total cap, so
  "Load more" can walk the whole library.
- Substring match only, no ranking or typo tolerance.
- No trigram index: `ilike '%term%'` scans, which is negligible at 254 rows.
  If the library grows into the thousands, add `pg_trgm` GIN indexes on
  `live_podcasts.title` and `playlist`, or move to `tsvector` search.
- While the user is typing (before the 350 ms debounce fires) the browse list is
  still shown; this is intentional so the screen never flashes empty.

## Rollback

1. `drop function if exists public.search_podcast_recordings(text, integer, integer);`
2. Revert `lib/recording.ts` and `app/(tabs)/library.tsx` (search returns to the
   client-side filter over loaded rows).

No data, storage, policy, or auth state is changed, so no data rollback is
needed.
