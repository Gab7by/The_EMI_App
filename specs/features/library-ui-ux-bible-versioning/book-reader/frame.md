# Frame — Book Reader Presentation (L-12.3)

**Status:** Proposed — awaiting approval (2026-11-30).
**Roadmap phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning.
**Parent feature:** [`library-experience/`](../library-experience/) (L-12.2).
**Index:** [`../INDEX.md`](../INDEX.md)

## Problem

Books open in a bare full-screen modal that reads like a file preview, not part
of the Library:

- A fixed 15px title bar eats vertical space and gives the book no context
  (no page count, no category, no progress).
- The PDF is displayed edge-to-edge against the green app background with no
  visual frame, so white pages look pasted in.
- Reading is continuous vertical scroll only: no page turns, no page number,
  no way to jump, and no sense of place in a long book.
- Every open starts at page 1, even for a 200-page study book.
- Loading is a bare spinner even though the viewer reports download progress.
- Bookmarks embedded in a PDF (its outline) are ignored.

The viewer (`react-native-pdf-jsi` 6.2.1) already exposes everything needed:
`horizontal` + `enablePaging`, `fitPolicy`, `initialPage`, `goToPage()`,
`onPageChange`, `onLoadProgress`, and a flattened `outline` on load.

## Outcome

Opening a book feels like entering a reader:

- The page owns the screen; a floating, fading chrome holds the title, close,
  page position, and contents.
- Pages turn horizontally with one page per swipe, fitted to the screen.
- The reader resumes where the member stopped, with a short "Resumed on page N"
  hint.
- Tapping the page toggles chrome; chrome hides itself after a short idle.
- A page pill shows `current / total`; tapping it opens a compact jump sheet.
- A contents button appears only when the PDF has an outline and opens a sheet
  that jumps to a section.
- First download shows real progress; cached opens appear immediately.
- The existing retry/corruption recovery still works.

## Scope

- Extract the PDF modal into `components/library/book-reader.tsx` with its own
  load, error, progress, and chrome state.
- Horizontal, one-page-per-swipe reading with `fitPolicy: 'page'`.
- Fading top chrome (close + title pill) and bottom chrome (page pill +
  contents action), tap-to-toggle, auto-hide.
- Resume position per book, stored locally with `expo-file-system`.
- Jump sheet: page input, ±10, start from beginning.
- Contents sheet from the PDF outline, including indentation by level.
- Loading progress and the existing error/retry card, restyled to match.
- Accessibility labels and live page announcement.

## Out of scope

- Text search, text selection, annotations, highlights, or page thumbnails.
- Dark/inverted page colors or reflowing PDF text.
- Two-page landscape spreads.
- Saving/sharing a copy of the PDF.
- Any schema, RLS, storage-policy, auth, upload, or Bible-reader change.
- Cross-device or account-synced reading positions.
- A new native dependency or a new preview build.

## Constraints

- JS-only; must ship over the existing preview runtime. No AsyncStorage (not
  installed, would need a rebuild).
- Use existing pieces: `PdfView`, `PdfCache`, `Sheet`, `PressableScale`,
  `lib/books.ts`, `expo-file-system` 19.
- Guest behavior is untouched: guests still cannot open a book and get the Join
  prompt before `BookReader` can mount.
- No new storage objects, migrations, or edge functions.
- Reading positions are device-local and contain no personal data beyond a book
  id and page number.

## Evidence

- `app/(tabs)/library.tsx:629-654` — the modal, fixed title bar, bare
  `PdfView`, spinner, error card.
- `app/(tabs)/library.tsx:232-249` — retry clears the signed URL and native
  cache entry (keep this behavior).
- `node_modules/react-native-pdf-jsi/src/PdfView.tsx:26-81` — viewer props and
  `PdfViewRef.goToPage`.
- `node_modules/react-native-pdf-jsi/src/viewerEvents.ts:5-12` — `onLoad`
  provides `pageCount` and `outline`.
- `components/ui/sheet.tsx` — bottom sheet used by the Upload flow.
- `node_modules/expo-file-system/build/ExpoFileSystem.types.d.ts:177,207,224`
  — `File.text()`, `File.write()`, `File.exists` for a local JSON store.
- Package check (2026-11-30): `expo-file-system`, `expo-sharing`,
  `react-native-pdf-jsi` installed; `@react-native-async-storage/async-storage`
  is not.

## Success criteria

1. A member opens a book and sees one full page per horizontal swipe with no
   fixed header.
2. Chrome appears on open, fades after ~2.5 s, and toggles on a page tap;
   controls remain reachable and the page is never blocked while hidden.
3. Reopening the same book returns to the last page, including after an app
   restart, with a brief resume hint.
4. The page pill opens a working jump sheet; contents appears only for PDFs
   with an outline and jumps correctly.
5. A first open shows download progress; a cached open renders immediately.
6. The failed-URL and failed-render paths still show retry, and retry
   recovers.
7. Guest tap still routes to Join; upload and Bible behavior are unchanged.
8. Tests cover position parsing/clamping/pruning; typecheck, tests, and lint
   pass; the change ships as an OTA.

## Risks and open questions

- **Fit policy with paging.** `fitPolicy: 'page'` is the only sane pairing with
  horizontal paging (letterboxed page, no clipped edges). We drop the fit
  toggle rather than offer a mode that can hide page content. Confirm this is
  acceptable.
- **PDF outline is optional.** Some PDFs have none; the contents action hides
  itself instead of showing an empty sheet.
- **Page numbers vs printed numbers.** We show the PDF page index, which can
  differ from a printed page number (cover pages). Accepted for v1.
- **Resume file growth.** A single JSON file is pruned to the 50 most recent
  books; a corrupt file falls back to empty.
- **Tap gesture vs zoom.** Toggle uses `onPageTap`; double-tap zoom stays
  enabled. If taps prove unreliable on device, fall back to a small always-
  visible grabber.
- **Status bar contrast.** Pages letterbox over a near-black reader backdrop,
  so light status icons stay legible; chrome adds no top scrim.
