-- Migration: 20261207121500_unschedule_recording_reconciliation.sql
-- Purpose: Remove the broken `reconcile-recordings` pg_cron job.
--
-- The job scheduled by 20261122122000_schedule_recording_reconciliation.sql
-- called `pg_net.async_request(...)`. On this project pg_net 0.20 installs its
-- functions in the `net` schema and exposes `http_post`, not `async_request`,
-- so every run since creation failed with:
--   ERROR: schema "pg_net" does not exist
-- It never reconciled a single row.
--
-- The function `livekit-reconcile-recordings` stays deployed. Re-scheduling is
-- deferred until Slice 4 gives it a shared secret, so an unauthenticated
-- `verify_jwt=false` endpoint is not driveable by cron (or anyone else).
--
-- Rollback: after Slice 4 adds the shared secret, re-create the job with the
-- correct pg_net names, e.g.:
--   select cron.schedule(
--     'reconcile-recordings',
--     '*/10 * * * *',
--     $$ select net.http_post(
--          url := 'https://sfyvsubviljljjasbnev.supabase.co/functions/v1/livekit-reconcile-recordings',
--          body := '{}'::jsonb,
--          headers := jsonb_build_object(
--            'Content-Type', 'application/json',
--            'x-reconcile-secret', current_setting('app.reconcile_secret', true)
--          )
--        ) $$
--   );

do $$
begin
  if exists (select 1 from cron.job where jobname = 'reconcile-recordings') then
    perform cron.unschedule('reconcile-recordings');
  end if;
end $$;
