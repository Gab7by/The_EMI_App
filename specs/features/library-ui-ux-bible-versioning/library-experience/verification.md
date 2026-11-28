# Verification — Library Experience Redesign (L-12.2)

**Status:** Not started — frame + plan drafted (2026-11-28); no implementation
performed.
**Date:** 2026-11-28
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

## Checks (to be filled in as steps complete)

| Step | Check | Result | Date |
|---|---|---|---|
| 1 | `npm run typecheck` | Not run | — |
| 1 | `npm test -- --runInBand` | Not run | — |
| 2 | Rail/header visual check, 320 pt + 430 pt | Not run | — |
| 3 | Guest/member/admin Sermons pass | Not run | — |
| 4 | `select ... from storage.buckets where id='books'` | Not run | — |
| 4 | Admin upload round trip on device | Not run | — |
| 4 | Member open + guest Join prompt | Not run | — |
| 5 | Library Bible start/reset | Not run | — |
| 5 | Live podcast host share → member jump | Not run | — |
| 6 | `npm run lint` (0 errors) | Not run | — |
| 6 | Preview OTA + manual QA | Not run | — |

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

- No device QA yet.
- The `books` bucket migration is not applied.
- The RN upload body type (`Uint8Array` vs `ArrayBuffer`) is unverified.
- Background playback and the app-wide sweep are out of scope for this feature.

## How to re-verify

1. `npm run typecheck && npm test -- --runInBand && npm run lint`.
2. Apply the books bucket migration and read it back.
3. `eas update --branch preview`, then run the manual QA rows above.
4. For a quick regression check: open Library, switch all three sections, open
   Bible (must start at Bible home), close (must return to the previous
   section), then upload a PDF as admin.
