# Phase 11 Index — Library Revamp

- **Phase status:** In progress — L-1, L-2, L-3 done; L-4 framed (step-gated); L-5 later
- **Phase:** Phase 11 — Library Revamp (`specs/roadmap.md`)
- **Index updated:** 2026-11-24

## Mini features

| Mini feature | Scope | Status |
|---|---|---|
| L-1 | Reuse the Bible already present in the podcast experience inside the library — reuse of `components/podcast/bibleReader.tsx` via a header entry point; entry-point/polish work is L-3/L-4 — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-2 | Upload PDF books (admin) — `books` table + `books` bucket policies + upload flow + Library books list/open PDF (`react-native-pdf-jsi`) — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-3 | Library UI changes — three-way switcher Sermons \| Bible \| Books (default Sermons); Bible chip → shared BibleReader; upload wired — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-4 | Library playback reliability — client-only player hardening: trusted duration + `—:—` unknown state, seek clamping, tap-to-seek, metadata follows playback, cache/download integrity. Frame + plan written 2026-11-24; iOS Ogg timeline fix (AAC/`.m4a`) and the 96 missing durations are a separate backend mini-feature (B1/B2) — **Framed (2026-11-24); step-gated, awaiting approval** | Framed (2026-11-24) |
| L-5 | Additional features | Planned (later; out of scope for now) |

## Notes

- The Library screen (`app/(tabs)/library.tsx`) now mounts the shared
  `BibleReader` when opened from the header icon ("Read Bible"); the reader is
  the same component the podcast screens use.
- L-1 is done (Bible reader in Library header — commit `c1cfaa5`). L-2 is done
  (PDF books, commit `ace8ed5`). L-3 is done (three-way switcher — commit
  `27c71ea`). L-4 is framed (triad in `playback-reliability/`); L-5 is later.
- L-4 is client-only and step-gated: one approved step at a time, each step
  keeps the app shippable. It does not change egress, storage, schema, RLS, or
  edge functions.
- L-4 cannot fix AVFoundation's Ogg/Opus timeline on iOS. The root fix (AAC /
  `.m4a`) and the duration backfill belong to a separate backend mini-feature
  (B1 duration completeness, B2 format migration), which has its own triad.
- L-4 duration trust is platform-aware and applies to the loaded player, not
  the list: Android's player reports a correct Ogg duration, iOS shows `—:—`
  instead of AVFoundation's estimate, and the list stays database-only.
- Entry-point placement/polish details belong to L-3 (library UI).

## Promotion rules

- Mini features here are small; implement directly and record completion in this
  index. Promote to a triad only if the library revamp grows into a large
  multi-part effort.
