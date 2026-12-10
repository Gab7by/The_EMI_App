# Plan — Server-Side Library Search

- **Frame:** [`frame.md`](./frame.md) · **Research:** [`investigation.md`](./investigation.md)
- **Status:** Approved 2026-12-10.

## File allowlist

| File | Change |
|---|---|
| `supabase/migrations/20261210120000_search_podcast_recordings.sql` | New: the RPC + grants + rollback note |
| `lib/recording.ts` | Add `searchRecordings` |
| `app/(tabs)/library.tsx` | Debounced query, server results, hide "Load more" while searching |
| `specs/features/library-revamp/library-search/{frame,plan,verification}.md` | This record |

No other file may change. No policy, bucket, edge function, or table is touched.

## Steps

1. **Migration** — create `public.search_podcast_recordings`. Session-limited
   CTE, literal `%`/`_` escaping, invoker security, grants.
   **Gate A:** applied to the remote project; function exists.
2. **Access verification** — simulate `anon`, a member, and an admin against the
   function; confirm counts match the policies. Check literal wildcard input and
   that a multi-part session returns all its parts.
   **Gate B:** guest/member/admin evidence recorded before any client change.
3. **Client data layer** — `searchRecordings(text, limit = 40, offset = 0)` calls
   `supabase.rpc('search_podcast_recordings', …)` and throws on error so the
   screen can show a retry state.
4. **Screen** — 350 ms debounce, `useQuery(['recordings','search',term])`,
   results replace the browse list while searching, loading/error/empty states,
   session-sized paging through the existing "Load more", reused part
   arrangement and queue.
   **Gate C:** typecheck, tests, lint green.
5. **Record** — `verification.md`, roadmap/index notes; commit.

## Manual QA (Android)

- [ ] Member: search a title that is not in the first page; result appears.
- [ ] Member: unpublished recording never appears in search.
- [ ] Admin: unpublished recording appears in search with its controls.
- [ ] Guest: search results visible; tapping still opens the join prompt.
- [ ] Search `%` returns no accidental wildcard matches.
- [ ] Multi-part session found by search shows `Part n of N` correctly.
- [ ] "Load more" while searching appends the next matching sessions without
      duplicates or a split part.
- [ ] Clearing search restores the browse list and its own "Load more".

## Rollback

1. `drop function if exists public.search_podcast_recordings(text, int, int);`
2. Revert `lib/recording.ts` and `app/(tabs)/library.tsx`.

No data is written; no storage or auth state changes.
