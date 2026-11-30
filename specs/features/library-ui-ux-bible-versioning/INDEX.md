# Phase 12 Index — Library UI/UX Improvements And Bible Versioning

- **Phase status:** In progress — L-12.1 implemented (preview QA pending);
  L-12.2 implemented and published to preview (2026-11-28; PDF caching
  follow-up 2026-11-30; manual QA pending); L-12.3 reader implemented and
  published to preview (2026-11-30; device design sign-off pending); L-12.4
  admin book delete implemented and published (2026-11-30; migration apply and
  device QA pending).
- **Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
- **Depends on:** Phase 11 — Library Revamp (in progress; preview-build QA pending).

## Mini features

| Mini feature | Scope | Status |
|---|---|---|
| L-12.1 | Bible versioning — BBE bundled; NKJV/AMP/MSG via deployed API.Bible proxy; caching + attribution in place — [`bible-versioning/`](./bible-versioning/) | Steps 1–3 implemented; preview QA pending |
| L-12.2 | Library experience redesign — section rail + morphing header, Books upload/states (including the missing `books` bucket), Bible home + compact reader, pressed-feedback primitives — [`library-experience/`](./library-experience/) | Implemented + preview OTA published (2026-11-28); PDF caching follow-up (2026-11-30); manual QA pending |
| L-12.3 | Book reader presentation — edge-to-edge horizontal paging, fading chrome, page jump, PDF contents, device-local resume — [`book-reader/`](./book-reader/) | Implemented + preview OTA published (2026-11-30); device sign-off and manual QA pending |
| L-12.4 | Admin book delete — confirm dialog, row removal, reading-position cleanup, and admin storage DELETE policy (`20261130120000`) — mini feature recorded here | Implemented + preview OTA published (2026-11-30); migration apply and device QA pending |

## Notes

- Phase 12 begins only after Phase 11 closes (single preview build + manual QA +
  sign-off).
- UI/UX improvements flow through the Library, podcast, and shared components
  without regressing guest/member/admin behaviour.
- Bible versions are content additions shared by the Library and live podcast
  reader paths.
- The original L-12.2 "app-wide UI/UX sweep" is moved to a later phase; this
  phase now closes the Library experience first.
- Library background playback is proposed as a separate later phase/triad; it is
  not part of L-12.2.
- The share-preview metadata fix is external (`v0-the-menorah.vercel.app`) and
  has no repo work in this phase.
- L-12.4 (2026-11-30): `deleteBook` removes the row, the cached signed link,
  and then the stored PDF; the list updates immediately and deletes the saved
  reading position. Storage cleanup needs migration
  `20261130120000_add_books_storage_delete_policy.sql` (admin-only
  `storage.objects` DELETE for `bucket_id = 'books'`). The row delete itself
  already works via the existing table policy, so the UI remains functional if
  the migration is applied later; the file is then left as a private orphan.

## Promotion rules

- L-12.1 is a mini feature recorded here. L-12.2 has a full triad under
  `library-experience/` because it touches the shell, three sections, a shared
  reader, and a storage migration.
