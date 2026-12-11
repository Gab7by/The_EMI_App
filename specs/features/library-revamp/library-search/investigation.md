# Investigation — Server-side search on the recordings list (2026-12-09)

Follow-up investigation to `frame.md` / `plan.md` in this folder (mini feature
L-8).

## Question

The library search box currently filters **client-side** over the rows already
loaded (`app/(tabs)/library.tsx` → `filteredRecordings` → `getRecordings`).
As the recordings list grows, does it make sense to move that search to the
database/server side?

## Current behaviour (verified in code)

- `lib/recording.ts` → `getRecordings(isAdmin, limit, offset)` takes no search
  input and returns completed rows on ended podcasts (members additionally
  require `publish = true`), ordered by `started_at` descending.
- `app/(tabs)/library.tsx` → `filteredRecordings` runs
  `filter(Boolean).some(v => v.toLowerCase().includes(query))` over the loaded
  array, on `podcast_title` and `playlist` only.
- Because the array is what was fetched (15 rows member / 20 admin per page) and
  "Load more" appends, the search box only ever sees the loaded window. It cannot
  see anything beyond the current page until the user loads more.

## Scale

- 254 rows in `podcast_recordings` as of 2026-12-09; ~170 member-visible
  (completed + ended + publish).
- Page sizes: `USER_PAGE_SIZE = 15`, `ADMIN_PAGE_SIZE = 20` in
  `app/(tabs)/library.tsx`.

## Proposed shape (if implemented)

- `getRecordings(isAdmin, limit, offset, search?: string)` adding a text filter
  on the embedded session (`live_podcasts.title`, `live_podcasts.playlist`).
- Keep the member/admin publish rules in the same query; use
  `.range(offset, offset + limit - 1)` so pagination and search compose.

## Viability findings (2026-12-09, live)

- Raw PostgREST requests with an embedded-resource filter
  (`live_podcasts.title=ilike.*…`) plus an embedded select returned
  `PGRST108` ("'live_podcasts' is not an embedded resource in this request"),
  even though the same select without the filter returned 200. Variants with the
  `!inner.title` alias returned different errors (column-not-found), confirming
  that the exact embedded-filter key syntax is not behaving as hoped here.
- Conclusion: embedded-resource ilike filtering is **not yet proven** for this
  project's PostgREST version; it needs a focused retry before it can be built
  against.
- An RPC (e.g. `search_podcast_recordings`) joining inside a `security definer`
  function would use proven RPC semantics, but adds a database object.

## Options considered

1. **Fetch-all + client search** — change `getRecordings` to fetch the full set
   and keep the existing local filter. Fixes the real gap (search scope) with no
   new query surface; bigger payload today, irrelevant at current scale.
2. **Server-side via embedded ilike** — direct port of the current filter; blocked
   on the PGRST108 finding above.
3. **Server-side via RPC** — join + text search in one function; proven, but a
   migration plus RLS reasoning inside the function.

## Take

- The gap is real but mild at current scale; it should not block or shape L-8.
- L-8 was display-level only and deliberately left pagination alone.
- Recommended follow-up (not started): move the library search server-side, likely
  via option 3 (RPC) or option 2 once verified, with the member/admin publish
  rules preserved inside the query/function.

- **Status:** Implemented the RPC path on 2026-12-10 — see `frame.md`,
  `plan.md`, and `verification.md` in this folder. The function is
  `public.search_podcast_recordings` (RLS-scoped, session-capped). The earlier
  embedded-`ilike` probes below remain the reason the SQL function was chosen.
