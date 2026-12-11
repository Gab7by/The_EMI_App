# Verification — Guest Data Access

**Status:** Complete, with later security supersessions
**Verified:** 2026-11-22
**Roadmap phase:** Phase 7 — Guest Access; carried into Phase 8 — Security
**Historical source:** Former `tasks/guest_data_access/`

## Evidence

### Commits and migrations

- `c6d3e7d` — guest access for public data and the original signed-URL
  function.
- `20261018120000_guest_read_access_public_tables.sql` — anonymous SELECT on
  `featured_teaching`, `home_slider_images`, `testimonies`,
  `testimony_comments`, and `testimony_images`.
- `20261018120001_guest_read_access_podcast_recordings.sql` — anonymous SELECT
  on published recordings and the original `get-recording-url` design.
- `20261019120000_fix_recordings_guest_policy.sql` — corrects the recording
  policy from `live_podcasts.status = 'completed'` to `'ended'`.
- `20261026120000_restore_admin_recording_access.sql` — restores admin read of
  all recordings and admin delete of recording files after a later policy
  change.
- `20261026121000_enforce_live_podcast_message_cleanup.sql` — adds the chat
  cleanup trigger and chat lookup index.

### Supporting records

- `approved-list.md` — the human-approved access list.
- `future-decisions.md` — deferred moderation, profile-view, and storage
  decisions.

## What Was Verified

- Anonymous SELECT exists on the approved public content tables listed above.
- Anonymous SELECT exists on `podcast_recordings` only where
  `publish = true` and the linked `live_podcasts.status = 'ended'`.
- Anonymous users cannot INSERT, UPDATE, or DELETE those tables.
- Anonymous users can read testimonies and comments but cannot write them.
- `live_podcasts` allows anonymous read of public live sessions. The recorded
  policy is `is_public = true AND status = 'live'`; it does not itself check
  `is_unlisted`.
- `profiles` remains readable so testimony author names and avatars can be
  displayed.
- `livekit-token` requires a valid JWT, so a guest cannot obtain a stream
  token.
- The `recordings` storage bucket remains private and authenticated-read.
- Admin recording read and storage delete were restored by the Oct 26
  migration.
- The live-chat cleanup trigger deletes messages when a podcast transitions to
  `ended`, regardless of which client performed the update.

## Superseding Changes

1. **Guest recording playback was removed.** The historical task implemented
   anonymous playback through `get-recording-url`. That function was deleted
   from the deployed edge functions. The current product behavior is metadata
   plus a lock overlay; guests cannot play recordings. The repository still
   contains the old function code and `config.toml` entry, which are stale
   artifacts to remove or archive deliberately.
2. **Admin access was restored after a later policy change.** The migration
   `20261021070246_add_anon_metadata_access_recordings` was applied outside
   this repository and dropped the previous recording read policy in favor of
   `publish = true`, which hid new unpublished rows from admins. The Oct 26
   migration adds a separate admin policy without reopening anonymous access.
3. **Stale chat rows were not purged.** The trigger prevents future leftovers
   but does not delete the approximately 4,246 messages that already existed.
   That is a Phase 11 cleanup item.

## Known Gaps

- `testimonies` has no approval or moderation flag. Every row is publicly
  readable.
- `profiles` is fully readable to anonymous users. A narrow `public_profiles`
  view is a deferred decision.
- The recorded `live_podcasts` guest policy does not enforce `is_unlisted`.
  Confirm the live policy and close the gap in RLS rather than relying on the
  app query.
- The repo migration history does not fully match the live database. Some
  policies were applied in the Dashboard.
- The historical plan still contains unchecked Step 0 and Step 4 boxes even
  though the work was completed. Treat the plan as a historical artifact and
  this record as the current verification.

## How To Re-Verify

Read the live policies first. Do not assume the repo migrations match the
database.

```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;
```

Then check:

1. Anonymous SELECT is present only on the approved public tables.
2. No anonymous INSERT, UPDATE, or DELETE policy exists.
3. `podcast_recordings` anonymous read is limited to `publish = true` and an
   ended podcast.
4. `live_podcasts` guest read does not expose unlisted sessions.
5. `recordings` has no anonymous storage read policy.
6. A direct anonymous write attempt fails.
7. A `livekit-token` request without an Authorization header returns 401.
8. The guest Library loads metadata and tapping a recording routes to Join
   rather than attempting playback.
