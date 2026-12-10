# Phase 11 Index — Library Revamp

- **Phase status:** In progress — L-1, L-2, L-3 done; L-4 implemented and
  Android-QA'd 2026-12-02 (A/C/D/E pass; the track-switch seek desync was fixed
  2026-12-02, so section B needs one re-run; iOS and Step 7 pending); L-6
  implemented and deployed (Android QA 4/6 rows; the live over-cap run is
  pending); L-7 implemented and Android-QA'd 3/4 (rotation test pending); L-8
  implemented 2026-12-09 and Android-QA'd 2026-12-10 (parts labelled and
  ordered, detail player included); L-9 implemented 2026-12-10 (server-side
  search via RPC, device QA pending); L-5 later.
- **Phase:** Phase 11 — Library Revamp (`specs/roadmap.md`)
- **Index updated:** 2026-12-10

## Mini features

| Mini feature | Scope | Status |
|---|---|---|
| L-1 | Reuse the Bible already present in the podcast experience inside the library — reuse of `components/podcast/bibleReader.tsx` via a header entry point; entry-point/polish work is L-3/L-4 — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-2 | Upload PDF books (admin) — `books` table + `books` bucket policies + upload flow + Library books list/open PDF (`react-native-pdf-jsi`) — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-3 | Library UI changes — three-way switcher Sermons \| Bible \| Books (default Sermons); Bible chip → shared BibleReader; upload wired — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-4 | Library playback reliability — client-only player hardening: trusted duration + `—:—` unknown state, seek clamping, tap/drag-to-seek, metadata follows playback, cache/download integrity, save-to-device. Steps 1–6b implemented; **Android QA 2026-12-02: A/C/D/E pass; track-switch seek desync fixed in code, section B re-run pending; iOS pending** — [`playback-reliability/`](./playback-reliability/) | Implemented (2026-11-26); Android QA partial, fix awaiting re-run |
| L-5 | Additional features | Planned (later; out of scope for now) |
| L-6 | Recording finalization — stop writes `duration_seconds`; reconcile heals ended-less rows; cap guard (3 h + slack) and file-size guard (≥ 4,000 B/s) so a healed value is never one the media cannot hold; cap finalize fix (ns→s) deployed, so the webhook finalizes and rotates at the 3 h egress cap; 79 rows stay honest `null`. Triad: [`recording-finalization/`](./recording-finalization/) | Implemented and deployed (2026-11-27); Android QA 2026-12-02 (4/6); live over-cap run pending |
| L-7 | Media format upgrade — Ogg/Opus → AAC in an MP4 container so iOS gets an exact timeline and the seek/duration hacks can go; steps 1–5 shipped and deployed (AAC egress, per-format heal guard, client trust matrix confirmed, and the egress filename fix: extensionless filepath + `file_path` from LiveKit's reported filename, with 3 legacy `.m4a` rows healed to `.m4a.mp4`). Android QA 2026-12-02: AAC accurate, legacy Ogg plays, roles preserved; the >3 h rotation row is pending | Implemented (2026-11-27, filename fix 2026-12-01); Android QA 3/4 |
| L-8 | Recording parts in the library — label each rotated part (`Part 1 of 2`), order a session's parts adjacent and ascending by start time, and let Next/auto-advance continue into the following part; the detail player names the part too; client-only, pagination and downloads untouched. Triad: [`recording-parts/`](./recording-parts/) | Implemented 2026-12-09 (commits `614b399`, `578015d`); Android QA passed 2026-12-10 |
| L-9 | Server-side library search — a read-only RPC (`search_podcast_recordings`) joins the session and searches title/playlist in Postgres, RLS-scoped (guest/member `publish = true`, admin all), paged by session so parts stay together; the screen debounces and pages the RPC results instead of filtering the loaded page. Triad: [`library-search/`](./library-search/) | Implemented 2026-12-10; access and session paging verified live, device QA pending |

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
- L-6 replaced the deferred duration backfill (B1). It heals durations through
  the stop path and the reconcile, with two guards: no value above the 3 h egress
  cap (+10 min slack), and no value the stored object cannot hold (≥ 4,000 B/s).
  Rows that cannot be proven keep a `null` duration — 79 today (63 over cap, 13
  file too small/missing, 2 no end time, 1 non-positive).
- L-4 cannot fix AVFoundation's Ogg/Opus timeline on iOS. The root fix is L-7
  (AAC / `.m4a`), which follows L-6.
- L-4 duration trust is platform-aware and applies to the loaded player, not
  the list: Android's player reports a correct Ogg duration, iOS shows `—:—`
  instead of AVFoundation's estimate, and the list stays database-only.
- Entry-point placement/polish details belong to L-3 (library UI).
- L-8 (2026-12-09) keeps one card per recording file and does not group parts:
  it labels them, puts a session's parts adjacent in ascending start order, and
  lets the existing Next/auto-advance walk into the next part. Display numbering
  is derived from `started_at`, because 15 historic sessions number every row 1.
  Pagination is untouched, and the accepted gap is that a session split across a
  page shows no part count until "Load more".
- L-8 was Android-QA'd on 2026-12-10; the full player screen now also shows the
  part (`Sermon · Part 2 of 2`) via the same helper.
- L-9 (2026-12-10) moves library search off the loaded page and into Postgres.
  The RPC is `security invoker`, so RLS — not a client flag — decides whether a
  guest/member sees published rows or an admin sees unpublished ones. It pages
  by session at the browse sizes (15 member / 20 admin), returning every part of
  a match so search results keep part labels and playback order, and its
  "Load more" appends the next session window. The screen debounces 350 ms.
  Browse pagination is unchanged.

## Promotion rules

- Mini features here are small; implement directly and record completion in this
  index. Promote to a triad only if the library revamp grows into a large
  multi-part effort.
