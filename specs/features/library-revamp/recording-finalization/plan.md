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
- No fabricated durations.
- No breaking changes introduced.

## Rollback (whole feature)

Revert the step commit. No data deletion; backfill re-runs are idempotent.
