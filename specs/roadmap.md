# Roadmap

This roadmap records what the project has already shipped, what is in progress,
and what comes next. It is based on the repository, the commit history through
2026-10-22, and the decisions made during the guest-access, security, and
production-readiness work.

Status legend:

- **Done** — shipped and observable in the current codebase.
- **In progress** — partially shipped or awaiting commit/verification.
- **Planned** — agreed direction, not yet implemented.
- **Open decision** — direction not chosen; do not implement until decided.

## At A Glance

| Phase | Theme | Status | Window |
|---|---|---|---|
| 0 | Foundation and design system | Done | 2026-04-07 → 2026-04-15 |
| 1 | Authentication and profiles | Done | 2026-04-12 → 2026-05-15 |
| 2 | Live podcast hosting | Done | 2026-04-15 → 2026-06-24 |
| 3 | Live audio, music, and background playback | Done | 2026-05-09 → 2026-09-01 |
| 4 | Recordings and library | Done | 2026-05-08 → 2026-08-31 |
| 5 | Community and content | Done | 2026-08-25 → 2026-09-30 |
| 6 | Discipleship | Done | 2026-09-19 → 2026-09-26 |
| 7 | Guest access | Done | 2026-10-13 → 2026-10-22 |
| 8 | Security and data hygiene | In progress | 2026-10-18 → current |
| 9 | Spec-driven foundation and quality | In progress | Current |
| 10 | Recording reliability | Planned | Next |
| 11 | Data and storage cleanup | Planned | After Phase 10 |
| 12 | Session-aware host routing | Planned | After Phase 10 |
| 13 | Production release | Planned | Final |

---

## Completed Phases

### Phase 0 — Foundation And Design System

**Status:** Done
**Window:** 2026-04-07 → 2026-04-15

**Scope**

- Expo project initialization, TypeScript, and the reset script.
- NativeWind and Tailwind setup, color tokens, and global styles.
- Auth route group and welcome/login/signup shell.
- Reusable text, button, gradient button, and SVG support.
- Custom tab bar and initial Home/Podcast layout.

**Evidence**

- `e383349` initialize project with package.json, reset script, and TypeScript.
- `a16f8ad` set up NativeWind and clean up the project.
- `280712b` add colors.
- `079df9a` configure React Native Reusables and add text/button components.
- `2718402` add SVG support and transformer.
- `78c57d4` linear-gradient button and login divider.
- `9089b26` auth directory layout.
- `08dead8`, `d9f766c` profile bar, live card, and host icon shell.

**Exit criteria met**

- App runs with the design system and auth shell.
- Tabs and initial screens are navigable.
- Shared UI primitives exist for later features.

**Carry-over**

- The default Expo README was never replaced.
- Node version is not pinned.

### Phase 1 — Authentication And Profiles

**Status:** Done
**Window:** 2026-04-12 → 2026-05-15

**Scope**

- Supabase email/password authentication.
- SecureStore session persistence.
- Login, signup, and forgot-password flows.
- Auth store and profile fetching.
- `profiles.role` with member/admin access.
- Profile entry, profile modal, and account editing.

**Evidence**

- `555bf27` authentication store and login integration.
- `defaa7d` Supabase SDK and SecureStore integration.
- `7b1c34f` Supabase authentication and loading states.
- `f06b38c` profile management and role-based access.
- `ecc4bda` profile entry screen and category components.
- `fedeeb6`, `ac912b1` profile modal and icon updates.
- `e757b09` accounts page and profile-driven icons.

**Exit criteria met**

- A user can sign up, sign in, reset a password, and persist a session.
- A profile row drives name, avatar, and role.
- Admin-only screens can branch on `role`.

**Carry-over**

- Profile credentials were later moved toward environment configuration; the
  Supabase URL and publishable key are still hardcoded in `lib/supabase.ts`.

### Phase 2 — Live Podcast Hosting

**Status:** Done
**Window:** 2026-04-15 → 2026-06-24

**Scope**

- Podcast tab, live-session cards, and session-creation modals.
- Supabase-backed live sessions with `is_public`, `is_unlisted`, playlist,
  title, cover image, and a unique LiveKit room name.
- LiveKit room integration with separate admin and member screens.
- Chat, hand raising, participant counts, and speaker management.
- Room closing and session-end routing.

**Evidence**

- `5ab847c`, `77d276a` podcast screen and live-session state.
- `ca17abd`, `00ef072` LiveKit setup and real-time audio.
- `0e41a93`, `664e6b5` token generation and chat handling.
- `03e7446`, `a04060b` chat and hand signals.
- `50b616a`, `a987080` grant/revoke speaker functions.
- `3c4ed81` participant management.
- `f9773a9`, `1b4a9dd` session end and room closing.

