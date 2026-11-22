# Phase 10 Index — Recording Reliability

- **Phase status:** In progress (current)
- **Phase:** Phase 10 — Recording Reliability (`specs/roadmap.md`)
- **Index updated:** 2026-11-22

## Mini features

Tracked here while Phase 10 is small enough to implement directly.

| Mini feature | Scope | Status |
|---|---|---|
| MF-1 | Treat `EGRESS_LIMIT_REACHED` as terminal; finalize row instead of returning 502 | Implemented (2026-11-22) |
| MF-2 | Egress lifecycle and rotation: add the `egress_ended` webhook (LiveKit signature validation, idempotency, service-role writes), stop every active recording at session end, and add a unique `egress_id` index with `part_number` segment labels | Planned (next) |
| MF-5 | Admin/host authorization for `livekit-stop-recording` | Planned |
| MF-6 | Session-aware host routing | Planned |
| MF-7 | Reconciliation of stuck rows and write of `duration_seconds` | Planned |

## Promotion rules

- A mini feature that grows into a large feature moves into its own subdirectory
  under this phase folder and receives a triad: `frame.md`, `plan.md`,
  `verification.md`.
- A mini feature is considered implemented and complete when its code is
  written, tests/typecheck/lint pass, and this index is updated with the status
  change and verification evidence.

## Notes

- Automatic recording rotation is decided (webhook-driven) as of 2026-11-22; see
  Phase 10 open decision in `specs/roadmap.md`.
- Session-aware host routing (MF-6) is still not implemented as of 2026-11-22: the
  live stream card and podcast layout key off `profile.role === "admin"`.
- The unlisted live session RLS enforcement decision (2026-11-22) is decided and
  tracked under Phase 12 cleanup.
