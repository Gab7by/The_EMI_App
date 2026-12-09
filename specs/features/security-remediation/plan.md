# Plan — Security Remediation (Batch A)

**Status:** Slice 1 applied and verified 2026-12-02. Slice 2 backend half applied
and verified 2026-12-09 (see [`verification.md`](./verification.md)). Slice 2
client/revoke steps and Slice 3 pending. Slice 4 closed 2026-12-09 by deleting
the function instead of authenticating it.

Slice 2 was split on 2026-12-09 because a production build is still running the
old client (see `specs/roadmap.md` → production runtime). Steps that need a new
build before they can land safely are marked **deferred**.

## Approach

Fix the authorization surface at the database first (policies/grants), because
every client and edge function already relies on those checks. Client changes
are limited to the places where a backend change removes a column or a public
URL. Each slice is independently deployable and reversible.

Rejected alternative: doing everything behind new RPCs. That would hide the
policies but leave the same broken grants in place, and it would rewrite the
live-join flow unnecessarily.

## Steps

### Slice 1 — backend-only hardening (approved, no client dependency)

**Done 2026-12-02.** Applied and verified; evidence in `verification.md`.

1. `20261202120000_harden_profiles_update.sql`
   - Revoke table UPDATE on `public.profiles` from `authenticated`.
   - Grant UPDATE only on `(full_name, avatar_url)`.
   - Rollback: drop the column grant, re-grant table UPDATE, drop the optional
     guard trigger.
2. `20261202121000_harden_live_podcast_writes.sql`
   - Replace the messages INSERT policy with
     `sender_id = auth.uid() AND session is live`.
   - Replace the participants INSERT policy with
     `profile_id = auth.uid() AND session is live`.
   - Rollback: restore the previous `with check (true)` policies.
3. `20261202122000_restrict_recordings_storage_read.sql`
   - Replace the bucket-wide SELECT policy with a join to
     `podcast_recordings.file_path` for `publish = true` on an `ended` podcast,
     plus an admin branch.
   - Rollback: restore `bucket_id = 'recordings'` for authenticated.
4. `livekit-close-room`: require `podcast.livekit_room_name === roomName`.
   Redeploy with `verify_jwt = true`.
5. Config hygiene: remove the `get-recording-url` block and directory, remove
   the duplicate `livekit-egress-ended`, add `livekit-close-room`, align
   `share-redirect` with the deployed `verify_jwt = false`.
6. Verify: simulate a member JWT in a transaction (role update denied,
   name/avatar allowed), simulate anon live_podcasts reads, sign a published and
   unpublished recording as a member, and confirm admin access.

### Slice 2 — guest/visibility (needs client first)

Backend half done 2026-12-09. Steps 7 and 9 are deferred: production still runs
the old client, which selects `*`, so an anon revoke of `livekit_room_name`
would break every guest query.

7. **Deferred** — Client: guest podcast query uses an explicit safe column list
   (no `livekit_room_name`), and `PODCAST_SELECT` stops selecting
   `profiles.role`.
8. **Done 2026-12-09.** Migration: split the `live_podcasts` SELECT policy into
   anon (public + listed + live) and authenticated (public + live, plus own host
   rows).
9. **Deferred** — Migration: revoke `livekit_room_name` SELECT from `anon`. Must
   follow step 7 in a published build.
10. **Done 2026-12-09.** `livekit-token`: non-host requires `is_public = true`
    (unlisted allowed); host always allowed. No client change was needed —
    `join.tsx` already surfaces the function's error message.
11. Verify: anon sees listed only and no room name; member sees listed and can
    join an unlisted link; non-host token denied for `is_public = false`.
    Partially done 2026-12-09 for the policy and token rules; the "no room name"
    assertion stays open until step 9.

### Slice 3 — chat images (client + storage)

12. Make `chat-images` private.
13. Storage policies: admin INSERT (unchanged), authenticated SELECT for room
    participants/admins, delete-own for admins.
14. Client: upload returns a path; send stores a path; render resolves a signed
    URL (cached like book URLs).
15. Verify: public URL no longer resolves; member sees a host-sent image;
    member upload is denied; admin upload/send works.

### Slice 4 — reconciler authentication (closed 2026-12-09)

16. ~~Add a `RECONCILE_SECRET` header check.~~ Dropped: the function was retired
    instead. It never ran under cron, no row was stuck, and an unauthenticated
    service-role endpoint was the bigger exposure.
17. The cron job was already removed on 2026-12-07.
18. Verify: the deployed endpoint now returns 410 and does no work; the repo
    source and `config.toml` block are gone; recovery is the SQL runbook in
    `specs/features/recording-reliability/INDEX.md`.

## Gates

- Slice 1: approved 2026-12-02.
- Slice 2: approved 2026-12-09 for the backend half only (steps 8 and 10).
  Steps 7 and 9 wait for a published build.
- Slice 3: confirm signed-URL rendering on the existing chat image path, and do
  not flip the bucket until a build that stores paths is live.
- Slice 4: closed 2026-12-09 — function retired, no secret to deploy.
- Stop before any step that would change observed guest behavior beyond the
  frame.

## File allowlist

- `supabase/migrations/2026120212*.sql`, `supabase/migrations/20261209*.sql`
- `supabase/functions/livekit-close-room/index.ts`
- `supabase/functions/livekit-token/index.ts` (Slice 2)
- `supabase/functions/livekit-reconcile-recordings/` (removal, Slice 4)
- `supabase/config.toml`
- `supabase/functions/get-recording-url/` (removal)
- `app/(tabs)/podcast.tsx`, `constants/podcast.ts`, `lib/podcast.ts` (Slice 2)
- `app/(podcast)/join.tsx` (Slice 2)
- `lib/storage.ts`, `hooks/useRoomChat.ts`, `components/podcast/livePodcastShared.tsx` (Slice 3)
- `specs/features/security-remediation/*`, `specs/roadmap.md`

## Verification

- `npm run typecheck`, `npm test -- --runInBand`, `npm run lint` after client
  changes.
- SQL role simulation in a rolled-back transaction for each policy change.
- Live read-only queries after applying migrations.
- Guest/member/admin manual QA rows for playback, live join, and chat.

## Risks and rollback

- Each migration carries its rollback SQL in a comment and can be reverted by a
  new migration.
- Publish the client update before revoking anon columns.
- Keep the old storage policy text in the migration for exact restore.
- If reconciliation misses a run, it is idempotent and heals on the next run;
  the secret change is deployed together with the cron update.
