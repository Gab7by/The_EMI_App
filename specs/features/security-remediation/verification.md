# Verification — Security Remediation (Batch A)

**Status:** Slice 1 complete and verified 2026-12-02. Slices 2–4 not started.
**Plan:** [`plan.md`](./plan.md) · **Frame:** [`frame.md`](./frame.md)

## Slice 1 — applied

All three migrations were applied deliberately through the Supabase MCP on
2026-12-02. The repo filenames keep their authored timestamps; the recorded
remote versions are listed for traceability.

| Repo migration | Remote version | Effect |
|---|---|---|
| `20261202120000_harden_profiles_update.sql` | `20261202174805` | Revokes table-level UPDATE on `public.profiles` from `authenticated` and `anon`; grants UPDATE on `(full_name, avatar_url)` to `authenticated` only. |
| `20261202121000_harden_live_podcast_writes.sql` | `20261202174906` | Adds `public.is_live_podcast(uuid)` (security definer) and replaces the message/participant INSERT policies with sender-bound, live-session checks. |
| `20261202122000_restrict_recordings_storage_read.sql` | `20261202174939` | Adds `public.is_published_recording(text)` and replaces the bucket-wide `recordings` SELECT policy with a published + ended join plus an admin branch. |

Edge function: `livekit-close-room` redeployed as version 8 with
`verify_jwt = true`, now requiring `podcast.livekit_room_name === roomName`.

Config: the `get-recording-url` block and directory were removed, the duplicate
`livekit-egress-ended` block was removed, `livekit-close-room` was added with
`verify_jwt = true`, and `share-redirect` was aligned to the deployed
`verify_jwt = false`.

## Evidence

### A1 — profiles privilege escalation

Column privileges after the migration:

```text
authenticated  UPDATE  avatar_url
authenticated  UPDATE  full_name
```

Table-level UPDATE remains only for `postgres` and `service_role`. Rolled-back
simulation as a real member (`set local role authenticated`, member JWT claims):

| Attempt | Result |
|---|---|
| `update profiles set role = 'admin'` | **DENIED** — `permission denied for table profiles` |
| `update profiles set full_name = full_name` | ALLOWED |
| `update profiles set avatar_url = avatar_url` | ALLOWED |

The client only writes `full_name` (`lib/profile.ts:48`) and `avatar_url`
(`lib/profile.ts:20`), so no app change is required.

### A3 — live chat spoofing

Rolled-back simulation as a member, with one podcast flipped to `live` and one
left `ended` inside the transaction:

| Attempt | Result |
|---|---|
| Message with `sender_id = auth.uid()` into a live session | ALLOWED |
| Message with another member's `sender_id` | **DENIED** — RLS policy |
| Message into an ended session | **DENIED** — RLS policy |
| Participant row with `profile_id = auth.uid()` into a live session | ALLOWED |
| Participant row for another profile | **DENIED** — RLS policy |

The live check goes through `public.is_live_podcast` because a plain subquery on
`live_podcasts` would itself be filtered by that table's RLS, which would reject
a host's messages in a private session.

### A4 — recordings storage read

Member simulation (`set local role authenticated`, member JWT claims), against
827 objects in the `recordings` bucket:

| Check | Result |
|---|---|
| Published + ended object visible | 1 |
| Unpublished object visible | 0 |
| Total visible objects | 170 (matches published + ended rows) |
| `is_published_recording(published)` | true |
| `is_published_recording(unpublished)` | false |

Admin simulation on the same unpublished object: visible (1), so the admin
branch preserves current admin playback and deletion.

### A6 — cross-host room close

`livekit-close-room/index.ts` now selects `host_id, livekit_room_name`, keeps the
host check, and rejects a mismatched room with 403 before `deleteRoom`. The only
caller (`lib/podcast.ts:130`, used by `app/(podcast)/live-podcast-admin.tsx`)
passes the `livekit_room_name` from the same podcast row, so the normal path is
unaffected. Not exercised against a real LiveKit room here because that would
delete a live room; covered by the manual QA row below.

### A9 — config hygiene

- `supabase/functions/get-recording-url/` deleted; no `config.toml` block
  remains; the function was never deployed.
- One `livekit-egress-ended` block (was duplicated).
- `livekit-close-room` present with `verify_jwt = true`.
- `share-redirect` set to `verify_jwt = false`, matching deployment (guests open
  shared links before they have a session).
- The 14 blocks in `config.toml` now match the 14 deployed functions.

## Automated checks

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm test -- --runInBand` | 13 suites, 132 tests, all pass |
| `npm run lint` | 0 errors, 32 pre-existing warnings |

## Manual QA — open

No client bundle changed in Slice 1, but these server-side changes should be
confirmed on device at the next session:

- [ ] Member plays a published recording; an unpublished one is not listed and
      does not play.
- [ ] Admin can still play an unpublished recording.
- [ ] Host ends a live session (the close-room path) without a 403.
- [ ] Member joins a live session and sends a text message.
- [ ] Member profile name/avatar update still saves.

## Notes

- The `anon` table-level UPDATE grant was revoked too even though no anon UPDATE
  policy exists today; the privilege should not be waiting for a future policy.
- `TRUNCATE` remains granted to `anon`/`authenticated` on `public` tables (a
  Supabase default). PostgREST cannot issue `TRUNCATE`, so this is not reachable
  through the API, but it belongs in a future grant-hygiene pass.
- Member-visible recording objects dropped from 827 to 170, matching
  `publish = true` rows on `ended` podcasts. `podcast_recordings` metadata
  policies were not changed.
- Storage policy joins depend on `podcast_recordings.file_path` matching
  `storage.objects.name`; samples were checked before applying and still match.

## Rollback

Each migration carries its rollback SQL in its header comment. To revert Slice 1:

1. Re-grant `update on table public.profiles to authenticated, anon` and revoke
   `update (full_name, avatar_url)`.
2. Drop the two new INSERT policies and recreate
   `"Authenticated users can insert messages"` / `"Authenticated users can join
   sessions"` with `with check (true)`; drop `public.is_live_podcast`.
3. Drop `"Members can read published recordings"`, recreate
   `"Authenticated users can read recordings"` with
   `using (bucket_id = 'recordings')`, and drop
   `public.is_published_recording`.
4. Redeploy `livekit-close-room` without the room-name comparison.
5. Restore the removed `get-recording-url` block and directory from git history
   if it is ever needed (it should not be), and re-add the duplicate config block
   only as part of a deliberate revert.

Rollback of the grants restores the self-promotion hole, so any revert should be
a new, reviewed migration rather than an operational shortcut.
