# Plan — Recording Finalization (L-6)

**Status:** Proposed (2026-11-25). Awaiting frame + plan approval.
**Roadmap phase:** Phase 11 — Library Revamp (L-6)
**Frame:** [`frame.md`](./frame.md)

## Approach

Close the finalization gap left by Phase 10 (MF-1–MF-4) that Phase 11's library
reliability work (L-4) had to live with: recordings finalized through the stop
path or through the reconcile's blind-finalize path did not reliably get a
duration, so the library showed `—:—` / unusable values instead of real totals.

**End-time resolution policy (the fix's core):**

1. Egress webhook finalization: `duration = endedAt − startedAt` (as today).
2. Stop finalization: `ended_at = stop time`; `duration = ended_at − started_at`.
3. Blind/healed finalization for ended-less rows: `duration = live_podcasts.end_time − started_at`
   (the live session end is the authoritative end when the row has none).
4. If no end time resolves anywhere: duration stays `null` (honest, no
   fabrication).

**Rejected alternative:** write a migration adding a duration column / backfill
job outside the reconcile. Not needed — the column exists; only finalization
logic is wrong.

**Rejected alternative:** fabricate durations from file size. Rejected — that is
how wrong numbers get made.

## Implementation Protocol (applies to the step)

1. Explain first; wait for explicit go; one step only; keep it shippable; checks
   after the step; commit per step; stop if reality contradicts the plan.
2. Backend changes are allowed here (this is the feature's purpose) but only in
   the allowlisted edge functions. No schema/RLS/migration/egress/storage change.

## Steps

### Step 1 — Finalization writes duration; reconcile heals ended-less rows; backfill

**Goal in plain terms:** every finalized recording ends up with a real duration
(or an honest null), and the healing works even when there is no `ended_at`.

**Problem it solves:** stop-path finalizations lacked duration; blind-finalized
rows lacked end time and duration; backfill only covered the former.

**Work**

- `supabase/functions/livekit-stop-recording/index.ts`:
  - When finalizing (terminal egress or session stop), also set
    `duration_seconds = max(0, floor((ended_at_ms − started_at_ms) / 1000))`
    when `started_at` is known; write with the same update.
- `supabase/functions/livekit-reconcile-recordings/index.ts`:
  - Step 2 (egress-mapped finalization): keep current behaviour; ensure duration
    written when end resolvable.
  - Step 4 (blind finalize): set `ended_at` from the linked live session's
    `end_time` when present, then `duration_seconds = end − started_at`; else
    finalize without duration (honest null).
  - Backfill: for completed rows missing duration, compute from
    `coalesce(ended_at, live.end_time) − started_at` when both resolvable.

**Risk:** low-medium. Pure derivation; worst case a row keeps a null duration
(degrades to `—:—`) or gets a slightly-off value from a bad end timestamp — the
latter is no worse than the status quo and is reviewable.

**No breaking changes:** no schema/RLS/migration/egress/storage change; only
`podcast_recordings` metadata updates derived from already-recorded timestamps.

**Rollback:** revert the step commit; backfill is idempotent re-derivation, so
re-running after revert is safe.

**Allowlist:**

- `supabase/functions/livekit-stop-recording/index.ts`
- `supabase/functions/livekit-reconcile-recordings/index.ts`
- `specs/features/library-revamp/recording-finalization/frame.md`
- `specs/features/library-revamp/recording-finalization/plan.md`
- `specs/features/library-revamp/recording-finalization/verification.md`

### Step 2 — Plausibility guard: heal only durations the media can actually have

**Goal in plain terms:** the heal writes a duration only when that duration is
physically possible for the file; otherwise the row keeps an honest `null`.

**Problem it solves:** Step 1 resolved an end time whenever one existed, but a
recording that hit the three-hour egress cap while its live session kept running
has a "resolvable" end time hours past the end of the file. Step 1 would write
`end_time − started_at` for it — up to 12.2 hours on a ~3-hour recording. L-4
made the player trust the database duration, so a fabricated value is worse than
a null: it becomes the wrong total and the wrong seek range.

**Evidence (Supabase MCP, 2026-11-26):** of 100 completed rows with a null
duration, 34 resolve within the cap, **63 exceed 3 h + 10 min** (max 43,774 s
≈ 12.2 h), 2 have no end time, 1 is non-positive. Files behind the over-cap
bucket average 152 MB (max 167 MB), i.e. the capped ~3 h media — so their true
length is at most the cap, not the session length.

**Work**

- Both functions: one rule, no shared module (functions are deployed
  independently):
  `MAX_EGRESS_SECONDS = 3 * 60 * 60`, `DURATION_SLACK_SECONDS = 10 * 60`,
  `isPlausibleDuration(s)` = finite, `> 0`, `<= MAX_EGRESS_SECONDS + slack`.
- `livekit-reconcile-recordings`:
  - Step 2 (egress-mapped finalization): write `ended_at`/`duration_seconds` only
    when LiveKit supplied a real `endedAt` and the derived duration is plausible;
    otherwise finalize `status` only.
  - Step 3 (backfill): skip implausible durations; report `skipped`.
  - Step 4 (blind heal): always finalize `status: 'completed'` (so the recording
    is visible), but write `ended_at`/`duration_seconds` only when plausible.
- `livekit-stop-recording`: write `duration_seconds` only when plausible; still
  write `status` + `ended_at` so the stop always completes.

**Risk:** low. Guarded rows keep a null duration and degrade to `—:—` (iOS) /
player-derived duration (Android) — the status quo, not a regression.

**No breaking changes:** same two functions, same columns, no schema/RLS/
storage/egress change; the guard only withholds a value.

**Rollback:** revert the step commit and redeploy; guards are read-time checks
with no data migration, so reverting cannot corrupt existing rows.

**Allowlist:**

- `supabase/functions/livekit-stop-recording/index.ts`
- `supabase/functions/livekit-reconcile-recordings/index.ts`
- `specs/features/library-revamp/recording-finalization/{frame,plan,verification}.md`

### Step 3 — File-size guard: the stored object must be able to hold the duration

**Goal in plain terms:** a healed duration is written only when the actual audio
file is large enough to contain that many seconds; otherwise the row keeps an
honest `null`.

**Problem it solves:** the Step 2 cap guard stops values longer than the egress
cap, but an egress can die seconds into a session while the row keeps running.
The session end time then resolves to a plausible-looking duration that the file
cannot hold. Because the client trusts the database, that becomes a false total
on both platforms — worse than the null it replaced (iOS showed `—:—`, Android
showed the file's real length).

**Evidence (Supabase MCP, 2026-11-26, after the Step 2 heal):** of the 31
ended-less heals, **13** point at a file that cannot hold the written duration,
including a 0.0 MB object stamped 10,836 s and a 0.1 MB object stamped 10,274 s.
A conservative lower bound of 4,000 B/s (the observed legitimate range bottoms
out near 5,841 B/s) flags those 13 while flagging only 4 of the 143
webhook/stop-finalized rows — so the check discriminates rather than guesses.

**Work**

- `livekit-reconcile-recordings`:
  - `storedObjectBytes(file_path)`: signed URL (60 s) + `HEAD` → `content-length`.
  - `isDurationPossibleForFile(duration, bytes)`: `bytes > 0` and
    `duration * 4000 <= bytes`; a missing/unreadable object is unverifiable and
    therefore not written.
  - Apply after the cap guard in the egress-mapped finalize, the backfill, and
    the blind heal. Select `file_path` in the three queries.
- Repair: set `duration_seconds = null` for the 13 rows written by the Step 2
  heal whose object cannot hold the value. Recomputable from
  `live_podcasts.end_time − started_at`, so the revert loses no information.
- `livekit-stop-recording`: unchanged. At stop time the object may still be
  finalizing, so a size check there would race; the stop path keeps the cap guard
  and the reconcile backfill re-checks size once the file is settled.

**Risk:** low. A rejected heal leaves the row null (status quo); the check runs
only for rows that already passed the cap guard, so the extra `HEAD` requests are
bounded (13 today, not 100).

**No breaking changes:** same functions, same columns, no schema/RLS/storage/
egress change. The storage read uses the existing private bucket via service
role.

**Rollback:** revert the step commit and redeploy. Nulled durations are
re-derivable from the linked session end time.

**Allowlist:**

- `supabase/functions/livekit-reconcile-recordings/index.ts`
- `specs/features/library-revamp/recording-finalization/{frame,plan,verification}.md`

### Step 4 — Make the cap finalize succeed, so rotation can run

**Goal in plain terms:** when a recording hits the three-hour egress cap, the
webhook must be able to finish the row and then start the next segment. Today it
fails before it ever reaches rotation.

**Problem it solves:** every over-cap session observed (>3 h) ended single-part
with **zero** multi-part rows across 242 recordings. The rotation code was
deployed on 2026-11-22 and is correct; it never executed because the finalize
step above it returned an error first.

**Evidence (2026-11-27, git + LiveKit Egress API + edge logs + storage):**

- Rotation shipped in `0658698` (2026-11-22 08:56:49) and is present in the
  deployed `livekit-egress-ended` v2.
- Two sessions after that date outran their file:
  - MEGA ONE WORD (11-26): session 18:59:01 → 22:37:52; egress
    `EG_XNFKdx5nQh6p` ran 18:59:05.919 → 21:59:06.358 = **10,800.4 s**,
    status `EGRESS_LIMIT_REACHED` ("Session limit reached"); stored file
    173,864,568 B updated 21:59:11 → ~38 m 46 s unrecorded.
  - FRESH OIL 2 (11-25): session 12:00:30 → 15:11:06; egress
    `EG_Ds6XtrT28Uyi` ran 12:00:36.334 → 15:00:36.674 = **10,800.3 s**,
    same terminal status; file 175,290,615 B updated 15:00:41 → ~10 m 30 s
    unrecorded.
- LiveKit delivered `egress_ended` at the cap and the function returned **500**
  three times on each day (11-25 15:00:48.117/.626/.949, 11-26
  21:59:13.108/.421/.878), always a 1,640-byte request and an 82-byte gzipped
  response. 82 bytes is a byte-exact match for
  `{"ok":false,"error":"Finalize error","egressId":"<18 chars>"}` — the branch
  that runs when the `podcast_recordings` UPDATE returns an error.
- **Root cause:** LiveKit sends `egressInfo.endedAt` as int64 **nanoseconds in a
  string** (`"1795730346358342000"`). The handler read it as milliseconds and
  multiplied by 1000, producing `1,795,730,344,562,622,500` for
  `duration_seconds`, which is a Postgres `integer` (max 2,147,483,647).
  Postgres rejects the whole UPDATE with `22003 integer out of range`; the
  handler returns 500 before the rotation block. LiveKit retries 3× and gives
  up, so no part 2 is created and the session keeps running unrecorded.
- Normal sessions never show this because the host's stop finalizes the row
  first; the later `egress_ended` then returns `200 {action:'ignored'}` (the
  79-byte responses throughout the logs).
- `livekit-reconcile-recordings` has the same unit mistake: it stores
  `Number(endedAt)` (nanoseconds) and multiplies by 1000, so
  `new Date(1.79e21).toISOString()` throws `RangeError`. The catch-all therefore
  could not finalize these rows either.

**Work**

- `livekit-egress-ended`:
  - Convert LiveKit timestamps once (`egressSeconds`: ns → seconds) so no
    caller can reintroduce the unit bug.
  - Set `ended_at` from the egress end when LiveKit supplies it (fall back to
    `now`), matching reconcile's "LiveKit's own end timestamp is authoritative".
  - Write `duration_seconds` only when `isPlausibleDuration` (same
    `3 h + 10 min` guard as the other two functions). An unguarded value can no
    longer make the finalize fail.
  - Rotation block and the live/host guard are unchanged.
- `livekit-reconcile-recordings`: store egress `endedAt` in seconds in the
  egress map (currently nanoseconds), so the existing `* 1000` → `new Date()`
  path is valid and the catch-all can finalize.
- `livekit-stop-recording`: when `podcastId` is present, stop the union of the
  caller's `egressId` and every `status='recording'` row for that podcast. A
  client that still holds the part-1 id after rotation must not leave part 2
  recording. The finalize UPDATE is also restricted to `status='recording'` so a
  stop can never overwrite part 1's true end (the cap) with the session end.
  Authorization is unchanged (every target is the same podcast, and the host
  check still runs).
- No schema, RLS, storage, egress-cap, or rotation-semantics change.

**Non-goals:** this step does not change *when* rotation starts, and does not
start an egress without a live session and a host.

**Risk:** low. Duration is derived and guarded; the worst case is an honest
`null`. The stop change only widens the stop set to active rows of the same
podcast.

**Rollback:** revert the step commit. No data migration; nothing destructive.

**Verification:** source review, `npm run typecheck`, `npm run lint`, `npm test`,
then live cap QA: a >3 h session must finalize part 1 (no 500), insert part 2,
and finalize part 2 at session end.

**Allowlist:**

- `supabase/functions/livekit-egress-ended/index.ts`
- `supabase/functions/livekit-reconcile-recordings/index.ts`
- `supabase/functions/livekit-stop-recording/index.ts`
- `specs/features/library-revamp/recording-finalization/{frame,plan,verification}.md`

## File Allowlist (whole feature)

- `supabase/functions/livekit-stop-recording/index.ts`
- `supabase/functions/livekit-reconcile-recordings/index.ts`
- `specs/features/library-revamp/recording-finalization/frame.md`
- `specs/features/library-revamp/recording-finalization/plan.md`
- `specs/features/library-revamp/recording-finalization/verification.md`

## Definition Of Done

- Frame, plan, verification current.
- Stop finalization writes duration.
- Blind finalize heals via live session end time.
- Backfill heals existing missing durations.
- A capped egress finalizes without an error and starts the next part while the
  session is live; part 1 and part 2 both finalize at session end.
- No fabricated durations: no value outside the three-hour egress cap (plus the
  stop-lag slack) is ever written; unresolvable or implausible rows stay `null`.
- No breaking changes introduced.

## Rollback (whole feature)

Revert the step commit. No data deletion; backfill re-runs are idempotent.
