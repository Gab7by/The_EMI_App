# Verification — Recording Finalization (L-6)

**Status:** In progress — frame + plan written (2026-11-25); Step 1 implemented
(2026-11-25); manual QA deferred to the single preview build.
**Roadmap phase:** Phase 11 — Library Revamp (L-6)
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)

## Automated Checks

Run after **every** step; record the result.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ✅ clean (app graph; Deno functions not in scope) |
| Lint | `npm run lint` | ✅ 0 errors (32 pre-existing warnings; Deno-function import-resolution errors are pre-existing and outside the app lint scope) |
| Unit tests | `npm test` | ✅ 63/63 pass (6 suites) |

Backend step note: the Deno edge functions are not part of the Jest/TS app
graph, so their verification is code review + the lint/typecheck baseline above.

## Step Log

| Step | What shipped | Checks | Commit | Date |
|---|---|---|---|---|
| 1 | Finalization writes `duration_seconds` (stop); reconcile heals ended-less rows via live session end time; backfill uses `ended_at` → live end fallback | ✅ tsc ✅ lint ✅ test | `fix(library): L-6 step 1 — finalization writes duration and self-heals` | 2026-11-25 |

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
