# Phase 12 Index — Library UI/UX Improvements And Bible Versioning

- **Phase status:** In progress — L-12.1 implemented (preview QA pending);
  L-12.2 implemented and published to preview (2026-11-28; PDF caching
  follow-up 2026-11-30; manual QA pending); L-12.3 reader implemented and
  published to preview (2026-11-30; device design sign-off pending).
- **Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
- **Depends on:** Phase 11 — Library Revamp (in progress; preview-build QA pending).

## Mini features

| Mini feature | Scope | Status |
|---|---|---|
| L-12.1 | Bible versioning — BBE bundled; NKJV/AMP/MSG via deployed API.Bible proxy; caching + attribution in place — [`bible-versioning/`](./bible-versioning/) | Steps 1–3 implemented; preview QA pending |
| L-12.2 | Library experience redesign — section rail + morphing header, Books upload/states (including the missing `books` bucket), Bible home + compact reader, pressed-feedback primitives — [`library-experience/`](./library-experience/) | Implemented + preview OTA published (2026-11-28); PDF caching follow-up (2026-11-30); manual QA pending |
| L-12.3 | Book reader presentation — edge-to-edge horizontal paging, fading chrome, page jump, PDF contents, device-local resume — [`book-reader/`](./book-reader/) | Implemented + preview OTA published (2026-11-30); device sign-off and manual QA pending |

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

## Promotion rules

- L-12.1 is a mini feature recorded here. L-12.2 has a full triad under
  `library-experience/` because it touches the shell, three sections, a shared
  reader, and a storage migration.
