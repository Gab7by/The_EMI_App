# Phase 10 Index — Recording Reliability

- **Phase status:** In progress (current)
- **Phase:** Phase 10 — Recording Reliability (`specs/roadmap.md`)
- **Index updated:** 2026-11-22

## Mini features

Tracked here while Phase 10 is small enough to implement directly.

| Mini feature | Scope | Status |
|---|---|---|
| MF-1 | Treat `EGRESS_LIMIT_REACHED` as terminal; update the row instead of returning 502 | Implemented (2026-11-22) |
| MF-2 | Add `egress_ended` webhook with LiveKit signature validation, idempotency, service-role writes | Planned |
| MF-3 | Stop every active recording for a podcast when the session ends | Planned |
| MF-4 | Unique index on `egress_id`; `part_number` / segment labels for multi-part sessions | Planned |
| MF-5 | Admin/host authorization for `livekit-stop-recording` | Planned |
| MF-6 | Session-aware host routing | Planned (small; added 2026-11-22) |
| MF-7 | Reconciliation of stuck rows and write of `duration_seconds` | Planned |

## Promotion rules

- A mini feature that grows into a large feature moves into its own subdirectory
  under this phase folder and receives a triad: `frame.md`, `plan.md`,
  `verification.md`.
- A mini feature is considered implemented and complete when its code is
  written, tests/typecheck/lint pass, and this index is updated with the status
  change and verification evidence.

## Notes

- MF-1 (session-aware host routing) is still not implemented as of 2026-11-22:
  the live stream card and podcast layout key off `profile.role === "admin"`.
- Automatic recording rotation is decided (webhook-driven) as of 2026-11-22;
  see Phase 10 open decision in `specs/roadmap.md`.
