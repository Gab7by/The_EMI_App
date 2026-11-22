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

Rejected alternative: hand-rolling PDFium + PDFKit wrappers. It saves a dep
but introduces a large custom API surface, fails silently on Android + New
Arch, and duplicates a maintained library.

## Steps (ordered, gated)

0. **Review & gate — [ ]** Review frame + plan and confirm scope with user
   (slack: approve before install).

1. **Dashboard — [ ]** Create the `books` bucket in Supabase Dashboard.

2. **Migration — [ ]** Write `supabase/migrations/YYYYMMDDHHMMSS_add_books_table_and_policies.sql`:
   - `create enum books_category as ('religious_book');`
   - `create table books (id uuid pk default uuid_generate_v4(), name text not null, category books_category not null default 'religious_book', storage_path text not null unique, size_bytes bigint, created_at timestamptz default now())` — add FK to `profiles(id)` when available? (No — we don’t know profile ids yet at upload; RLS uses auth.uid().) Keep `uploader_id uuid` populated by the client on insert for audit.
   - RLS: `select` to authenticated where `uploader_id = auth.uid() or exists admin` (or simply `authenticated` — members see the books too).
   - Storage policy: upload/update to bucket_id = 'books' requiring admin.
   - Rollback note: drop enum/table; delete bucket via Dashboard; delete files.

3. **Install + configure PDF viewer — [ ]** `npx expo install react-native-pdf-jsi`;
   verify New Arch; Android PDFium comes from Gradle on first build.

4. **Upload flow UI — [ ]** Admin button in Library header (`Upload book`);
   use `expo-document-picker` to choose a PDF; default name = filename; upload
   with `storage.upload('books', `${id}.pdf`, file)` (id from `crypto.randomUUID()`);
   insert into `books` (`storage_path`, `size_bytes`, `name`, `category: 'religious_book'`).

5. **Books list in Library — [ ]** New section "Books" under Sermons; reads
   `books` via TanStack Query (`getBooks`); card shows name, size, date; tap opens modal.

6. **PDF modal (L-1 consumer) — [ ]** Modal wrapping `PdfView` with page
   navigation (`page`, `onPageChange`), styled to the app. Pass
   `storage.getResignedUrl` (`storage.from('books').getDownloadUrl`) — Expo
   Storage API is available; download the file to `expo-file-system` and pass
   `file://` path to the reader.

7. **Verify — [ ]** `npm test`, `npx tsc --noEmit`, `npm run lint`; RLS readback
   via `pg_policies`; attempt admin upload + admin open on a dev device;
   confirm non-admin insert fails with 403.

8. **Record — [ ]** Write `verification.md`, update `specs/features/library-revamp/INDEX.md` (L-2 → Implemented), update `specs/roadmap.md`.

## File Allowlist

- `supabase/migrations/<timestamp>_books.sql`
- `types/book-types.ts` (new: `Book`, `BookCategory`)
- `lib/books.ts` (new: `getBooks`, `uploadBook`)
- `app/(tabs)/library.tsx` (upload button, books list, PDF modal)
- `specs/features/library-revamp/pdf-books/verification.md`
- `specs/features/library-revamp/INDEX.md`
- `specs/roadmap.md`

## Risks & Rollback

- If PDFium download fails offline, the feature still works on iOS; rollback =
  revert deploy (this is OTA/app-level).
- Rollback on Android: disable feature flag, or use `npx expo install react-native-pdf-jsi@<old>`.
- Migration rollback note: drop `books` table + `books_category` enum; delete bucket + files.