**Exit criteria met**

- An admin can create and host a live session.
- A member can join, listen, chat, and request to speak.
- The host can manage participants and close the room.

**Carry-over**

- Routing is still "is an admin" rather than "host of this session."
- `livekit-stop-recording` later lacked an admin/host check.

### Phase 3 — Live Audio, Music, And Background Playback

**Status:** Done
**Window:** 2026-05-09 → 2026-09-01

**Scope**

- Background music service and music-bot edge functions.
- Foreground service so audio continues outside the app.
- Android audio routing, Bluetooth output, and communication-mode fallback.
- Music pause/resume, volume, ducking, and track management.
- Speaker self-mute, self-revoke, host mute, and host revoke.
- Race-condition fixes when moving audio between rooms.

**Evidence**

- `d46397c`, `f1bb783` background music service and bot setup.
- `1dc3137` foreground service.
- `57b50a9` pause/resume/volume and love-burst interaction.
- `d95743c` media audio mode for Bluetooth.
- `15e5379` room audio race-condition fix.
- `b38724e` self-mute/self-revoke and host controls.
- `d9dcc27`, `8167561` music ducking and Bluetooth fixes.
- `9d9169c` music bitrate.
- `741dcae`, `08b4883`, `1dae31b` music warming, sheet, and settings.
- `6624d0e`, `c6e694c` participant and speaking-indicator updates.

**Exit criteria met**

- Audio continues in the background.
- Bluetooth and media-volume behavior are deliberate.
- The host can control music and speaker permissions.

**Carry-over**

- Audio behavior still needs a full device matrix before release.

### Phase 4 — Recordings And Library

**Status:** Done
**Window:** 2026-05-08 → 2026-08-31

**Scope**

- Start/stop recording through LiveKit room-composite egress.
- `podcast_recordings` rows with egress ID, file path, status, and publish.
- Library list, playback, progress, scrubbing, playback rate, and queue.
- Downloads and save-to-device.
- Cover images, playlist filters, publish toggle, and admin delete.
- Member disclaimer modal.

**Evidence**

- `72dedfd` recording start/stop.
- `c449bac` recording error fixes.
- `7b0690a` library playback and progress bar.
- `048523f` member disclaimer and publish toggle.
- `1e38381` playlist filtering and player enhancements.
- `20ebe6e`, `b513e59` recording item and player refinements.
- `ea2a56a` download progress.
- `6e68874` cover image support.
- `2f75ba3` scrubbing.
- `619f657` large-heap support for recording downloads.

**Exit criteria met**

- A host can record a session and see a library entry.
- A member can play and download published recordings.
- An admin can publish or delete recordings.

**Carry-over**

- Recording finalization is not reliable at the 3-hour egress cap.
- No `duration_seconds` writer, webhook, or reconciliation.
- Guest playback was later disabled; the library shows a lock overlay.

### Phase 5 — Community And Content

**Status:** Done
**Window:** 2026-08-25 → 2026-09-30

**Scope**

- Testimonies list, detail, add, delete, images, and comments.
- Featured teaching with scripture, devotional, prayer, and declaration.
- Admin-managed featured teaching and home slider.
- Bible navigation shared from host to members.
- Giving screen, payment modal, and external payment link.
- Share links and social/contact sections.
- Link messages in live chat.

**Evidence**

- `832f90f`, `102a5d9`, `980b6cb` testimonies feature and cards.
- `b16df7b` testimony comments.
- `0d963f3` testimony delete and image cleanup.
- `a6d657b`, `113798a` featured teaching structure and admin editing.
- `88dcce4` admin-managed home slider.
- `9400cd3`, `4e71601`, `36d6ca1` Bible data and live navigation.
- `7f1c2bd` giving payment modal.
- `24d1d72`, `257fe6e` share feature.
- `1ef946e` slider slots on the podcast screen.
- `4184661` link messages in chat.

**Exit criteria met**

- Members can read and contribute testimonies.
- The home screen has managed teaching and slider content.
- Hosts can share Bible passages.
- Giving and sharing have working entry points.

**Carry-over**

- Testimonies have no moderation/approval flag; all rows are public.
- Share App and Legal entries still show placeholder behavior.
- Profiles remain fully readable to anonymous users.

### Phase 6 — Discipleship

**Status:** Done
**Window:** 2026-09-19 → 2026-09-26

