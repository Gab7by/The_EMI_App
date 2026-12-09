# LiveKit And Recording Rules

Applies to live audio rooms, tokens, speaker permissions, recording egress,
recording rows, playback, and recording cleanup. Read
`specs/tech-stack.md` section 8 for the current architecture.

## Live Audio

- The host publishes audio; members subscribe.
- Members request to speak. The host grants, revokes, or mutes.
- The grant function enforces a guest-speaker cap of 10.
- The host token is issued only when `profiles.id` matches
  `live_podcasts.host_id`.
- Room tokens have a 4-hour TTL. A session longer than that needs a new token.
- The room must be `status = 'live'` and the room name must match the podcast
  before a token or host action is allowed.
- Android audio prefers Bluetooth, then headset, then speaker. Do not change
  the audio mode without testing media volume, Bluetooth output, and the
  Bluetooth-mic fallback.
- The foreground service keeps audio alive outside the app. Test it by
  backgrounding and locking the device during a session.

## Recording Lifecycle

1. The host starts recording from the admin screen.
2. `livekit-start-recording` checks the admin role.
3. If a `status = 'recording'` row already exists for the podcast, it returns
   that egress instead of starting a second one.
4. Otherwise it starts a room-composite, audio-only OGG egress to the private
   `recordings` bucket.
5. It inserts a `podcast_recordings` row with `egress_id`, `file_path`, and
   `status = 'recording'`.
6. `livekit-stop-recording` calls LiveKit `stopEgress`, then updates the row to
   `completed` with `ended_at`.

`podcast_recordings.status` is `recording`, `completed`, or `failed`.
`publish` defaults to `false`.

## Egress Limits And Terminal States

- LiveKit file-output egress has a **3-hour cap**.
- Reaching the cap produces terminal status `EGRESS_LIMIT_REACHED`.
- `StopEgress` on a terminal egress returns an error such as
  `egress with status EGRESS_LIMIT_REACHED cannot be stopped`.
- Treat terminal statuses as final. Do not return 502 merely because LiveKit
  says the egress already ended.
- Do not rely on the client `stopEgress` error as the trigger for cleanup. It
  is observed too late, and it fails if the host app is gone.

## Webhook Requirements

A future `egress_ended` webhook must:

- deploy with `verify_jwt = false`;
- validate the LiveKit signature with `WebhookReceiver`;
- use a service-role Supabase client;
- receive the same LiveKit and S3 environment variables as the start
  function;
- be idempotent for repeated deliveries;
- handle `egressInfo.status`, `egressId`, `roomName`, `startedAt`, `endedAt`,
  `error`, and `errorCode`;
- update the matching `podcast_recordings` row and never create duplicates.

An unauthenticated webhook without signature validation is not acceptable.

## Multi-Part Recordings

- A long session may need more than one recording segment.
- Do **not** create a second `live_podcasts` row. `livekit_room_name` is unique,
  and duplicating it breaks live status, chat, participants, and room lookup.
- Insert another `podcast_recordings` row with the same `podcast_id`, the new
  `egress_id`, a new `file_path`, and the next `part_number`.
- A unique index on `egress_id` prevents duplicate webhook inserts.
- The library should distinguish parts by `part_number` or a label plus time.
  `formatRecordingDate()` alone shows only the date and makes parts look
  identical.
- The final part should only appear in the library after the podcast is
  `ended` and the recording is `completed`.

## Rotation Principles

Automatic rotation is an **open decision** in `specs/roadmap.md`. Do not
implement it until the decision is made.

If webhook-driven rotation is chosen:

- trigger only on a terminal status that warrants a new part;
- check that the host is still present before starting a new egress;
- reuse a shared egress-start helper, not the public start function;
- allocate the next `part_number` atomically;
- stop all active recordings when the session ends;
- handle the race where the old row is still `recording` when the new part is
  inserted;
- make repeated webhooks safe.

Rejected alternatives are documented in the roadmap: stop at the cap, app-side
timer, and HLS. HLS has a 12-hour limit but requires auth, download, and
playback rework.

## Stopping Recordings

At session end, stop **every** active recording for the podcast, not only the
first row or the original egress ID. The app may only know the original ID
after a rotation.

`livekit-stop-recording` must:

- accept a missing or stale egress ID;
- find all `status = 'recording'` rows for the podcast;
- treat already-ended egresses as success;
- update the rows to `completed` or `failed`;
- write `ended_at` and `duration_seconds` when possible;
- require an admin or the session host;
- return a clear result instead of a 502 for a terminal egress.

## Playback

- `getRecordings` returns only completed rows whose podcast is `ended`.
- Non-admins also require `publish = true`.
- Signed-in playback uses a 24-hour storage signed URL.
- Guests see metadata with a lock overlay and "Join to Listen". They must not
  receive a signed URL or a stream token.
- `get-recording-url` is stale. Do not re-enable it without a security
  decision and an approved frame.
- Downloads use the local cache when available and should not block playback on
  the background cache warm.

## Testing Checklist

- Start recording with no active row.
- Start again while active; confirm the same egress is returned.
- Stop from the admin screen; confirm `completed` and `ended_at`.
- Simulate `EGRESS_LIMIT_REACHED`; confirm the row does not stay `recording`.
- Kill the host app during a session; confirm the room and recording finalize.
  If a webhook is missed, the row stays `recording` and needs the SQL recovery
  in `specs/features/recording-reliability/INDEX.md`.
- End the session; confirm every active recording stops.
- Rotate to a second part; confirm two rows, distinct parts, one podcast.
- Re-deliver the same webhook; confirm no duplicate row.
- Guest playback is blocked; member playback works; admin sees unpublished
  rows.
- Background audio and Bluetooth routing still work.

## Current Gaps

- `livekit-reconcile-recordings` was retired on 2026-12-09. Its cron never ran,
  no row was stuck, and it was deployed without authentication, so a missed
  `egress_ended` webhook is now recovered by hand (see
  `specs/features/recording-reliability/INDEX.md` → "Runbook"). Do not recreate
  an unauthenticated reconciliation function.
- `livekit-stop-recording` has no admin/host authorization (MF-3).
- `livekit-start-recording` checks admin but not whether the caller hosts that
  specific podcast.
- Rotation also needs: a shared egress-start helper used by the webhook and the
  admin start function, and a caller-side stop when the session ends
  (`livekit-stop-recording` is the stop path).
- 96 older `completed` rows (all from before 27 Nov 2026) have no `ended_at`,
  and 80 of them have no `duration_seconds`. Playback tolerates a null duration;
  do not invent one from a session end the file cannot hold.

## Related Documents

- `specs/tech-stack.md` — function inventory and recording architecture.
- `specs/roadmap.md` — Phase 10 and the rotation decision.
- `.agents/rules/database-and-rls.md` — recording table and storage policies.
- `.agents/rules/testing-and-release.md` — device QA.
