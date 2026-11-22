# Plan — PDF Books

**Roadmap phase:** Phase 11 — Library Revamp

## Approach

Store the PDF in a new `books` bucket via Supabase Storage with an RLS
policy restricted to admins, record the row in a new `books` table, and render
with `react-native-pdf-jsi` (native; iOS PDFKit, Android PDFium) from
`react-native-pdf-jsi` via `PdfView`. No new edge function in v1: the client
uploads directly via `@supabase/storage-js` and the RLS policies do the
enforcement. If name sanitization for storage paths needs hardening later,
add `upload-book` then.

Library view model per user answers (2026-11-22):
- Switcher near the Sermons title toggles Sermons (recordings) ↔ Books.
- Default when Library opens: Sermons (current behavior first).
- Guests see books (metadata) but cannot read — tap routes to the Join flow.
- Uploads are admin-only; `category` stores `null` for now (nullable column,
  enum deferred).

Rejected alternative: hand-rolling PDFium + PDFKit wrappers. It saves a dep
but introduces a large custom API surface, fails silently on Android + New
Arch, and duplicates a maintained library.

## Steps (ordered, gated)

0. **Review & gate — [ ]** Review frame + plan and confirm scope with user
   (slack: approve before install).

1. **Dashboard — [ ]** Create the `books` bucket in Supabase Dashboard.

2. **Migration — [ ]** Write `supabase/migrations/YYYYMMDDHHMMSS_add_books_table_and_policies.sql`:
   - `create table books (id uuid pk default uuid_generate_v4(), name text not null, category text, storage_path text not null unique, size_bytes bigint, created_at timestamptz default now())` — `category` is nullable; no enum yet.
   - RLS: `select` to `public` (guests see metadata like recordings);
     `insert` restricted to admins.
   - Storage policy: `insert`/`update` to bucket_id = 'books' requiring admin;
     reads allowed for members+admins (the PDF modal only opens for them).
   - Rollback note: drop the `books` table; delete bucket + files via Dashboard.

4. **Upload flow UI — [ ]** Admin-only button; `expo-document-picker`; default
   name = filename; upload via `storage.upload('books', 'books/<uuid>.pdf', file)`;
   insert row with `category: null`.**Books view UI (switcher) — [ ]** Add a small control near the "Sermons" title that
   toggles Sermons ↔ Books. Default view: Sermons. Books view lists books
   (name, size, date). Tap a book → PDF modal for members/admins; guests get
   the shared Join prompt.

5. **PDF modal — [ ]** Modal wrapping `PdfView` with page navigation
   (`page`, `onPageChange`), styled to the app. Fetch via
   `storage.from('books').getDownloadUrl()`; download the file to
   `expo-file-system` and pass `file://` path to the reader.

7. **Verify — [ ]** `npm test`, `npx tsc --noEmit`, `npm run lint`; RLS readback
   via `pg_policies`; attempt admin upload + admin open on a dev device;
   confirm non-admin insert fails with 403.

8. **Record — [ ]** Write `verification.md`, update `specs/features/library-revamp/INDEX.md` (L-2 → Implemented), update `specs/roadmap.md`.

## File Allowlist

- `supabase/migrations/<timestamp>_books.sql`
- `types/book-types.ts` (new: `Book`, `BookCategory = string | null`)
- `lib/books.ts` (new: `getBooks`, `uploadBook`)
- `app/(tabs)/library.tsx` (upload button, Books↔Sermons switcher near Sermons title, books list, PDF modal)
- `specs/features/library-revamp/pdf-books/verification.md`
- `specs/features/library-revamp/INDEX.md`
- `specs/roadmap.md`

## Risks & Rollback

- If PDFium download fails offline, the feature still works on iOS; rollback =
  revert deploy (this is OTA/app-level).
- Rollback on Android: disable feature flag, or use `npx expo install react-native-pdf-jsi@<old>`.
- Migration rollback note: drop `books` table; delete bucket + files.