**Scope**

- Learning-path cards and detail screens.
- School of Spiritual Foundation curriculum.
- Sonship submission screen.
- Discipleship constants and navigation.

**Evidence**

- `1443e1a` learning-path detail and constants.
- `b513e59` learning-path card and screen refinements.
- 2026-09-19 School of Spiritual Foundation screen.
- 2026-09-26 Sonship submission screen.

**Exit criteria met**

- Members can browse learning paths and open a path detail.
- The School of Spiritual Foundation and Sonship flows exist.

**Carry-over**

- Guests see locked paths without a "Join to unlock" prompt.
- Some paths remain locked with no eligibility explanation.

### Phase 7 — Guest Access

**Status:** Done
**Window:** 2026-10-13 → 2026-10-22

**Scope**

- Guest auth state and SecureStore persistence.
- Guest route access for tabs while keeping auth screens reachable.
- Anonymous read access for Home, Library metadata, Giving, Discipleship,
  testimonies, comments, and images.
- Guest profile icon, reduced profile page, guest live cards, and join prompts.
- Comment posting blocked for guests.
- `get_home_data()` RPC for a single home fetch.

**Evidence**

- `8519896` guest session handling and routing.
- `c6d3e7d` guest public-data access and signed URL function.
- `73b5e44` guest UI and join prompts.
- `2092462` guest tab access and navigation.
- `7467505` guest profile screens and join navigation.
- `76aab3e` join prompts and comment restriction.
- `98984ac` guest redirect and auth-state handling.
- `84410e0` home data fetching and guest navigation.
- Migrations:
  - `20261018120000_guest_read_access_public_tables.sql`
  - `20261018120001_guest_read_access_podcast_recordings.sql`
  - `20261019120000_fix_recordings_guest_policy.sql`

**Exit criteria met**

- A guest can skip the welcome page, browse every tab, and see public content.
- A guest cannot join a live room or obtain a stream token.
- The guest profile and join prompts are distinct from the signed-in versions.

**Carry-over**

- Guest recording playback was briefly implemented through
  `get-recording-url`, then removed from deployment. The current intended
  behavior is metadata plus a lock overlay, not playback.
- The repo still contains the stale `get-recording-url` function and config.
- The recorded `live_podcasts` guest policy does not enforce `is_unlisted`.
- Five guest-problem items remain in
  `specs/features/guest-ui-and-join-prompts/guest-problems.md`.

**Feature specs**

- `specs/features/guest-session-routing/`
- `specs/features/guest-data-access/`
- `specs/features/guest-ui-and-join-prompts/`

---

## In Progress

### Phase 8 — Security And Data Hygiene

**Status:** In progress
**Started:** 2026-10-18

**Scope**

- Audit and narrow guest read access.
- Remove anonymous write policies from storage and database.
- Restore admin recording access and admin storage delete.
- Replace client-side chat cleanup with a database trigger.
- Remove the deployed `get-recording-url` function.
- Remove debug logging from recording, teaching, slider, testimony, auth,
  library, podcast, and chat code.
- Document the RLS and storage model.

**Completed work**

- Guest read policies for public content are in place.
- Storage and database write policies were migrated to authenticated/admin
  roles; no public INSERT/UPDATE/DELETE policy remains.
- `20261026120000_restore_admin_recording_access.sql` restores admin read and
  storage delete.
- `20261026121000_enforce_live_podcast_message_cleanup.sql` adds the
  live-chat cleanup trigger and the chat lookup index.
- `get-recording-url` was deleted from the deployed edge functions.
- Logging cleanup is complete for the main app paths.

**Still open**

- Commit the two Oct 26 migrations.
- Remove or archive the stale `get-recording-url` code and `config.toml` entry.
- Confirm the live `live_podcasts` policy enforces `is_unlisted`.
- Decide what to do with the stale moderator/approval gaps in
  `specs/features/guest-data-access/future-decisions.md`.
- Complete the final security verification against the live project.

**Exit criteria**

- Every table used by the app has RLS enabled.
- Anonymous SELECT exists only on the approved public list.
- No anonymous write policy exists anywhere.
- `recordings` is authenticated-read and admin-delete only.
- The repo's declared edge functions match the deployed functions.
- Policy verification is recorded in `specs/tech-stack.md` or a feature
  verification record.

### Phase 9 — Spec-Driven Foundation And Quality

**Status:** In progress
**Started:** 2026-11-22

**Scope**

