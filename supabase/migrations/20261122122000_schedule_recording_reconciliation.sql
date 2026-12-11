-- Migration: 20261122122000_schedule_recording_reconciliation.sql
-- Purpose: Auto-run livekit-reconcile-recordings every 10 minutes.
--
-- The reconciler catches recording rows that were left 'recording' when the
-- LiveKit egress_ended webhook was missed — webhook delivery has no guarantees,
-- and a host app that is killed/backgrounded would otherwise strand rows.
--
-- Requires: pg_cron + pg_net extensions on the project.
-- (Installed on 2026-11-22 via MCP; dashboard equivalents exist.)
--
-- Rollback: select cron.unschedule('reconcile-recordings');

select cron.schedule(
  'reconcile-recordings',
  '*/10 * * * *',
  $$ select pg_net.async_request(
       'POST',
       'https://sfyvsubviljljjasbnev.supabase.co/functions/v1/livekit-reconcile-recordings',
       '{}',
       '{"Content-Type": "application/json"}'
     ) $$
) as job_id;
