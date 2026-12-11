# Phase 13 Index — Data, Storage, And Close-Out Cleanup

- **Phase status:** Planned (later)
- **Phase:** Phase 13 — Data, Storage, And Close-Out Cleanup (`specs/roadmap.md`)
- **Index updated:** 2026-11-22

## Cleanup mini features

| Mini feature | Scope | Status |
|---|---|---|
| C-1 | Reconcile stuck `podcast_recordings` rows: five stuck Oct 26–30 rows and four older stuck rows | Planned |
| C-2 | Reconcile published recording rows with missing files | Planned |
| C-3 | Remove orphaned storage files (~566 MB) after documented review | Planned |
| C-4 | Purge stale `live_podcast_messages` rows (4,246 observed) | Planned |
| C-5 | Remove stale `get-recording-url` function code and align `supabase/config.toml` with deployed functions | Done 2026-12-02 (Slice 1 of `security-remediation`) |
| C-6 | Phase 8 close-out items: live `live_podcasts` `is_unlisted` policy check, final RLS policy verification, migration-history reconciliation | Planned |

## Notes

- This phase absorbs the Phase 8 close-out; it is intentionally not its own
  phase.
- Destructive cleanup requires explicit human approval and a recovery path, per
  `.agents/rules/database-and-rls.md`.