- Create `specs/mission.md`, `specs/tech-stack.md`, and this roadmap.
- Migrate the historical `tasks/` specs into `specs/features/`.
- Add the feature triad template and definition of done.
- Add the lean root `AGENTS.md` and detailed `.agents/rules/` files.
- Establish the Jest + React Native Testing Library baseline.
- Add `typecheck`, `test`, and `test:watch` scripts.

**Completed work**

- `specs/mission.md`, `specs/tech-stack.md`, and `specs/roadmap.md` exist.
- Historical task specs are migrated.
- `AGENTS.md` and the `.agents/rules/` files exist.
- `npx tsc --noEmit` passes after correcting three type-definition drifts:
  chat `link_url`/`link_label` fields, the missing `Platform` import in the
  shared podcast component, and the `clearAuth(force)` signature.
- Jest 29, `jest-expo` 54, and React Native Testing Library 13 are installed
  and configured in `jest.config.js` with the `@/` alias.
- `npm test`, `npm run typecheck`, and `npm run lint` are wired and pass.
- Four unit suites cover formatters, playlist colors, auth schemas, and the
  auth store state machine (23 tests). See
  `specs/features/testing-baseline/verification.md`.
- A latent bug was fixed: the store's `isGuest` getter went stale after the
  first Zustand update. The unused field was removed and the docs now use the
  `authStatus === 'guest'` selector.

**Still open**

- Add component and route tests for `RecordingItem`, guest live cards, profile
  variants, and route guards.
- Add RLS and edge-function contract tests.
- Add a CI workflow or an explicit pre-release local check.
- Run the full manual QA matrix.

**Exit criteria**

- A new feature can start from the template without inventing structure.
- `npm test`, `npm run typecheck`, and `npm run lint` pass.
- `AGENTS.md` links resolve.
- The roadmap and feature verification records are current.

---

## Planned Phases

### Phase 10 — Recording Reliability

**Status:** Planned
**Depends on:** Phase 8 security fixes, Phase 9 test baseline

**Problem**

LiveKit file-output egress stops at three hours with terminal status
`EGRESS_LIMIT_REACHED`. The current stop function does not recognize that
status, returns 502 before updating the row, and leaves `recording` rows that
never complete. There is no webhook, reconciliation job, or duration writer.

**Scope**

- Add an `egress_ended` webhook with `verify_jwt = false` and LiveKit
  `WebhookReceiver` signature validation.
- Handle terminal statuses, including `EGRESS_LIMIT_REACHED`, without returning
  502.
- Add a shared egress-start helper used by both the start function and any
  rotation path.
- At session end, stop every active recording for the podcast, not only the
  first egress ID.
- Add a unique index on `egress_id`.
- Add `part_number` or an equivalent label for multi-part sessions.
- Add a reconciliation path for rows that remain `recording` after a terminal
  egress.
- Write `duration_seconds` when a recording completes.
- Add admin/host authorization to `livekit-stop-recording`.

**Why a second `live_podcasts` row is rejected**

`live_podcasts.livekit_room_name` is unique. A second row for the same room
would break live status, chat, participants, and room lookup. A new recording
part is a new `podcast_recordings` row with the same `podcast_id`.

**Exit criteria**

- A three-hour cap produces a completed or failed row, never a stuck
  `recording` row.
- Every terminal egress status is persisted with a diagnosable reason.
- Session end stops all active recordings for the podcast.
- Multiple parts are distinguishable in the library.
- Repeated webhook deliveries are idempotent.
- Tests cover start, stop, cap, session end, and rotation.

**Open decision**

See "Open Decisions — Recording Rotation" below. Do not implement automatic
rotation until that decision is made.

### Phase 11 — Data And Storage Cleanup

**Status:** Planned
**Depends on:** Phase 10 for recording rows; can run partially before it

**Known cleanup items**

- Five stuck Oct 26–30 `podcast_recordings` rows with valid ~173–175 MB OGG
  files but `status = 'recording'` and no completion.
- Four older stuck `recording` rows.
- Four published rows whose files are missing from storage.
- 175 orphaned storage files, approximately 566 MB.
- 4,246 stale `live_podcast_messages` rows from before the cleanup trigger.
- Stale `get-recording-url` function code and `supabase/config.toml` entry.
- `music-bot-status/` empty directory.
- Default Expo `README.md`.

**Scope**

- Reconcile recording rows with actual egress and storage state.
- Repair or delete rows that can never complete.
- Remove or re-link published rows with missing files.
- Remove orphaned storage files after a documented review.
- Purge stale chat only after confirming the trigger and retention rule.
- Align `supabase/config.toml` with the deployed function set.
- Record every destructive action and its recovery path.

