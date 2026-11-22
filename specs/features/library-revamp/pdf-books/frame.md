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

- Admin can open an upload flow and pick a PDF file.
- Admin supplies the book name (input, default = file name).
- Category is fixed to the v1 enum value `religious_book`.
- The PDF is stored in Supabase Storage bucket `books` (authenticated-read,
  admin-only policy; no anonymous access) and the `books` row records
  `storage_path`, `size_bytes`.
- Library lists uploaded books (name, size, date) and opens the PDF in an
  embedded PDF reader built with `react-native-pdf-jsi` when tapped.
- Admins can’t see/upload books; guests can’t; members don’t upload.

## Scope

**Backend (Supabase):**
- New bucket `books` (Dashboard) — authenticated read, admin-only write.
- Migration: `books` table with `name text not null`, `category books_category`,
  `storage_path text unique`, `size_bytes bigint`, `created_at`.
- New enum type `books_category` with one value `religious_book`.
- RLS: `select` to authenticated for reads; `insert` restricted to admins.
- Storage policy: `insert`/`update`/`delete` to authenticated only if admin.

**Upload UI (admin, Library):**
- "Upload book" button in the Library header area (admin only).
- `expo-document-picker` to select the PDF from device/sheets.
- Name input (default = document name, editable).
- Upload via `@supabase/storage-js` (expo dep; already used indirectly), storing
  under `books/<uuid>.pdf` or `<category>/<uuid>.pdf`.

**Library UI:**
- Books section in the Library (new subsection below Sermons, e.g. "Books").
- Book card: name, size, uploaded date, tap to open.
- PDF modal using `react-native-pdf-jsi`’s `PdfView` (page navigation + zoom +
  toolbar-ish controls; styling consistent with the app).

## Out Of Scope

- EPUB, MOBI, or other formats (future L-2 follow-up).
- Books Sales, price, pricing, or guest uploads.
- Book thumbnails (PDF text extraction for thumbnails is deferred).
- AI text extraction / semantic summary of books.
- Searching inside books.
- Additional categories beyond `religious_book` (planned follow-up —
  `books_category` enum will get `study_guide`, `story`, … as we learn from
  users; no migration until we have values).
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
- RLS: a signed-in non-admin receives `403` (or empty) on `books` insert;
  anonymous receives `403` on all writes; all selects work for any signed-in
  user (guests can’t — guests can’t see Library at all; members see the books).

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
