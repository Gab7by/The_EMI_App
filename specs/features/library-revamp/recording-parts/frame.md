# Frame — Recording Parts: Label And Order

- **Status:** Proposed 2026-12-09 — awaiting approval.
- **Roadmap phase:** Phase 11 — Library Revamp (mini feature L-8).
- **Supersedes:** nothing. Depends on the rotation numbering fix of
  2026-12-09 (`livekit-egress-ended` v6, `livekit-start-recording` v20).

## Problem

LiveKit caps one recording file at three hours, so a longer session is written
as two files, each its own `podcast_recordings` row. The library treats each row
as an unrelated sermon:

- Cards carry no part label, so a rotated session looks like the same sermon
  listed twice.
- The list is ordered `started_at` descending, so part 2 sits **above** part 1.
- Next and auto-advance move to `currentIndex + 1` in that list, so finishing
  part 2 plays part 1 — the sermon runs backwards — and finishing part 1 jumps
  into a different session instead of continuing.
- The mini player and lock screen silently switch to a "different" recording at
  the boundary.

Observed on 2026-12-09:

| Session | Rows | What a member sees |
|---|---|---|
| GREAT FAITH FOR GREAT THINGS 2 (Lunch Prayer Fire, 21 Oct) | 2 published, both `part_number = 1`, 11:59 and 15:02 | Two identical-looking cards, no label, two null durations |
| Podcast `0fa528e4…` (2 Dec) | part 1 published (10,800 s), part 2 unpublished (1,736 s) | A three-hour sermon that stops mid-thought |

16 sessions have more than one row. 15 of them still say `part_number = 1` on
every row, because the old code numbered from 1 on each start, so the stored
number cannot be trusted for historic rows.

## Outcome

- A session with more than one loaded part shows `Part 1 of 2` on each card,
  with the cards adjacent and in ascending order.
- Tapping part 1 and letting it finish continues into part 2 without leaving the
  player; Next and Previous move within the session first, then to the next
  session.
- The mini player and lock screen name the part (`… · Part 2 of 2`).
- Pagination, downloads, the database, RLS, and edge functions are untouched.

## Scope

- A pure client helper that arranges rows into sessions with display part
  numbers, ordered by start time (not by the stored, unreliable `part_number`).
- A part pill on the library card and a short continuation hint.
- The library passes the arranged array to the player, so existing
  auto-advance walks parts forward.
- Part suffix in now-playing metadata.
- Unit tests for the helper and labels.

## Out Of Scope

- Grouping parts into one card (the "entry" design) and any change to
  pagination or page size.
- A server-side part count, view, or RPC.
- Automatically publishing a rotated continuation.
- Merging part downloads into one file or one button.
- Renumbering stored `part_number` values (data change, needs separate
  approval).
- Continuous seeking across the part boundary; each file keeps its own
  timeline, duration, and download.
- Changing seek, audio, or live hand-off behaviour.

## Constraints

- Client-only. No migration, no policy change, no storage change, no edge
  function deploy, no new dependency.
- Guests keep browsing with the join overlay and receive no signed URL; the
  pill is metadata only.
- Each viewer counts what that viewer can see: members count only published
  parts, admins count all parts on the row set they already load.
- The array handed to the player must remain `Recording[]`; part information
  rides along as optional display fields and is never written to the database.
- Pagination behaviour is preserved: pages append, and `visibleCount` stays out
  of the query key.
- Android is the QA target unless told otherwise.

## Evidence

Code, checked 2026-12-09:

- `lib/recording.ts` → `getRecordings` uses `select *` and orders
  `started_at` descending; it maps neither `part_number` nor a part count.
- `types/podcast-types.ts` → `Recording` has no part fields.
- `app/(tabs)/library.tsx` → `filteredRecordings` is both what renders and what
  is passed to `setRecordings` on tap; `handleLoadMore` appends one page through
  `setQueryData` and does not refetch.
- `components/recording/recording-player-provider.tsx` → auto-advance calls
  `playNext`, which loads `recordings[currentIndex + 1]`.
- `components/recording/RecordingItem.tsx` → the card renders title, date,
  duration, and a playlist chip; there is no part affordance.

## Success Criteria

A person can confirm on a device:

1. A rotated sermon shows two adjacent cards labelled `Part 1 of 2` and
   `Part 2 of 2`, part 1 first.
2. Playing part 1 runs into part 2 without leaving the player.
3. Next after part 1 goes to part 2, not to another sermon.
4. The lock screen and mini player show the part on part 2.
5. A single-file sermon looks exactly as it does today.
6. A guest sees the labels, and tapping still opens the join prompt.
7. An admin sees an unpublished part labelled, and publishing it makes both
   parts visible to members.

## Risks And Open Questions

- **Accepted: page-boundary gap.** If a session's parts straddle a page, the
  loaded rows contain only one part, so no pill is shown until "Load more". No
  top-up query will be added.
- **Display numbering is derived from start order.** Stored `part_number` is
  ignored for display, deliberately, because 15 historic sessions number every
  row 1. The rotation fix keeps stored numbers correct for new rows; this frame
  does not depend on them.
- **Auto-advance order changes for every multi-row session.** Most are
  unpublished drafts, so member-visible impact is limited to rotated sessions.
- **Pill placement next to the playlist chip** is a visual detail to settle
  during implementation; it must not crowd the date/duration line.
- **Sessions with many restarts** (one draft has 10 rows) would label ten parts
  if they were published; that is honest, but it makes the "of N" count large.
