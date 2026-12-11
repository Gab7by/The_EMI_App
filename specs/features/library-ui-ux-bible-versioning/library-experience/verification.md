# Verification — Library Experience Redesign (L-12.2)

**Status:** Implemented and published to preview (2026-11-28; PDF caching
follow-up 2026-11-30). Android device QA 2026-12-02: member and admin rows pass;
guest and live-podcast rows still open, and a sign-out state leak was found
(Defect D-2 below).
**Date:** 2026-11-30 (QA pass 2026-12-02)
**Roadmap phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)

## Evidence (audit only)

These are observations from the pre-implementation audit, not checks of the new
work:

- `app/(tabs)/library.tsx:274` — hard-coded "Sermons" label outside the view
  conditional.
- `app/(tabs)/library.tsx:277-291` — inactive pill colour is set on the
  `Pressable` (`View`), so the child `Text` renders black on the dark
  background.
- `app/(tabs)/library.tsx:278` — section order is Sermons → Bible → Books.
- `app/(tabs)/library.tsx:293-297, 300-316` — sermon count and search render on
  every section.
- `app/(tabs)/library.tsx:39-40, 53, 359` + `components/podcast/bibleReader.tsx:53`
  — Library never clears the last book/chapter, so Bible reopens in the reader;
  close always returns to Sermons.
- `components/podcast/bibleReader.tsx:100, 354, 373, 405, 440` — stacked top
  chrome before verse 1.
- `lib/books.ts:15-19, 44-67` — `getBooks` and `uploadBook` swallow errors.
- Live project (2026-11-28): `storage.buckets` has no `books` row;
  `public.books` has 0 rows.
- `specs/features/library-revamp/pdf-books/verification.md:34` — upload round
  trip still recorded as pending.

## Implementation evidence (2026-11-28)

- Library shell rebuilt around `components/library/library-header.tsx` and
  `components/library/library-section-rail.tsx` (Sermons → Books → Bible).
- Books: `components/library/book-row.tsx`,
  `components/library/upload-book-sheet.tsx`, typed `lib/books.ts`, pure
  `lib/book-upload.ts`, and
  `supabase/migrations/20261128120000_create_books_storage_bucket.sql`
  (applied; readback verified).
- Bible: `components/podcast/bibleReader.tsx` now has a home step (translation
  chips + search + OT/NT list), compact reader, floating reading pill, and
  `components/podcast/bibleReadingSheet.tsx`.
- Pressed feedback: `components/ui/pressable-scale.tsx` applied to sermon rows,
  the mini player, the rail, Books, and Bible controls.
- Library-only reset: `app/(tabs)/library.tsx` clears book/chapter on Bible
  entry and close, and returns to the previous section.
- PDF caching (2026-11-30): `PdfView` uses `cache: 'persistent'` with the
  immutable `books.storage_path` as `cacheKey` and a 7-day `maxAgeMs`, so a
  reopen serves the stored PDF without downloading it again. `lib/books.ts`
  reuses signed URLs for 9 minutes to skip the round trip; `invalidateBookSignedUrl`
  plus a native cache-entry removal make "Try again" start clean.

## Follow-up — admin book delete (L-12.4, 2026-11-30)

- `lib/books.ts` → `deleteBook` removes the `books` row, drops the cached
  signed link, then removes the PDF from the private `books` bucket. A storage
  failure leaves a private orphan rather than a broken row.
- `components/library/book-row.tsx` shows an admin-only trash action; the
  Library confirms with a destructive alert, updates the query cache, and
  deletes the saved reading position.
- Migration `20261130120000_add_books_storage_delete_policy.sql` adds the
  admin-only `storage.objects` DELETE policy for `bucket_id = 'books'`,
  mirroring the recordings policy. It was applied to the live project on
  2026-11-30; `pg_policies` shows `Admins can delete book files` (DELETE,
  `{authenticated}`) alongside the existing read policy. The MCP recorded the
  history row as version `20261130153912` with name
  `add_books_storage_delete_policy`; the local file keeps its
  `20261130120000` prefix, the same MCP-vs-filename pattern already present for
  `20261122153000`. The SQL is idempotent (`drop policy if exists` + `create
  policy`), so a later `db push` re-run is harmless; migration-history
  reconciliation stays a Phase 13 item.
- The single orphaned PDF left from the earlier upload
  (`1795888629617_Murder_at_Cape_Three_Points_Darko_Dawson_mystery_3_Kwei_J_Qu.pdf`,
  14,624,368 bytes) was removed through the Storage API from the Dashboard on
  2026-11-30. `public.books` has 0 rows and `storage.objects` for the bucket now
  holds only the 0-byte `.emptyFolderPlaceholder` the Dashboard creates. No SQL
  table delete was used, so no physical file was orphaned.
