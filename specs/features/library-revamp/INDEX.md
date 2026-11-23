# Phase 11 Index — Library Revamp

- **Phase status:** Planned (next)
- **Phase:** Phase 11 — Library Revamp (`specs/roadmap.md`)
- **Index updated:** 2026-11-22

## Mini features

| Mini feature | Scope | Status |
|---|---|---|
| L-1 | Reuse the Bible already present in the podcast experience inside the library — reuse of `components/podcast/bibleReader.tsx` via a header entry point; entry-point/polish work is L-3/L-4 — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-2 | Upload PDF books (admin) — `books` table + `books` bucket policies + upload flow + Library books list/open PDF (`react-native-pdf-jsi`) — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-3 | Library UI changes — three-way switcher Sermons \| Bible \| Books (default Sermons); Bible chip → shared BibleReader; upload wired — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-4 | Library functionality fixes, including iOS slider and forward/seek behavior | Planned |
| L-5 | Additional features | Planned (later; out of scope for now) |

## Notes

- The Library screen (`app/(tabs)/library.tsx`) now mounts the shared
  `BibleReader` when opened from the header icon ("Read Bible"); the reader is
  the same component the podcast screens use.
- L-1 is done (Bible reader in Library header — commit `c1cfaa5`). L-2 is done
  (PDF books, commit `ace8ed5`). L-3, L-4, L-5 are open.
- Entry-point placement/polish details belong to L-3 (library UI) and the
 iOS slider/forward fixes to L-4, as agreed.

## Promotion rules

- Mini features here are small; implement directly and record completion in this
  index. Promote to a triad only if the library revamp grows into a large
  multi-part effort.
