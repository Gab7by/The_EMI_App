# Verification — Book Reader Presentation (L-12.3)

**Status:** Implemented and published to preview (2026-11-30). Android device QA
2026-12-02: 8 of 10 member rows pass; offline error/retry and
small-device/landscape remain open, as do the guest and regression rows.
**Date:** 2026-11-30 (QA pass 2026-12-02)
**Roadmap phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)

## Evidence

- Commit `d59b2d8` — reader, chrome, resume, jump, contents.
- `components/library/book-reader.tsx` — immersive reader: horizontal paging,
  fading chrome, loading progress, resume hint, error/retry, sheet wiring.
- `components/library/book-jump-sheet.tsx` — page jump, ±10, start over.
- `components/library/book-contents-sheet.tsx` — PDF outline list.
- `lib/book-reading-position.ts` — device-local position store via
  `expo-file-system`; tolerant parse, clamping, 50-book pruning, debounced
  writes.
- `lib/book-reading-position.test.ts` — 13 unit tests.
- `app/(tabs)/library.tsx` — inline PDF modal replaced by `BookReader`; guest
  gate and upload flow unchanged.
- Viewer behavior kept from the caching fix: persistent native cache keyed by
  `storage_path`, 9-minute signed-URL reuse, retry clears the cached copy.

## What was verified

- Reader extracts cleanly; `library.tsx` no longer owns PDF state.
- Horizontal one-page-per-swipe configuration: `horizontal`, `enablePaging`,
  `fitPolicy="page"`, `spacing={0}`.
- Chrome fades after 2.5 s, toggles on page tap, and stays visible while a
  sheet is open or an error is shown.
- Resume reads before the document opens (no page-1 flash), clamps stale pages
  to the document, and persists page changes, close, and app background.
- Jump clamps input to `1…pageCount`; "Start from the beginning" clears the
  saved entry.
- Contents only renders when the PDF outline is non-empty.
- File storage failure paths log and never block reading; corrupt JSON parses
  to an empty map.

## Checks

| Step | Check | Result | Date |
|---|---|---|---|
| 1 | `npm run typecheck` | Pass | 2026-11-30 |
| 1 | `npm test -- --runInBand` | Pass — 108 tests, 11 suites | 2026-11-30 |
| 1 | `npm run lint` | Pass — 0 errors, 32 warnings (no new warnings) | 2026-11-30 |
| 2 | `npx expo export --platform android` | Pass | 2026-11-30 |
| 6 | Device design sign-off (Gate G2) | Partial — 8/10 member rows pass on Android 2026-12-02 | — |
| 6 | Preview OTA (Gate G3) | Published — Android group `3337a5d2-be28-4f0b-aebc-b38aff3b2e95` (runtime `0419f5…`); iOS group `39d02a13-25b5-4916-b713-7cad4e37dd96` (runtime `ea965f…`); commit `29e524a` | 2026-11-30 |

## Manual QA rows

### Member / admin

- [x] Opening a book shows the page edge-to-edge; one page per horizontal
  swipe; pinch and double-tap zoom still work. — 2026-12-02.
- [x] Chrome shows the title pill, close, and `current / total`; it fades after
  ~2.5 s and a page tap toggles it. — 2026-12-02.
- [x] Close returns to the Books list; Android back does the same. — 2026-12-02.
- [x] Reopen the same book: it resumes on the last page, shows "Resumed on page
  N" briefly, and the PDF appears without re-downloading. — 2026-12-02.
- [x] Fully restart the app and reopen: the position is still there. — 2026-12-02.
- [x] Page pill opens the jump sheet; out-of-range input clamps; "Start from the
  beginning" returns to page 1. — 2026-12-02.
- [x] A PDF with bookmarks shows the contents icon; selecting an entry jumps and
  closes. A PDF without bookmarks shows no contents icon. — 2026-12-02.
- [x] First open shows download progress; a cached open opens immediately.
  — 2026-12-02.
- [ ] With the network off and an expired link, the error card appears and
  "Try again" recovers once the network returns.
- [ ] Chrome buttons remain reachable on a small device and in landscape; the
  page indicator does not collide with the home indicator.

### Guest

- [ ] Tapping a book still triggers the Join prompt; no reader, room name, or
  token is exposed.

### Regression

- [ ] Bible still opens at its home, closes to the previous section, and the
  live-podcast share path is unchanged.
- [ ] Books upload sheet still opens, closes by backdrop/X/back, and uploads.

## Known gaps

- Android QA ran 2026-12-02 (8 of 10 member rows). iOS, the offline error card,
  landscape/small-device reachability, and the guest/regression rows are still
  untested.
- Resume is device-local; it does not sync across devices or accounts.
- The page indicator uses the PDF page index, which can differ from a printed
  page number.
- `fitPolicy` is fixed at `'page'` for paging; there is no fit-width toggle.
- Contents depends on the PDF shipping bookmarks; many print PDFs do not.
- Thumbnails, text search, selection, annotations, and save/share are out of
  scope.

## How to re-verify

1. `npm run typecheck && npm test -- --runInBand && npm run lint`.
2. Open Library → Books → a PDF; check paging, chrome fade, jump, contents, and
   resume (close, reopen, then restart the app).
3. `eas update --branch preview` after Gate G3, then run the manual QA rows.
