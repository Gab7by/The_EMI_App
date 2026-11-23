# Phase 10 Index — Recording Reliability

- **Phase status:** Done (serial MFs MF-1–MF-4 shipped, 2026-11-22)
- **Phase:** Phase 10 — Recording Reliability (`specs/roadmap.md`)
- **Index updated:** 2026-11-22

## Mini features

Tracked here while Phase 10 is small enough to implement directly.

| Mini feature | Scope | Status |
|---|---|---|
| MF-1 | Treat `EGRESS_LIMIT_REACHED` as terminal; finalize row instead of returning 502 | Implemented (2026-11-22) |
| MF-2 | Egress lifecycle and rotation: added `egress_ended` webhook, stop-all at session end, unique `egress_id` index, `part_number` labels, rotation on cap (all implemented 2026-11-22) | Implemented (2026-11-22) |
| MF-3 | Host control authorization and routing: host-only authorization for `livekit-stop-recording` (strict; admins not allowed); session-aware routing (card → host screen, layout gate + admin-screen redirect for non-hosts) | Implemented (2026-11-22) |
| MF-4 | Reconciliation of stuck recording rows and duration backfill — `livekit-reconcile-recordings` (v6) runs via cron every 10 min | Implemented (2026-11-22) |

## Promotion rules

- A mini feature that grows into a large feature moves into its own subdirectory
  under this phase folder and receives a triad: `frame.md`, `plan.md`,
  `verification.md`.
- A mini feature is considered implemented and complete when its code is
  written, tests/typecheck/lint pass, and this index is updated with the status
  change and verification evidence.

## Notes

- Deployed/live 2026-11-22: migration
  `20261122120000_add_recording_part_number_and_unique_egress_id` applied;
  `livekit-stop-recording` v19 (verify_jwt true, host-only auth + stop-all);
  `livekit-start-recording` v16 (verify_jwt true); new
  `livekit-egress-ended` v1 (verify_jwt false, WebhookReceiver-validated);
  new `livekit-reconcile-recordings` v6 (verify_jwt false) with `pg_cron` +
  `pg_net` installed and the cron job `reconcile-recordings` (`*/10 * * * *`).
- **To fully activate rotation:** LiveKit's webhook config must be pointed at
  `https://<project>.supabase.co/functions/v1/livekit-egress-ended` and the
  `egressEnded` event enabled.
- Automatic recording rotation is decided (webhook-driven) as of 2026-11-22; see
  Phase 10 open decision in `specs/roadmap.md`.
- Session-aware host routing (MF-3) is still not implemented as of 2026-11-22: the
  live stream card and podcast layout key off `profile.role === "admin"`.
- The unlisted live session RLS enforcement decision (2026-11-22) is decided and
  tracked under Phase 12 cleanup.
