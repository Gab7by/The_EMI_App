# Plan — Book Reader Presentation (L-12.3)

**Status:** Approved 2026-11-30. Steps 1–6 implemented; preview OTA published
(2026-11-30); device design sign-off and manual QA pending.
**Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning.
**Frame:** [`frame.md`](./frame.md)

## Approach

Move the book PDF out of the Library screen into a dedicated reader component
and give it a reader's interaction model: edge-to-edge horizontal paging, a
near-black backdrop, chrome that floats and fades, local resume state, and
optional jump/contents sheets built from data the viewer already provides.

Rejected alternatives:

- **Keep vertical scrolling and only restyle the header.** Cheaper, but it
  leaves the "file preview" feel and the no-page-number problem intact.
- **Add AsyncStorage for resume.** It is not installed; adding it needs a new
  native build, which breaks the OTA-only constraint. `expo-file-system` gives
  the same result with no rebuild.
- **Custom PDF download/render layer for paging.** The installed viewer already
  paginates, zooms, reports pages, and exposes outlines; re-implementing that
  would add risk for no gain.
- **Fixed header instead of fading chrome.** Contradicts the edge-to-edge
  direction and permanently costs reading height.

## Interaction specification

- **Backdrop:** `#071009` behind letterboxed pages; no fixed bars.
- **Paging:** `horizontal`, `enablePaging`, `fitPolicy: 'page'`, zero spacing,
  hidden scroll indicators. Pinch and double-tap zoom remain available.
- **Top chrome:** close circle + one-line title pill (book name). Sits inside
  the top safe area.
- **Bottom chrome:** page pill `12 / 240` (opens jump) and a contents icon when
  the PDF has an outline. Sits above the bottom inset.
- **Fade:** chrome visible on open, auto-hides after 2.5 s of no interaction,
  toggles on `onPageTap`, restores on interaction, and stays visible while a
  sheet is open. Animated opacity + 8px translate with Reanimated.
- **Resume hint:** a small "Resumed on page 12" pill fades in below the top
  chrome for ~2 s when a saved position beyond page 1 was restored.
