# Verification — Recording Parts: Label And Order

- **Status:** Implemented 2026-12-09; Android device QA passed 2026-12-10 on the
  preview build. iOS not run.
- **Plan:** [`plan.md`](./plan.md) · **Frame:** [`frame.md`](./frame.md)

## What was implemented

- `lib/recording-parts.ts` — arrange helper, part label, continuation, display title.
- `types/podcast-types.ts` — optional display-only `display_part` / `part_count`.
- `components/recording/RecordingItem.tsx` — part pill + continuation hint.
- `app/(tabs)/library.tsx` — arrange before filter, decorate queue with display fields.
- `components/recording/recording-player-provider.tsx` — now-playing title suffix.

No migration, no RLS, no storage, no edge function, no change to `lib/recording.ts`
or the download helpers.

## What was verified

| Check | Result |
|---|---|
| `npm run typecheck` | Pass (2026-12-09, after all five steps) |
| `npm test -- --runInBand` | 14 suites, 144 tests, all pass (12 new for `recording-parts`) |
| `npm run lint` | 0 errors (32 pre-existing warnings) |
| Helper behaviour | Arranges parts ascending, numbers by start order, session order newest-first, labels, continuations, titles — all unit tested |

## Manual QA — Android, passed 2026-12-10

- [x] Member: rotated sermon shows adjacent cards `Part 1 of 2` then `Part 2 of
     2`, part 1 first.
- [x] Member: part 1 finishes and part 2 continues without leaving the player.
- [x] Member: Next after part 1 opens part 2.
- [x] Member: lock screen and mini player show the part on part 2.
- [x] Member: single-file sermon unchanged, no pill.
- [x] Guest: labels visible; tap still opens the join prompt; no playback/token.
- [x] Admin: unpublished part labelled; publishing it reveals it to members.
- [x] Width check: long sermon title + pill at narrow width; no layout shift.

## Known gaps

- A session split across a pagination page boundary shows no part label until
  "Load more"; accepted.
- A member who can see only part 1 of a half-published session sees a single part
  and therefore no pill.
- Pill/next-to-playlist placement settled during implementation; the device
  width check passed 2026-12-10.

## Rollback

Client-only revert: undo the five implementation files. No data, storage,
schema, or function change was made, so no migration rollback is required.

## Superseding changes

None. L-8 is recorded complete in this phase index (Android QA passed
2026-12-10); iOS has not been run.
