# Frame — Security Remediation (Batch A: access control)

**Status:** Approved (2026-12-02) — Slice 1 in progress.
**Roadmap phase:** Cross-cutting hardening (Phase 12).

## Problem

A read-only audit of the whole project (2026-12-02), re-checked against the live
Supabase project (`pg_policies`, `storage.buckets`, deployed functions), found
access-control gaps that let a signed-in member escalate to admin, spoof live
chat rows, read unpublished media, and let a guest read LiveKit room names.
The live project differs from the repo in several places because some policies
were never committed as migrations.

Confirmed live (not just repo):

1. **Profiles self-promotion (critical).** `profiles` UPDATE allows the owner to
   update any column, and no trigger guards `role`. Any member can
   `PATCH profiles {role:'admin'}` and pass every admin RLS/edge check.
2. **Live chat spoofing (high).** `live_podcast_messages` and
   `live_podcast_participants` INSERT use `with check (true)`: any authenticated
   user can insert with another user's id and into any session.
3. **Recordings storage read (high).** The `recordings` storage SELECT policy is
   `bucket_id = 'recordings'` for every authenticated user, so any member can
   sign any object path, including unpublished/in-progress recordings.
4. **Guest room-name exposure (high).** The anon `live_podcasts` SELECT policy
   exposes every column, including `livekit_room_name`, and ignores
   `is_unlisted`.
5. **Unauthenticated reconciler (high).** `livekit-reconcile-recordings` is
   deployed with `verify_jwt = false` and does service-role writes.
6. **Cross-host room close (medium-high).** `livekit-close-room` checks host
   ownership of the supplied `podcastId` but not that the supplied `roomName` is
   that podcast's room.
7. **Token ignores visibility (medium).** `livekit-token` issues non-host tokens
   for any live room regardless of `is_public`.
8. **Chat images public (medium).** The `chat-images` bucket is public; images
   are served through `getPublicUrl`.
9. **Hygiene.** Stale `get-recording-url` in `config.toml` (not deployed),
   duplicate `livekit-egress-ended` block, missing `livekit-close-room` entry,
   `share-redirect` config drift.

## Decisions (user, 2026-12-02)

- **Unlisted** is public-but-not-listed: access is governed by `is_public`;
  `is_unlisted` only hides it from the client feed. Guests must not read
  unlisted rows or any room name; members may join by link.
- **Chat images:** admins may send, members may read, members may not send. The
  bucket becomes private; display moves to signed URLs.

## Outcome

- Only admins can change `profiles.role`.
- Chat rows are bound to the authenticated sender and a live session.
- Recording objects are readable only for published, ended sessions (plus
  admins).
- Guests cannot read unlisted live sessions or any `livekit_room_name`.
- Every service function that writes is authenticated, and every room action is
  bound to the podcast's room.
- Chat images are private and remain usable by admins and room members.
- Config matches the deployed functions.

## Scope

- New timestamped migrations for policies/grants.
- Edge-function changes for `livekit-close-room`, `livekit-token`,
  `livekit-reconcile-recordings` (secret), and removal of `get-recording-url`.
- Client changes only where the backend change requires them: guest podcast
  column list, chat-image signed URLs, and the token/join visibility rule.
- Documentation: this triad, `specs/roadmap.md`.

## Out of scope

- Batch B (live-channel signal trust, connect error states, host-leave-with-
  session-live, egress rotation, listener cleanup).
- Batch C (library/data logic: pagination/search, load-failure states, home
  cache refresh, testimony/delete ordering).
- Recording rotation, the 3-hour egress cap, and any schema column changes
  beyond policies/grants.

## Constraints

- Guests keep browsing public content; they still cannot play recordings, join
  a room, obtain a token, or write.
- No anonymous INSERT/UPDATE/DELETE policy may be introduced.
- `recordings` stays private; `books` stays private.
- Never edit an applied migration. Every migration has a rollback note.
- Do not change auth behavior or user data.
- Client changes ship before any grant revocation that older app bundles
  depend on (anon `profiles.role`, anon `livekit_room_name`).

## Evidence

- Live `pg_policies` and `storage.buckets` queried 2026-12-02 (read-only).
- `list_edge_functions` confirms `get-recording-url` is absent,
  `livekit-reconcile-recordings` has `verify_jwt=false`, and
  `livekit-close-room` has `verify_jwt=true`.
- Audit findings recorded in the five-agent audit summary and the two defect
  write-ups already committed.

## Success criteria

- A member JWT cannot update `profiles.role`; it can still update name/avatar.
- A member cannot insert a chat message/participant row for another user or a
  non-live session.
- A member can sign a published, ended recording and cannot sign an unpublished
  one; an admin can sign both.
- An anon JWT cannot read an unlisted session or `livekit_room_name`.
- A guest cannot call `livekit-reconcile-recordings` successfully.
- A host cannot close a room they do not own the podcast/room for.
- A non-host cannot get a token for `is_public = false`.
- Chat images are not reachable by public URL and still render for members.

## Risks and open questions

- Storage policy joins can silently break playback if `file_path` and object
  names diverge (verified: they match today).
- Revoking anon column SELECT breaks old guest bundles until the client ships
  the explicit column list (Slice 2 ordering).
- The reconciler secret must be deployed with the cron change in the same step
  (Slice 4), or reconciliation stops.
- Strict "link-only" unlisted access for members is not expressible in row-level
  RLS; the pragmatic model (feed hides it, guests blocked, members with the link
  can read it) is accepted for now.
