# Verification — Recording Finalization (L-6)

**Status:** In progress — frame + plan written (2026-11-25); implementation
step-gated; awaiting approval to start Step 1. Manual QA deferred to the single
preview build.
**Roadmap phase:** Phase 11 — Library Revamp (L-6)
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)

## Automated Checks

Run after **every** step; record the result.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ☐ not run yet (backend-only step; Deno functions are not in the Jest/TS app graph) |
| Lint | `npm run lint` | ☐ not run yet (backend-only step) |
| Unit tests | `npm test` | ☐ not run yet (no new pure helpers in this step) |

## Step Log

| Step | What shipped | Checks | Commit | Date |
|---|---|---|---|---|
| 1 | Finalization writes duration; reconcile heals ended-less rows via live session end time; backfill | ☐ | — | — |

## Manual QA Matrix

Mostly backend; manual surface is the library showing healed durations.

- Preview build later: playback of healed recordings shows real totals; ended-
  less healed rows no longer `—:—`.

## Accepted Limitations

- Rows whose live session has no `end_time` and no `ended_at` keep a null
  duration (honest). Two such rows exist today.
- LiveKit `endedAt` remains the authoritative end for webhook-finalized rows.

## Final Sign-Off

- [ ] All steps complete and logged.
- [ ] Automated checks green.
- [ ] Manual matrix checked.
- [ ] `INDEX.md` and `specs/roadmap.md` updated.
- [ ] No breaking changes; guest/member/admin behaviour preserved.
- [ ] L-6 marked done.
