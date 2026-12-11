-- Migration: 20261122120000_add_recording_part_number_and_unique_egress_id.sql
-- Purpose: Add segment numbering for multi-part recordings and make
--          podcast_recordings.egress_id unique (used by the egress_ended
--          webhook for idempotent finalization).
--
-- Security: no policy changes. Only schema additions; defaults are safe.
--
-- Rollback:
--   DROP INDEX IF EXISTS public.podcast_recordings_egress_id_unique;
--   ALTER TABLE public.podcast_recordings DROP COLUMN IF EXISTS part_number;

ALTER TABLE public.podcast_recordings
    ADD COLUMN IF NOT EXISTS part_number smallint NOT NULL DEFAULT 1;

CREATE UNIQUE INDEX IF NOT EXISTS podcast_recordings_egress_id_unique
    ON public.podcast_recordings (egress_id)
    WHERE egress_id IS NOT NULL;
