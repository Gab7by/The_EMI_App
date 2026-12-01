# Phase 12 Index — Library UI/UX Improvements And Bible Versioning

- **Phase status:** In progress — L-12.1 implemented (preview QA pending);
  L-12.2 implemented and published to preview (2026-11-28; PDF caching
  follow-up 2026-11-30; manual QA pending); L-12.3 reader implemented and
  published to preview (2026-11-30; device design sign-off pending); L-12.4
  admin book delete implemented and published (2026-11-30; storage DELETE
  policy applied 2026-11-30 and the lone orphaned PDF removed; device QA
  pending). L-12.5 background playback implemented (`ec60201`, 2026-11-30) and
  published to preview on Android (2026-12-01, current group
  `1ac5e4b6-a4b0-4d68-8554-2812259c60f4`, runtime `0419f5fe…`; the first
  update that day, `9e2bcda3…`, was superseded after it shipped a stale
  LiveKit endpoint and broke live connections); device gates G1–G3 pending. The
  same update line removed the "Feature In Progress" prompt that used to appear
  before the recordings list, fixed the book-upload button, and removed the book
  row chevron (`4eb4d0a`, `82998b2`, 2026-12-01).
- **Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
- **Depends on:** Phase 11 — Library Revamp (in progress; preview-build QA pending).

## Mini features

| Mini feature | Scope | Status |
|---|---|---|
| L-12.1 | Bible versioning — BBE bundled; NKJV/AMP/MSG via deployed API.Bible proxy; caching + attribution in place — [`bible-versioning/`](./bible-versioning/) | Steps 1–3 implemented; preview QA pending |
| L-12.2 | Library experience redesign — section rail + morphing header, Books upload/states (including the missing `books` bucket), Bible home + compact reader, pressed-feedback primitives — [`library-experience/`](./library-experience/) | Implemented + preview OTA published (2026-11-28); PDF caching follow-up (2026-11-30); manual QA pending |
| L-12.3 | Book reader presentation — edge-to-edge horizontal paging, fading chrome, page jump, PDF contents, device-local resume — [`book-reader/`](./book-reader/) | Implemented + preview OTA published (2026-11-30); device sign-off and manual QA pending |
| L-12.4 | Admin book delete — confirm dialog, row removal, reading-position cleanup, and admin storage DELETE policy (`20261130120000`, applied 2026-11-30) — mini feature recorded here | Implemented + preview OTA published (2026-11-30); policy applied and orphan cleaned up; device QA pending |
| L-12.5 | Library background playback — root player provider, lock-screen/MediaSession controls, live-priority hand-off with explicit resume — [`background-playback/`](./background-playback/) | Implemented (`ec60201`, 2026-11-30); published to preview on Android 2026-12-01 (group `1ac5e4b6…`, after `9e2bcda3…` was superseded for a stale LiveKit endpoint); device gates G1–G3 pending |

## Notes

- Phase 12 begins only after Phase 11 closes (single preview build + manual QA +
  sign-off).
- UI/UX improvements flow through the Library, podcast, and shared components
  without regressing guest/member/admin behaviour.
- Bible versions are content additions shared by the Library and live podcast
  reader paths.
- The original L-12.2 "app-wide UI/UX sweep" is moved to a later phase; this
  phase now closes the Library experience first.
- Library background playback is now L-12.5 with its own triad under
  [`background-playback/`](./background-playback/); it is separate from L-12.2.
  It was approved and implemented on 2026-11-30; the live hand-off only reads
  live state, and no live-podcast file changed. Device QA and publication are
  still open — see
  [`background-playback/verification.md`](./background-playback/verification.md).
- L-12.5 also removed the outdated "Feature In Progress / Continue to Test"
  prompt that covered the recordings list for members and guests (commit
  `4eb4d0a`, 2026-12-01). The list now renders immediately; nothing about
  access changed (guests still get the join prompt, members still see published
  recordings only). The same update fixed the book-upload button (enabled as
  soon as a PDF is chosen) and removed the book row chevron that crowded long
  filenames (`82998b2`).
- The share-preview metadata fix is external (`v0-the-menorah.vercel.app`) and
  has no repo work in this phase.
- L-12.4 (2026-11-30): `deleteBook` removes the row, the cached signed link,
  and then the stored PDF; the list updates immediately and deletes the saved
  reading position. Storage cleanup is enabled by migration
  `20261130120000_add_books_storage_delete_policy.sql` (admin-only
  `storage.objects` DELETE for `bucket_id = 'books'`), applied 2026-11-30. The
  one orphaned PDF from the earlier upload was removed through the Storage API
  the same day; the bucket now holds only the Dashboard's 0-byte
  `.emptyFolderPlaceholder`.

## Promotion rules

- L-12.1 is a mini feature recorded here. L-12.2 has a full triad under
  `library-experience/` because it touches the shell, three sections, a shared
  reader, and a storage migration. L-12.5 has a full triad under
  `background-playback/` because it changes the player's lifetime and the
  live-audio hand-off.
