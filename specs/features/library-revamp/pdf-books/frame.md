# Frame — PDF Books

**Status:** In progress (triad written 2026-11-22; implementation not started)
**Roadmap phase:** Phase 11 — Library Revamp (`specs/roadmap.md`)
**Feature slug:** `pdf-books` under `specs/features/library-revamp/`

## Problem

Phase 11’s first item, L-2, is "Add books." Until now, the Library only lists
sermons and podcast recordings. The community is adding books to its world
(`The Menorah`), and admins are the people who should be able to make them
available. There is no way today for an admin to add a book — nothing stores
the file, nothing lists it, nothing renders it.

We chose PDF as the first format (see research above): `react-native-pdf-jsi`
(native, iOS PDFKit + Android PDFium, New Architecture) is the better-fit
reader for this app than a WebView+pdf.js stack.

## Outcome

- Admins can see and upload books.
- Members can see and read books — tapping a book opens the PDF reader.
- Guests can see books in the Library (metadata: name, size, date), but cannot
  read them — tapping a book routes to the shared Join flow, same as
  recordings.
- The Library offers a way to switch between Books and Sermons (see "Open
  decisions" for placement and default).
- Only admins upload; members and guests cannot upload.

## Scope

**Backend (Supabase):**
- New bucket `books` (Dashboard) — authenticated read, admin-only write.
- Migration: `books` table with `name text not null`, `category text`
  (nullable — uploads store `null` for now; a category value set later when
  we have real user-driven categories), `storage_path text unique`,
  `size_bytes bigint`, `created_at`.
- No enum yet; `books.category` is nullable today.
- RLS: `select` to `public` for books (guests see metadata like recordings);
  `insert` restricted to admins.
- Storage policy: `insert`/`update`/`delete` on the `books` bucket to
  authenticated-users-who-are-admins; reads allowed for members+admins (the
  PDF modal never runs for guests).

**Upload UI (admin, Library):**
- "Upload book" button in the Library header area (admin only).
- `expo-document-picker` to select the PDF from device/sheets.
- Name input (default = document name, editable).
- Upload via `@supabase/storage-js` (expo dep; already used indirectly), storing
  under `books/<uuid>.pdf` or `<category>/<uuid>.pdf`.

**Library UI:**
- Switcher near the "Sermons" title on the Library screen: tapping swaps
  between the Sermons view (recordings list) and the Books view.
- Default view when Library opens: **Sermons** (current behavior first).
- Books view: books list (name, size, uploaded date), tap to open.
- Guest behavior: guests see the books (metadata) in the Books view; tapping
  routes to the shared Join flow, same as recordings — guests cannot open or
  read.
- PDF modal using `react-native-pdf-jsi`’s `PdfView` (page navigation + zoom +
  styling consistent with the app) — shown to members and admins only.
- Upload UI: admin-only. "Upload book" button; `expo-document-picker`;
  name input (default = file name); upload via `@supabase/storage-js`
  (`expo-file-system` for picked files), `storage_path` = `books/<uuid>.pdf`;
  `category = null`.

## Out Of Scope

- EPUB, MOBI, or other formats (future L-2 follow-up).
- Books Sales, price, pricing, or guest uploads.
- Book thumbnails (PDF text extraction for thumbnails is deferred).
- AI text extraction / semantic summary of books.
- Searching inside books.
- Additional categories are out of scope for now (`category` is nullable; the
  later "multiple categories" decision lives in the roadmap backlog).
- Per-user library view (books are app-wide; admin-uploaded for now).

## Constraints

- New architecture is on (`app.json` → `newArchEnabled: true`);
  `react-native-pdf-jsi` is the chosen viewer because it’s the native
  option that fits this app (New Arch + Expo dev builds).
- No anonymous INSERT/UPDATE/DELETE anywhere; storage bucket `books` is not in
  the `recordings` model, so new RLS policies must follow the repo’s RLS rules.
- Service-role key never in the client; uploads go through RLS policies.
- New deps must use `npx expo install` (Android EAS builds may need it; iOS is
  unaffected but keep the lockfile consistent).
- Triage: categories go in a follow-up migration when we have user-driven
  values (see "Future Decisions" in the phase 11 roadmap note).

## Evidence

- Research: PDF options reviewed via websearch (2026-11-22); chose
  `react-native-pdf-jsi` (New Arch, PDFium/PDFKit) over WebView+pdf.js because
  of native zoom/pagination, no `unsafe-eval` hacks, better integration
  (passwords, searchable text, stable page events), and the app is already on
  New Arch with dev builds.
- Repo state: Phase 11 branch `phase-11-library-revamp` exists; `library.tsx`
  mounts the shared `BibleReader` (L-1); `Library` UI currently lists sermons
  only.

## Success Criteria

- On a development build, an admin can open Library → Upload book, pick a PDF,
  set the name, and tap Upload.
- A row appears in the Library books list (name, size, date).
- Tapping the book opens the PDF modal; page navigation works; PDF renders.
- RLS: a signed-in non-admin gets `403` on `books` insert; anonymous gets
  `403` on all writes; all selects work for any signed-in user, so **guests
  see books in the Library (metadata)**; members can open and read books;
  guests tapping a book get the Join prompt.
- Storage: admin uploads succeed; `getDownloadUrl('books/<uuid>.pdf')` works
  for members+admins; guests have no storage access (modal blocked before
  downloading).

## Risks & Open Questions

- **PDFium on Android:** first Android build downloads ~23 MB PDFium to the
  Gradle cache. If builds break offline, see the README’s
  `pdfiumDir`/`pdfiumUrl` options.
- **iOS:** uses PDFKit (native on iOS; PDFKit also powers Apple Books PDF
  display). Risk: very large PDFs may use memory; mitigate later if needed.
- **Library UI placement:** the Phase 11 L-3/L-4 revamp may restructure the
  Library; the books section should be designed in that slice (e.g., separate
  tabs). For now books list is a simple section.
- **How books are uploaded:** direct `storage.upload` with RLS (no edge
  function) — chosen to keep the backend small; a `upload-book` edge function
  is listed as an alternative if name-sanitization matters later.
- **Image for books:** no thumbnails planned; PDFs don’t have a cheap preview
  path; verify against product needs in L-3/L-4.
