# Verification — Library Experience Redesign (L-12.2)

**Status:** Implemented and published to preview (2026-11-28; PDF caching
follow-up 2026-11-30) — local checks pass; manual device QA pending.
**Date:** 2026-11-30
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

- [ ] Sermons play; mini player and full player controls work with pressed
  feedback.
- [ ] Books list opens; a PDF renders; a failed URL shows retry, not a spinner.
- [ ] Reopening the same book is fast and does not download it again (open,
  close, reopen; it should render immediately rather than refetch).
- [ ] Bible opens at the Bible home, not the last chapter.
- [ ] Floating reading button changes translation and text size.
- [ ] Copyright + `api.bible` link remain visible.

### Admin

- [ ] Books header upload action opens the sheet; close button and backdrop
  dismiss it.
- [ ] Pick a PDF, name it, upload; success; the book appears without a manual
  refresh.
- [ ] Validation rejects a non-PDF and an oversized file with a readable
  message.
- [ ] Turning the network off shows an inline error, not a silent failure.
- [ ] Sermon publish/delete controls still work.

### Live podcast

- [ ] Host opens Bible, selects a passage, "Share with everyone".
- [ ] Member jumps to the shared book/chapter/translation.
- [ ] Host controls are not shown to members.

## Known gaps

- No device QA yet (the preview OTA is published; run the QA rows above).
- The upload round trip uses the proven `fetch → arrayBuffer` path but still
  needs a device confirmation with the new bucket.
- Background playback and the app-wide sweep are out of scope for this feature.

## How to re-verify

1. `npm run typecheck && npm test -- --runInBand && npm run lint`.
2. Read the `books` bucket back (already applied 2026-11-28):
3. `eas update --branch preview`, then run the manual QA rows above.
4. For a quick regression check: open Library, switch all three sections, open
   Bible (must start at Bible home), close (must return to the previous
   section), then upload a PDF as admin.
