# Phase 10 Index — Recording Reliability

- **Phase status:** In progress (current)
- **Phase:** Phase 10 — Recording Reliability (`specs/roadmap.md`)
- **Index updated:** 2026-11-22

## Work units

The original MF list was reviewed and the related small items were squashed into
larger work units. Phase 10 now tracks these units.

### Unit 1 — Recording finalization reliability

Finalizes recordings at stop and at session end.

| Item | Scope | Status |
|---|---|---|
| MF-1 | Treat `EGRESS_LIMIT_REACHED` as terminal; finalize row instead of returning 502 | Implemented (2026-11-22) |
| MF-3 | Stop every active recording for a podcast when the session ends | Planned |
| MF-7 | Reconciliation of stuck rows and write of `duration_seconds` | Planned |

### Unit 2 — Egress lifecycle and rotation

Owns the webhook-driven rotation path and egress identity.

| Item | Scope | Status |
|---|---|---|
| MF-4 | Unique index on `egress_id`; `part_number` / segment labels | Planned |
| MF-2 | Add `egress_ended` webhook with LiveKit signature validation, idempotency, service-role writes | Planned (next) |

### Unit 3 — Host control authorization and routing

| Item | Scope | Status |
|---|---|---|
| MF-5 | Admin/host authorization for `livekit-stop-recording` | Planned |
| MF-6 | Session-aware host routing (route by the host of the session, not by admin role) | Planned |

## Promotion rules

- A unit that grows into a large feature moves into its own subdirectory under
  this phase folder and receives a triad: `frame.md`, `plan.md`, `verification.md`.
- An item within a unit is considered implemented and complete when its code is
  written, tests/typecheck/lint pass, and this index is updated with the status
  change and verification evidence.

## Notes

- Automatic recording rotation is decided (webhook-driven) as of 2026-11-22; see
  Phase 10 open decision in `specs/roadmap.md`.
- Session-aware host routing (Unit 3, MF-6) is still not implemented as of
  2026-11-22: the live stream card and podcast layout key off
  `profile.role === "admin"`.
- The unlisted live session RLS enforcement decision (2026-11-22) is decided and
  tracked under Phase 12 cleanup.