- **Loading:** pages render behind a centered card with a title ("Preparing
  book…"), a determinate bar when `onLoadProgress` reports a total, and no
  default viewer spinner (`renderActivityIndicator={() => null}`).
- **Error:** the existing full-screen error/retry card, restyled on the reader
  backdrop; retry keeps the current cache-busting behavior.

## Steps

### Step 0 — Approval gate

**Status:** Pending.

No code until the frame and plan are approved.

### Step 1 — Local reading-position store

**Goal:** durable per-book page position without a new dependency.

**Work:**

- `lib/book-reading-position.ts`:
  - Types `ReadingPosition { page; pageCount?; updatedAt }` and a book-id map.
  - Pure helpers: `parseReadingPositions(raw)` (tolerant of corrupt/missing
    JSON), `clampPage(page, pageCount)`, `setReadingPosition(map, bookId,
    position, limit)` (new map, pruned to the 50 most recent by `updatedAt`).
  - File-backed helpers using `expo-file-system` (`Paths.document`,
    `new File(...)`, `text()`, `write()`, `exists`, `create`), with a
    module-level map cache and a debounced writer:
    `loadReadingPositions()`, `getReadingPosition(bookId)`,
    `saveReadingPosition(bookId, entry)`, `clearReadingPosition(bookId)`,
    `flushReadingPositions()`.
  - Writes are best-effort: failures log and never break reading.
- `lib/book-reading-position.test.ts`: parse fallback, clamping, pruning
  order/limit, update-in-place, and clearing.

**Verification:** `npm test -- --runInBand`; `npm run typecheck`.

**Rollback:** delete both files; nothing imports them yet.

### Step 2 — Extract the reader and page horizontally

**Goal:** the same reliable PDF behavior in a dedicated, full-screen paged
reader, with branded load and error states.

**Work:**

- `components/library/book-reader.tsx` (new): owns signed-URL fetching,
  `PdfCache` retry invalidation, `PdfView`, load/progress/error state,
  page/pageCount/outline state, and a minimal always-visible close control
  (chrome arrives in Step 3).
- `app/(tabs)/library.tsx`: remove the inline modal, `pdfUrl`, `pdfError`,
  `loadPdf`, `handleRetryBook`, `bookPdfSource`, and the PDF-related imports;
  render `<BookReader book={openBook} onClose={handleCloseBook} />` when
  `openBook` is set. Keep the guest gate and upload flow untouched.
- Viewer: `horizontal`, `enablePaging`, `fitPolicy="page"`, `spacing={0}`,
  hidden scroll indicators, persistent cache source kept from the current fix.
- Loading card with progress; error card with retry.

**Verification:** `npm test`, `npm run typecheck`, `npm run lint`,
`npx expo export --platform android`; on device: paged swiping, cached reopen,
error retry.

**Gate G1:** device smoke check of paging, loading, and retry before adding
chrome.

**Rollback:** restore the previous inline modal from git; no data changes.

### Step 3 — Fading chrome and resume

**Goal:** edge-to-edge reading with controls that appear when wanted, and
reopen where the member stopped.

**Work:**

- Top chrome: close + title pill. Bottom chrome: page pill + contents slot.
  Absolute overlays with `pointerEvents="box-none"`; Reanimated fade/translate.
- Auto-hide after 2500 ms; `onPageTap` toggles; interactions reset the timer;
  chrome is forced visible while a sheet is open.
- Read the saved position when opening; pass `initialPage`; show the resume
  hint when the restored page is beyond page 1. Persist on page change
  (debounced), on close/unmount, and when the app backgrounds.
- Page indicator displays `page + 1 / pageCount` and announces changes via its
  accessibility label.

**Verification:** typecheck/lint/tests; on device: tap toggle, idle fade,
resume after close and after an app restart, page count accuracy.

**Rollback:** revert the component; the positions file stays harmless.

### Step 4 — Jump sheet

**Goal:** a quick way to move inside a long book.

**Work:**

- `components/library/book-jump-sheet.tsx` (new) using the shared `Sheet`:
  numeric page input, −10/+10, current range hint, "Go", and "Start from
  beginning" (clears the saved position and moves to page 1). Invalid or
  out-of-range input is clamped and explained inline.
- Wire the page pill to open it; `goToPage` through the `PdfView` ref; keep
  chrome visible while open.

**Verification:** device check of clamping, keyboard handling, backdrop/X/back
dismissal, and the start-over action.

**Rollback:** hide the pill's press handler; sheet is inert.

### Step 5 — Contents sheet

**Goal:** use PDF bookmarks when they exist.

**Work:**

- `components/library/book-contents-sheet.tsx` (new) using `Sheet`: flat list
  of outline entries with indentation from `level`, title, and page number;
  tap jumps and closes.
- Show the contents action only when `outline.length > 0`.
- The sheet handles long outlines with scrolling and a readable empty state
  that cannot normally be reached.

**Verification:** device check with a bookmarked PDF (jump to each section) and
a PDF without bookmarks (action hidden).

**Gate G2:** design sign-off on the complete reader (chrome, fade, resume,
jump, contents) before release steps.

**Rollback:** hide the contents action; outline data is ignored.

### Step 6 — Checks, docs, and preview OTA

**Work:**

- Full local checks: `npm run typecheck`, `npm test -- --runInBand`,
  `npm run lint`, `npx expo export --platform android`.
- `verification.md` with the actual results and manual QA rows; update the
  Phase 12 `INDEX.md` and `specs/roadmap.md` (new L-12.3 row).
- Publish `eas update --branch preview` for both platforms and record group
  IDs and commit hashes.

**Verification:** the checks above plus the OTA arriving on a preview build.

## Gates

- **G0** — frame + plan approval (before Step 1).
- **G1** — paged reader smoke check (after Step 2).
- **G2** — full reader design sign-off (after Step 5).
- **G3** — explicit go-ahead before publishing the OTA (Step 6).

## File allowlist

- `app/(tabs)/library.tsx` — render `BookReader`; remove inline PDF modal code.
- `components/library/book-reader.tsx` (new) — reader, chrome, resume wiring.
- `components/library/book-jump-sheet.tsx` (new) — jump UI.
- `components/library/book-contents-sheet.tsx` (new) — outline UI.
- `lib/book-reading-position.ts` (new) — local position store.
- `lib/book-reading-position.test.ts` (new) — unit tests.
- `specs/features/library-ui-ux-bible-versioning/book-reader/frame.md` (new).
- `specs/features/library-ui-ux-bible-versioning/book-reader/plan.md` (new).
- `specs/features/library-ui-ux-bible-versioning/book-reader/verification.md`
  (new, Step 6).
- `specs/features/library-ui-ux-bible-versioning/INDEX.md` — L-12.3 row.
- `specs/roadmap.md` — Phase 12 status.

No migration, RLS, auth, LiveKit, upload, or Bible-reader file is touched.

## Risks and rollback

- **Gesture conflicts:** `onPageTap` may fire around double-tap zoom. If taps
  are unreliable on device, add a small persistent grabber instead; the chrome
  design does not change.
- **Saved page out of range:** clamped on load; page 1 wins if the document
  changed. Clear the entry when a book is deleted (best-effort; stale entries
  are pruned by the 50-book limit).
- **Resume write timing:** debounced writes are flushed on close and on app
  background; a hard kill can lose at most the last ~1 s of movement.
- **File corruption:** `parseReadingPositions` returns an empty map and the
  next write replaces the file.
- **Rollback:** revert the implementation commit; the reader's local JSON file
  is inert and can be deleted without affecting content or credentials.
