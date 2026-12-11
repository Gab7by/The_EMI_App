# Frame — Recording Finalization (L-6)

**Status:** Approved (2026-11-25). Steps 1–3 implemented and verified live
(2026-11-26). Step 4 implemented (2026-11-27); sign-off pending the single
preview-build QA pass, including a live over-cap run.
**Roadmap phase:** Phase 11 — Library Revamp (L-6)
**Feature slug:** `recording-finalization` under `specs/features/library-revamp/`

## Problem

Finalized podcast recordings are not reliably carrying a duration, which is
what the Library player reads (Phase 11 L-4 made the player trust the database
duration, so a missing duration becomes `—:—` / unusable scrub instead of a
number).

1. **Stop path finalizes without a duration.** `livekit-stop-recording` writes
   `status: 'completed'` and `ended_at: <now>` but never writes
   `duration_seconds`. The duration only ever gets written by the
   `livekit-egress-ended` webhook (LiveKit-provided end timestamp) or by the
   reconcile backfill (completed rows missing a duration). So a stop-path
   finalization leaves the row with an end time and **no duration**.
2. **Blind finalize leaves no end time at all.** The reconcile's stuck-row
   fallback finalizes rows whose live session already ended as `completed`
   without setting `ended_at` or `duration_seconds`. Those rows can never be
   healed by the current backfill logic (which requires both `started_at` and
   `ended_at`).

**Observed state (Supabase MCP, 2026-11-25):**

- 139 recordings have a `duration_seconds` (> 0); internally consistent with
  `ended_at − started_at` (max ~10,831 s ≈ the 3-hour egress cap).
- 4 recordings have `ended_at` set but `duration_seconds` null — stop-path
  finalizations awaiting backfill.
- 96 recordings have both `ended_at` and `duration_seconds` null; all but two
  are linked to a live session that has `end_time` set (94 of 96 healable).

## Root cause

Finalization ownership is split inconsistently across the stop function and the
reconcile function, and there is no end-time resolution policy for finalization.
The backfill only heals rows that already have an end time; it never supplies
one for rows finalized "blind".

A second, independent defect blocks the over-cap path: the `egress_ended`
webhook computed `duration_seconds` from LiveKit's nanosecond `endedAt` as if it
were milliseconds, producing `1,795,730,344,562,622,500`. That overflows the
Postgres `integer` column, so the whole finalize UPDATE was rejected, the
handler returned 500, and the rotation block below it never ran. LiveKit's three
retries failed identically.

## Outcome

When L-6 is done:

- A stop-path finalization writes both `ended_at` and `duration_seconds`
  (`ended_at − started_at`).
- An ended-less finalization heals from the linked live session's end time
  (`live_podcasts.end_time − started_at`).
- Existing rows missing durations are healed.
- A recording is never left finalized without either a real duration or an
  honest null.

## Scope

- `supabase/functions/livekit-stop-recording/index.ts`: write `duration_seconds`
  alongside the finalized `ended_at`.
- `supabase/functions/livekit-reconcile-recordings/index.ts`: heal stuck/ended-less
  rows using the live session end time; keep backfill for rows that already have
  an end time.
- `supabase/functions/livekit-egress-ended/index.ts`: finalize the three-hour cap
  without failing (correct nanosecond→second conversion, guarded duration), so
  the existing rotation block can start the next part while the session is live.
- `livekit-stop-recording`: stop every active part for the podcast, and never
  rewrite an already-finalized part.
- Deliberate backfill of existing `podcast_recordings` rows missing durations.

## Out of Scope

- New migrations, schema changes, RLS changes, storage policies, egress
  configuration, or dependencies.
- The Ogg→AAC/`.m4a` backend media upgrade (B2) — separate concern.
- Changing guest/member/admin behaviour; this is backend bookkeeping only.
- Start-recording behaviour (no stuck rows remain; not needed for L-6).

## Constraints

- No breaking changes. Duration values are derived only; nothing user-visible
  changes shape.
- Never fabricate a duration. If no end time can be resolved, the duration
  stays null and the player keeps its honest `—:—` behaviour.
- One step at a time, with explicit approval per step (see `plan.md`).
- Backend functions are not unit-tested in this repo's Jest scope; verification
  is by review, typecheck of the function surface, and the live reconcile cron.

## Self-Heal (the open design question, now answered)

- **If an end time exists** (`ended_at`, or egress `endedAt`): duration =
  `ended_at − started_at` in whole seconds, floored, never negative.
- **If no end time exists** (ended-less finalization): heal from the linked
  live session's `end_time` (`live_podcasts.end_time − started_at`). If that is
  unavailable too, leave the duration null — do not invent one.
- **Only if the result is physically possible** (Steps 2–3): a derived duration is
  written only when it is positive, no longer than the three-hour egress cap plus
  a 10-minute stop-lag slack, **and** the stored object is large enough to
  contain it (at least 4,000 bytes per second; missing/unreadable objects are
  unverifiable). A resolvable end time can still be the wrong end — a session
  that outlived a capped or crashed egress — and the player trusts the database
  value, so implausible values stay `null` rather than becoming a false total.

## Evidence

Verified 2026-11-25 via Supabase MCP + source inspection of the three finalization
paths:

- Stop: sets `status` + `ended_at`, never `duration_seconds`.
- Egress-ended webhook: sets `status` + `ended_at` + `duration_seconds` from
  LiveKit `endedAt`.
- Reconcile step 2: finalizes stuck rows via egress map (status + ended_at +
  duration when resolvable).
- Reconcile step 4: finalizes live-ended stuck rows as `completed` with **no**
  end time, no duration.
- Reconcile backfill: heals completed rows missing duration, requires
  `started_at` + `ended_at`.
- MCP: 96 ended-less rows; 94 have live `end_time`; 2 do not.
- Cap path (2026-11-27): MEGA ONE WORD (11-26) and FRESH OIL 2 (11-25) each ran a
  ~10,800 s egress that ended `EGRESS_LIMIT_REACHED`, with a stored file whose
  timestamp matches the cap. LiveKit delivered `egress_ended` three times per
  incident and every delivery returned 500 `Finalize error` (82-byte gzipped
  body). No `part_number > 1` row exists.

## Success Criteria

- Stopped recordings end up with a duration.
- Ended-less finalized rows end up with a duration via the live session end time.
- Previously missing durations are healed.
- A capped egress finalizes without an error and starts the next part while the
  session is live; part 1 keeps the cap as its end and part 2 finalizes at
  session end.
- No fabricated durations; honest nulls remain possible.
