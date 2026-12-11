-- Migration: 20261209121000_repair_rotated_recording_part.sql
-- Purpose: Correct the one recording that the 2026-12-04 cap rotation labelled
-- part 1 instead of part 2 (`livekit-egress-ended` used an invalid
-- `part_number.desc` order call, so the lookup failed and fell back to 1).
--
-- Recording `ec750da9-bbb7-4c16-94f8-b2fdbe94895a` is the continuation of
-- `bd9bdbbb-a807-40d0-b787-f9f815d12122` in podcast
-- `0fa528e4-ce57-4aee-9ced-c14229d53d52`. Part 1 ran 11:59:21–14:59:21 (exactly
-- the 10,800 s cap); part 2 ran 14:59:30–15:28:27.
--
-- Rollback:
--   update public.podcast_recordings
--   set part_number = 1
--   where id = 'ec750da9-bbb7-4c16-94f8-b2fdbe94895a'
--     and podcast_id = '0fa528e4-ce57-4aee-9ced-c14229d53d52'
--     and part_number = 2;

update public.podcast_recordings
set part_number = 2
where id = 'ec750da9-bbb7-4c16-94f8-b2fdbe94895a'
  and podcast_id = '0fa528e4-ce57-4aee-9ced-c14229d53d52'
  and part_number = 1;