**Exit criteria**

- No `recording` row is older than the maximum egress duration without a
  documented reason.
- No published row points to a missing file.
- Orphan storage is below an agreed threshold and the remaining files are
  documented.
- The function config matches deployment.
- The cleanup is recorded in a verification document.

### Phase 12 — Session-Aware Host Routing

**Status:** Planned
**Source:** `TEACHING_SESSION_CHANGES.md`

**Problem**

`components/podcast/livestreamCard.tsx` sends anyone with
`profile.role === "admin"` to the admin host screen. `app/(podcast)/_layout.tsx`
enforces the same coarse check. An admin who is not hosting a given session
sees host controls they should not have.

**Scope**

- Route by `profile.id === hostId` for the specific session, not by admin role
  alone.
- All admins can still create their own sessions.
- Non-host admins join as members.
- The backend remains authoritative: `livekit-token`, close-room, and speaker
  functions already check host ownership; keep that behavior.
- Add route and component tests for guest, member, non-host admin, and host.

**Exit criteria**

- Only the host of the session sees host controls.
- A non-host admin can still create a new session and host that one.
- No backend authorization is weakened.
- Deep links to the admin screen are rejected for non-hosts.

### Phase 13 — Production Release

**Status:** Planned
**Depends on:** Phases 8–12

**Scope**

- Complete the Jest/RNTL suite and CI checks.
- Run the full manual QA matrix on Android and iOS.
- Verify Supabase policies and edge-function deployment settings.
- Resolve all recording and cleanup blockers.
- Build with EAS `production` (and `production-apk` if needed).
- Submit to the stores.
- Verify the production OTA channel and rollback path.
- Record known gaps and post-release monitoring.

**Exit criteria**

- Tests, typecheck, and lint pass.
- Manual QA is complete with evidence.
- Production build is smoke-tested.
- Store submission is complete or explicitly deferred with a reason.
- The roadmap reflects the released state.

---

## Open Decisions

### Recording Rotation

**Status:** Deferred on 2026-11-22. Decide before implementing Phase 10.

The three-hour file-output egress cap means a long session needs more than one
recording segment. The options discussed:

1. **Webhook-driven rotation.** On `egress_ended` with
   `EGRESS_LIMIT_REACHED`, start a new egress for the same room and podcast,
   insert another `podcast_recordings` row with the next `part_number`, and
   guard on host presence. Pros: survives a backgrounded or killed host app;
   cons: webhook deployment, race handling, and idempotency work.
2. **Stop at the cap, no rotation.** Mark the segment completed or failed and
   do not start another. Simpler, but the remainder of the session is lost.
3. **App-side timer rotation.** Start the next egress before three hours from
   the admin screen. Avoids webhook complexity, but fails if the app is
   backgrounded, killed, or loses network.
4. **HLS.** HLS segments/streams have a 12-hour limit, but require auth,
   download, and playback rework. Explored and not chosen.

Recommended for evaluation: option 1, because it is the only option that does
not depend on the host client staying alive. It still needs a host-presence
guard, a shared start helper, and idempotent webhook handling.

### Other Open Questions

- Should testimonies gain an `is_approved` moderation flag?
- Should anonymous testimony reads join a narrow `public_profiles` view instead
  of the fully readable `profiles` table?
- Should unlisted live sessions be enforced in the `live_podcasts` RLS policy?
- Should the Supabase URL and publishable key move to Expo environment
  configuration?
- Should the app add push notifications for live sessions? Not discussed; not
  scheduled.

---

## Backlog Candidates

These are known gaps, not committed phases. Pull one into a feature frame when
it is prioritized.

- Guest "Join to unlock" prompt on locked discipleship paths.
- Guest giving prompt for tracking or recurring giving.
- Real Share App and Legal screens instead of placeholder alerts.
- Guest deep-link error handling for live rooms.
- A brief join redirect toast.
- Testimony moderation and approval workflow.
- `public_profiles` view for anonymous joins.
- Replace the default Expo README.
- Pin the Node version and add a CI workflow.
- Move Supabase client configuration to environment variables.

## How To Update This Roadmap

- Mark a phase **Done** only when its exit criteria are met and a verification
  record exists.
- Add a new phase only with a clear problem, scope, and exit criteria.
- Keep completed phases in place; do not rewrite history when behavior is
  later superseded. Add a carry-over or superseding note instead.
- Link each phase to its feature specs under `specs/features/`.
- Keep the "At a Glance" table and the detailed sections consistent.
