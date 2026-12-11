# Plan — Recording Parts: Label And Order

**Status:** Proposed 2026-12-09 — awaiting approval. Frame:
[`frame.md`](./frame.md).

## Approach

Keep one row per card and one flat `Recording[]` queue. A pure helper arranges
the already-loaded rows so that:

- sessions keep their current position (newest part first),
- each session's parts are adjacent and ascending by `started_at`,
- every row gets a display part number and the number of parts for its session,
- display numbering comes from start order, never from stored `part_number`.

Because the queue handed to the player is that same arranged array, the
existing `playNext`, auto-advance, and Previous walk part 1 → part 2 with no
player logic change. Part information rides on the `Recording` objects as
optional display-only fields; nothing new is written to the database.

Rejected alternatives:

- **Grouped entry (one card, parts played as one item).** Requires changing the
  list unit, the queue contract, downloads, and pagination. Too much for the
  benefit, and it would put the page-boundary problem on the critical path.
- **Server-side part count (view or RPC).** Fixes the boundary case properly but
  adds a database object and a second RLS surface for 254 rows. The boundary
  gap is accepted instead.
- **Persisting a `part_count` column.** Goes stale the moment a part is added,
  unpublished, or deleted.

## Steps

### 1. Pure helper and tests

New `lib/recording-parts.ts`:

```ts
export type RecordingPartRow = {
  recording: Recording
  partNumber: number   // 1-based, by start order within the session
  partCount: number    // rows of this session present in the input
}

export const arrangeRecordingParts = (rows: Recording[]): RecordingPartRow[]
export const recordingPartLabel = (partNumber: number, partCount: number): string | null
export const recordingDisplayTitle = (
  title: string,
  partNumber?: number,
  partCount?: number
): string
```

Rules:

- Group by `podcast_id`.
- Session position: by the latest `started_at` in the session, descending.
- Within a session: `started_at` ascending, tie-break by `id`.
- A missing or unparseable `started_at` sorts last within its session and its
  session sorts last.
- `partCount === 1` produces `null` from `recordingPartLabel`, so single-file
  sessions render exactly as today.
- `recordingDisplayTitle` appends ` · Part n of N` only when `partCount > 1`.

`lib/recording-parts.test.ts` covers: one row, two parts ascending, three parts,
all-rows-say-part-1 legacy data, two sessions interleaved, equal timestamps,
missing `started_at`, empty input, label `null` for a single part, and
"only the rows given are counted" (a member's published-only set yields
`partCount = 1` for a half-published session).

**Gate A:** tests pass, `npm run typecheck` clean, helper reviewed.

### 2. Recording type

`types/podcast-types.ts` — add two optional, non-persisted fields to
`Recording`:

```ts
display_part?: number
part_count?: number
```

Documented as display-only, populated from the arranged array, never written
back. No change to `lib/recording.ts`.

### 3. Card

`components/recording/RecordingItem.tsx`:

- Add optional props `partNumber?: number` and `partCount?: number`.
- When `partCount > 1`, render a pill in the same row as the playlist chip:
  `Part 1 of 2`.
- On every part except the last, add a quiet continuation hint on the metadata
  line: `Continues in Part 2`.
- Do not add a tap target, do not change the download badge, publish icon, or
  guest lock overlay.
- Presentation must not wrap or push the duration off-screen at the narrowest
  supported width; verify on device with a long title.

### 4. Library wiring

`app/(tabs)/library.tsx`:

- After the existing query, `useMemo` an arranged array from `recordings`, then
  apply the search filter to that arranged array (search matches title and
  playlist, which are identical across a session's parts).
- Render from the arranged array, passing `partNumber` and `partCount` into
  `RecordingItem`; keep `index` as the arranged index.
- On tap, pass a decorated queue: `arranged.filtered.map(({ recording, partNumber, partCount }) =>
  ({ ...recording, display_part: partNumber, part_count: partCount }))` to
  `setRecordings`, and load the tapped index.
- Keep `hasMore`, `visibleCount`, `handleLoadMore`, publish toggle, delete, and
  the guest join path unchanged.

### 5. Now-playing metadata

`components/recording/recording-player-provider.tsx` — `toLockScreenMetadata`
uses `recordingDisplayTitle(recording.podcast_title || 'Sermon recording',
recording.display_part, recording.part_count)` for `title`. No other change to
the provider: no queue, token, seek, teardown, or live hand-off logic is
touched.

**Gate B:** all five steps implemented, tests and typecheck green, before
manual QA and commit.

### 6. Verification and records

- `npm test -- --runInBand`, `npm run typecheck`, `npm run lint`.
- Manual QA rows (Android):
  - Member: rotated sermon shows `Part 1 of 2` then `Part 2 of 2`, adjacent.
  - Member: part 1 finishes and part 2 continues without leaving the player.
  - Member: Next after part 1 opens part 2.
  - Member: lock screen and mini player show `· Part 2 of 2`.
  - Member: a single-file sermon is unchanged, with no pill.
  - Guest: labels visible, tap opens the join prompt, no playback or token.
  - Admin: an unpublished part is labelled and publishing it reveals it to
    members.
- Write `verification.md`; add L-8 to
  `specs/features/library-revamp/INDEX.md` with the outcome; update the Phase 11
  status in `specs/roadmap.md`.

## Gates

- **A** after step 1 (helper + tests).
- **B** after step 5 (implementation complete, before QA and commit).
- Stop and report if the arranged order changes any single-file session's
  position, or if the provider needs changes beyond the metadata line.

## File Allowlist

- `lib/recording-parts.ts` (new)
- `lib/recording-parts.test.ts` (new)
- `types/podcast-types.ts`
- `components/recording/RecordingItem.tsx`
- `app/(tabs)/library.tsx`
- `components/recording/recording-player-provider.tsx`
- `specs/features/library-revamp/recording-parts/*`
- `specs/features/library-revamp/INDEX.md`
- `specs/roadmap.md`

Anything else — a migration, an edge function, `lib/recording.ts`, the download
helpers, or pagination constants — means stopping and re-framing.

## Verification

| Step | Check |
|---|---|
| 1 | Unit tests for ordering, numbering, labels, empty and legacy data |
| 2 | `tsc` accepts the optional fields; no other type changed |
| 3 | Device check at 360 dp width: pill visible, duration intact, long title truncates |
| 4 | Single-file sessions keep their position and appearance; multi-part sits adjacent ascending |
| 5 | Lock screen shows the suffix on part 2 only |
| 6 | `npm test`, `npm run typecheck`, `npm run lint`; manual QA rows above |

## Risks And Rollback

- **Rollback is a revert.** Client-only: no schema, data, storage, or function
  change, so reverting the commit restores today's behaviour exactly.
- **Queue order changes for multi-row sessions.** Intended. Most are unpublished
  drafts; the member-visible case is rotation.
- **Boundary gap.** A session split across pages shows no pill until "Load
  more"; accepted in the frame.
- **Delicate provider.** Only the metadata title changes. If a diff in
  `recording-player-provider.tsx` grows beyond `toLockScreenMetadata`, stop and
  report.
- **Display fields leaking into writes.** `toggleRecordingPublish` and
  `deleteRecording` use `recording.id` only; review the diff to confirm no
  spread of the decorated object reaches an insert or update.