- Tests: `lib/books.test.ts` covers row-then-file order, no file removal when
  the row delete fails, and success when only storage cleanup fails.

| Check | Result | Date |
|---|---|---|
| `npm run typecheck` | Pass | 2026-11-30 |
| `npm test -- --runInBand` | Pass — 111 tests, 11 suites | 2026-11-30 |
| `npm run lint` | Pass — 0 errors, 32 warnings | 2026-11-30 |
| `npx expo export --platform android` | Pass | 2026-11-30 |
| Preview OTA | Android `63429cdf-deb7-4e55-be2a-f07290e1db15`; iOS `4f2c6a79-7838-485a-a4cd-dd3fea44b8c3`; commit `ba81dce` | 2026-11-30 |
| Migration application | Pass — `20261130153912` / `add_books_storage_delete_policy` in history; admin DELETE policy present | 2026-11-30 |
| Orphan cleanup | Pass — `books` bucket has no PDFs; only the 0-byte `.emptyFolderPlaceholder` remains | 2026-11-30 |

Manual QA: as admin, tap a book's trash action, confirm it disappears from the
list and reopening it fails; cancel leaves it untouched; members/guests see no
trash action.

Known gap: the native PDF cache entry for a deleted book is left in the
device's persistent cache; the library only exposes removal by entry key and
the key is derived natively. It contains only the private PDF and is cleared
with the app's cache. Removing it can be a follow-up if delete volume grows.

## Checks (to be filled in as steps complete)

| Step | Check | Result | Date |
|---|---|---|---|
| 1 | `npm run typecheck` | Pass | 2026-11-28 |
| 1 | `npm test -- --runInBand` | Pass — 90 tests, 9 suites | 2026-11-28 |
| 2 | Rail/header visual check, 320 pt + 430 pt | Pending device QA | — |
| 3 | Guest/member/admin Sermons pass | Pending device QA | — |
| 4 | `select ... from storage.buckets where id='books'` | Pass — private, 52,428,800 B, `application/pdf` | 2026-11-28 |
| 4 | Admin upload round trip on device | Pending device QA | — |
| 4 | Member open + guest Join prompt | Pending device QA | — |
| 5 | Library Bible start/reset | Pending device QA | — |
| 5 | Live podcast host share → member jump | Pending device QA | — |
| 6 | `npm run typecheck` (after Step 5) | Pass | 2026-11-28 |
| 6 | `npm test -- --runInBand` (after Step 5) | Pass — 90 tests, 9 suites | 2026-11-28 |
| 6 | `npm run lint` (0 errors) | Pass — 0 errors, 32 warnings (no new warnings) | 2026-11-28 |
| 6 | Preview OTA | Published — iOS group `ad8969bc-8b3a-45a1-a1f9-0cfa13ce28e6`; Android group `57813a98-fc13-4acb-a304-f6a865ad55b9`; commit `b3d80d4` | 2026-11-28 |
| 6 | Manual QA | Pending device pass | — |
| 7 | PDF cache: `npm run typecheck` | Pass | 2026-11-30 |
| 7 | PDF cache: `npm test -- --runInBand` | Pass — 95 tests, 10 suites | 2026-11-30 |
| 7 | PDF cache: `npm run lint` | Pass — 0 errors, 32 warnings (no new warnings) | 2026-11-30 |
| 7 | PDF cache: preview OTA | Published — Android group `395c2706-0b4c-48d1-94fc-433a6976d527` (runtime `0419f5…`); iOS group `5c52c4d6-a4fc-4a54-bccd-9412c13ce91a` (runtime `ea965f…`); commit `cd1dec1` | 2026-11-30 |

## Manual QA rows

### Guest

- [ ] Library opens on Sermons; rail order is Sermons → Books → Bible.
- [ ] Sermons show metadata + lock overlay; tapping routes to Join.
- [ ] Books list is readable; tapping a book routes to Join.
- [ ] Bible home opens; all six translations are selectable; a chapter reads.
- [ ] No room name or token is exposed.

### Member

- [x] Sermons play; mini player and full player controls work with pressed
  feedback. — 2026-12-02.
- [x] Books list opens; a PDF renders; a failed URL shows retry, not a spinner.
  — 2026-12-02.
- [x] Reopening the same book is fast and does not download it again (open,
  close, reopen; it should render immediately rather than refetch). — 2026-12-02.
