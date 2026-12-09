# Verification — Recording Parts: Label And Order

- **Status:** Implementation verified 2026-12-09; manual device QA pending.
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

## Manual QA — pending device (Android)

- [ ] Member: rotated sermon shows adjacent cards `Part 1 of 2` then `Part 2 of
     2`, part 1 first.
- [ ] Member: part 1 finishes and part 2 continues without leaving the player.
- [ ] Member: Next after part 1 opens part 2.
- [ ] Member: lock screen and mini player show the part on part 2.
- [ ] Member: single-file sermon unchanged, no pill.
- [ ] Guest: labels visible; tap still opens the join prompt; no playback/token.
- [ ] Admin: unpublished part labelled; publishing it reveals it to members.
- [ ] Width check: long sermon title + pill at narrow width; no layout shift.

## Known gaps

- A session split across a pagination page boundary shows no part label until
  "Load more"; accepted.
- A member who can see only part 1 of a half-published session sees a single part
  and therefore no pill.
- Pill/next-to-playlist placement settled during implementation; the frame's
  visual concern remains a device check.

## Rollback

Client-only revert: undo the five implementation files. No data, storage,
schema, or function change was made, so no migration rollback is required.

## Superseding changes

None. Next: mark L-8 complete in this phase index when device QA passes.
