# Phase 10 Index — Recording Reliability

- **Phase status:** Done (serial MFs MF-1–MF-4 shipped, 2026-11-22)
- **Phase:** Phase 10 — Recording Reliability (`specs/roadmap.md`)
- **Index updated:** 2026-12-09

## Mini features

Tracked here while Phase 10 is small enough to implement directly.

| Mini feature | Scope | Status |
|---|---|---|
| MF-1 | Treat `EGRESS_LIMIT_REACHED` as terminal; finalize row instead of returning 502 | Implemented (2026-11-22) |
| MF-2 | Egress lifecycle and rotation: added `egress_ended` webhook, stop-all at session end, unique `egress_id` index, `part_number` labels, rotation on cap (all implemented 2026-11-22) | Implemented (2026-11-22); **rotation defect found 2026-12-07** — the cap webhook started the next egress but numbered it part 1 (invalid `part_number.desc` order call). **Fixed and deployed 2026-12-09.** |
| MF-3 | Host control authorization and routing: host-only authorization for `livekit-stop-recording` (strict; admins not allowed); session-aware routing (card → host screen, layout gate + admin-screen redirect for non-hosts) | Implemented (2026-11-22) |
| MF-4 | Reconciliation of stuck recording rows and duration backfill — `livekit-reconcile-recordings` (v6) runs via cron every 10 min | Implemented (2026-11-22); **cron removed and function retired 2026-12-09** — the job never ran (`pg_net.async_request` does not exist), no row was stuck, and the endpoint was unauthenticated. Recovery is the SQL runbook below. |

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
- **2026-12-07 — cron removed.** `cron.job_run_details` held 2,142 runs for
  `reconcile-recordings`, all failed, first 2026-11-22 14:50, last 2026-12-07
  12:00, zero succeeded. `pg_net` 0.20 installs its functions in schema `net`
  (`net.http_post`), so `pg_net.async_request` could never resolve. Migration
  `20261207121500_unschedule_recording_reconciliation` unschedules the job.
- **2026-12-07 — rotation defect.** Recording
  `bd9bdbbb-a807-40d0-b787-f9f815d12122` (podcast
  `0fa528e4-ce57-4aee-9ced-c14229d53d52`) hit the cap at exactly 10,800 s on
  2026-12-04. The `egress_ended` webhook did rotate — it started a new egress
  and inserted `ec750da9-bbb7-4c16-94f8-b2fdbe94895a` — but that row is
  `part_number = 1`. `.order('part_number.desc')` is invalid postgrest-js
  (it sends `part_number.desc.asc`), the lookup error is ignored, and
  `?? 0` yields part 1. No client `start-recording` call occurred in that
  window. The library has no `part_number` handling, so parts are separate rows.
- **2026-12-09 — rotation fixed.** `livekit-egress-ended` (v6) now orders with
  `.order('part_number', { ascending: false })` and returns 500 when the lookup
  fails instead of falling through to 1. `livekit-start-recording` (v20) computes
  `max(part_number) + 1` rather than hardcoding 1, so a manual stop/restart is
  also numbered correctly. Both deployed 2026-12-09. The one mislabelled row
  (`ec750da9-…`, podcast `0fa528e4-…`) was repaired to `part_number = 2` by
  `20261209121000`; the podcast now has part 1 (10,800 s) and part 2 (1,736 s).
  PostgREST was confirmed to reject `part_number.desc.asc` with `PGRST100` and to
  accept `part_number.desc`. Still open: the library does not group parts, and no
  over-cap run has happened since the fix.
- **2026-12-09 — reconciler retired.** `livekit-reconcile-recordings` was removed
  from the repo (source and `config.toml` block) and the deployed endpoint was
  replaced with a 410 tombstone (v16). Rationale: its cron never ran, no row was
  ever stuck, and it held the service-role key on an unauthenticated URL. The
  actual function still needs deleting in the dashboard (Functions →
  `livekit-reconcile-recordings` → Delete) because there is no delete tool in the
  MCP and no management token on this machine.
- **2026-12-09 — data gaps recorded.** 96 `completed` rows (all before 27 Nov)
  have no `ended_at`; 80 of them have no `duration_seconds`. The library hides the
  duration rather than showing a wrong one. Backfilling them is optional
  cosmetic work, and any value must still pass the cap and file-size guards
  (≤ 10,800 s, and ≥ 4,000 B/s for Ogg or ≥ 16,000 B/s for AAC).

## Runbook — a recording is stuck in `recording`

The webhook is the only automatic finalizer now. If `livekit-egress-ended`
never arrives (LiveKit webhooks are not guaranteed), the row stays
`status = 'recording'` and `getRecordings` filters it out, so the sermon never
appears in the library.

1. Find it (read-only):

   ```sql
   select r.id, r.egress_id, r.part_number, r.started_at, p.title,
          p.status, p.end_time
   from public.podcast_recordings r
   join public.live_podcasts p on p.id = r.podcast_id
   where r.status = 'recording'
   order by r.started_at desc;
   ```

   A row whose podcast is still `live` is recording normally; leave it alone.

2. Check the file first — the object must exist and be big enough to hold the
   claimed length (4,000 B/s for Ogg, 16,000 B/s for MP4/AAC):

   ```sql
   select name, (metadata->>'size')::bigint as bytes
   from storage.objects
   where bucket_id = 'recordings' and name = '<file_path>';
   ```

3. Finalize only when the podcast has `status = 'ended'` and `end_time` is set.
   Cap the duration at 10,800 s so a capped or crashed egress never gets a false
   total:

   ```sql
   update public.podcast_recordings r
   set status = 'completed',
       ended_at = p.end_time,
       duration_seconds = least(
         10800,
         floor(extract(epoch from (p.end_time - r.started_at)))::int
       )
   from public.live_podcasts p
   where p.id = r.podcast_id
     and r.id = '<recording_id>'
     and r.status = 'recording'
     and p.status = 'ended'
     and p.end_time is not null;
   ```

4. The row defaults to `publish = false`; publish it from the admin library view
   if members should hear it.