- [x] Bible opens at the Bible home, not the last chapter. — 2026-12-02.
- [x] Floating reading button changes translation and text size. — 2026-12-02.
- [x] Copyright + `api.bible` link remain visible. — 2026-12-02.

### Admin

- [x] Books header upload action opens the sheet; close button and backdrop
  dismiss it. — 2026-12-02.
- [x] Pick a PDF, name it, upload; success; the book appears without a manual
  refresh. — 2026-12-02 (end-to-end round trip confirmed).
- [x] Validation rejects a non-PDF and an oversized file with a readable
  message. — 2026-12-02.
- [x] Turning the network off shows an inline error, not a silent failure.
  — 2026-12-02.
- [x] Sermon publish/delete controls still work. — 2026-12-02.

### Live podcast

- [ ] Host opens Bible, selects a passage, "Share with everyone".
- [ ] Member jumps to the shared book/chapter/translation.
- [ ] Host controls are not shown to members.

## Defect D-2 — sign-out leaves the sermon player alive for guests (found 2026-12-02, fixed 2026-12-02)

**Symptom (reported).** Signed in and playing a sermon, then sign out. Entering
as a guest, the Library still remembers that something is playing and the guest
can resume it.

**Cause (code).** The player now lives at the root, above the auth guards:

- `components/recording/recording-player-provider.tsx` never read
  `useAuthStore`, so it did not react to `clearAuth()` (called by the sign-out
  path and the auth listener). It kept `currentRecording`, `currentIndex`, and
  the native `useAudioPlayer` with the source still loaded — which may be a
  local cache file, not a signed URL.
- `app/(tabs)/library.tsx` rendered `MiniPlayerBar` whenever
  `currentRecording` was non-null, with no `isGuest` check.
- `resumePlayback` / `ensureAudioReadyForPlayback` only consulted live-podcast
  state, never auth.

**Why it matters.** AGENTS.md: guests browse public content but cannot play
recordings. A local/cached source needs no signed URL, so the RLS-gated URL path
was bypassed entirely by this leftover state. The guest row lock overlay was
also wrong: the previous member's row was still marked as the active track.

**Fix (2026-12-02).** One sign-out teardown, shared by the player and the rest
of the app:

- `lib/recording-access.ts` (new, unit-tested): `canUseSermonPlayer` (only
  `signed-in` may play) and `shouldTearDownSession` (fires exactly when auth
  leaves `signed-in`; not on bootstrap or sign-in).
- `recording-player-provider.tsx` subscribes to `authStatus` and calls `stop()`
  on that transition; `stop()` also invalidates in-flight loads and clears the
  queue. `loadRecording`, `resumePlayback`, and `togglePlayPause` refuse to
  start anything unless the session is signed in, which closes the
  device-global-download path too.
- `app/(tabs)/library.tsx` gates `handlePlay`, the mini player, and the player
  screen on the same predicate (a guest gets the join prompt).
- `app/_layout.tsx` runs the rest of the teardown on the same transition:
  `useLiveKitStore.getState().clearRoom()` (disconnects the room, stops the
  published mic, clears the Android foreground service), `queryClient.clear()`
  (the member's `['recordings']`, `['books']`, `['profile']` entries never reach
  a guest or the next account), and `clearBookSignedUrlCache()` in
  `lib/books.ts` (newly exported).

The decision on downloads: cached/downloaded sermon files are **not** purged on
sign-out; playback is refused at the player instead, so a member's offline
library survives signing back in.

**Verification.** `lib/recording-access.test.ts` covers the guest/member/admin
branches of both predicates; `npm test` 132/132 (13 suites), `npm run
typecheck` clean, `npm run lint` 0 errors.

## Known gaps

- Android device QA ran 2026-12-02: member and admin rows pass. Guest rows,
  live-podcast share/jump, offline error/retry, and the book-reader landscape
  row are still untested.
- Defect D-2 (sign-out left the player alive for a guest) was fixed 2026-12-02
  together with the LiveKit-room/query-cache teardown; the player gates and the
  auth predicate are unit-tested.
- The upload round trip uses the proven `fetch → arrayBuffer` path; confirmed on
  device 2026-12-02.
- Background playback and the app-wide sweep are out of scope for this feature.

## How to re-verify

1. `npm run typecheck && npm test -- --runInBand && npm run lint`.
2. Read the `books` bucket back (already applied 2026-11-28):
3. `eas update --branch preview`, then run the manual QA rows above.
4. For a quick regression check: open Library, switch all three sections, open
   Bible (must start at Bible home), close (must return to the previous
   section), then upload a PDF as admin.
