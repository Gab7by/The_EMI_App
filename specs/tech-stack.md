# Tech Stack And Engineering Standards

This document is the reference for the tools, architecture, backend, security,
testing, packaging, and delivery rules used by The Menorah. It is current as of
2026-11-22.

When this document and the code disagree, treat the code as the current
reality and update this document with the change. When the code and the
backend disagree, treat the backend as the source of truth and record the
difference.

Related documents:

- `specs/mission.md` — why the product exists.
- `specs/roadmap.md` — completed phases, current work, and future phases.
- `specs/features/README.md` — the feature triad and definition of done.
- `.agents/rules/` — detailed rules for database, auth, LiveKit, UI, testing,
  and release work.

---

## 1. Platform And Language

| Area | Choice |
|---|---|
| Mobile runtime | Expo SDK `~54.0.33` |
| React Native | `0.81.5` |
| React | `19.1.0` |
| Language | TypeScript `~5.9.2`, `strict: true` |
| Path alias | `@/*` maps to the repository root |
| Architecture | New Architecture enabled (`newArchEnabled: true`) |
| Experiments | React Compiler and typed routes enabled |
| Package manager | npm; `.npmrc` sets `legacy-peer-deps=true` |
| Native patching | `patch-package` runs on `postinstall`; patches live in `patches/` |
| Linting | ESLint 9 with `eslint-config-expo`; `npm run lint` |
| Formatting | Prettier with `prettier-plugin-tailwindcss`; no format script yet |
| Type checking | `tsc --noEmit`; `supabase/functions/**` is excluded from the root config |
| Node version | Not pinned in the repository; use an Expo SDK 54-compatible LTS |

The repository is mobile-first. Web output exists (`web.output: "static"`) but
is not the primary product.

## 2. App Framework And Navigation

The app uses Expo Router `~6.0.23` with file-based routes under `app/`.

### Route groups

| Group | Screens | Access |
|---|---|---|
| `(auth)` | welcome (`index`), login, signup, forgot-password | Anyone not signed in, including guests |
| `(tabs)` | Home, Library, Discipleship, Giving, Podcast | Signed-in users and guests |
| `(podcast)` | live member room, live admin room, join | Members and hosts; admin controls are host/admin gated |
| `(teaching)` | featured teaching, edit featured teaching | Signed-in and guest for viewing; admin for editing |
| `(testimonies)` | list, detail, add | Reading is public; adding/commenting requires sign-in |
| `(profile)` | entry, account, slider images | Guests get a reduced entry page; account/admin screens require sign-in |
| `(discipleship)` | learning path detail | Signed-in and guest |

### Route guards

- `app/_layout.tsx` holds the splash screen until both the Supabase session and
  the stored guest choice are resolved.
- `canAccessTabs` is true when `authStatus` is `signed-in` or `guest`.
- The `(auth)` group is reachable whenever the user is not signed in.
- Group layouts add narrower checks for profile, teaching, and podcast routes.
- Route guards are a user-experience layer. They do not replace RLS or
  server-side authorization.

### Navigation rules

- Use Expo Router groups rather than ad-hoc path strings.
- Pass only the data a screen needs. Never pass a LiveKit room name to a guest
  route or render it for a guest.
- The shared guest join action is `useJoinMenorah()` in
  `lib/join-menorah.ts`. Guests are pushed to signup so they can go back;
  signed-in edge cases replace.
- The podcast group currently distinguishes `role === "admin"` from member.
  Phase 12 changes this to "host of this specific session."

## 3. UI And Styling

| Area | Choice |
|---|---|
| Styling | NativeWind `^4.2.3` over Tailwind CSS `^3.4.17` |
| Global styles | `global.css`, `tailwind.config.js` |
| Component system | React Native Reusables / shadcn-style config in `components.json` |
| Primitives | `@rn-primitives/portal`, `select`, `slot` |
| Variants | `class-variance-authority`, `clsx`, `tailwind-merge` |
| Icons | `lucide-react-native`, `@expo/vector-icons` |
| SVG | `react-native-svg` plus `react-native-svg-transformer` |
| Lists | `@shopify/flash-list` |
| Animation | `react-native-reanimated` 4, `react-native-worklets` |
| Layout | `react-native-safe-area-context`, `react-native-screens`, modals |
| Visuals | `expo-blur`, `expo-linear-gradient`, `expo-image` |

Conventions:

- Reuse `components/ui/` primitives before adding a new visual pattern.
- Keep domain components under `components/<domain>/`.
- List rows should be memoized and receive stable props. The recording list
  deliberately passes progress only to the active row.
- Use `Pressable` for interactive elements and include accessibility labels on
  icon-only controls.
- Match the existing dark green and lime palette. Design tokens live in
  `tailwind.config.js` and `lib/theme.ts`.
- Guest variants are branches on one shared guest check, not copies of whole
  signed-in screens.

## 4. State And Data Fetching

### Zustand stores

| Store | Responsibility |
|---|---|
| `store/authStore.ts` | Auth status, session, profile, guest choice, password-modal state |
| `store/homeStore.ts` | Home screen UI state |
| `store/livekit-store.ts` | LiveKit room, connection state, foreground-service type |
| `store/podcast-store.ts` | Live-session creation modal state |
| `store/profileStore.ts` | Profile screen state |

### TanStack Query

- The shared client is `lib/query.ts`.
- Global defaults: `staleTime` 10 minutes, `retry: 2`.
- The Library screen overrides `staleTime` to 5 minutes.
- Server state belongs in Query hooks under `hooks/`, not in Zustand.
- Invalidate the relevant key after a write. The Library uses the
  `['recordings']` prefix for publish and delete mutations.
- Because stale data can persist for 5–10 minutes, a verification step that
  changes backend state must explicitly refetch or restart the app.

### Supabase client

- `lib/supabase.ts` creates one client with:
  - the project URL and publishable key (currently hardcoded),
  - a SecureStore adapter for session persistence,
  - `autoRefreshToken: true`,
  - `persistSession: true`,
  - `detectSessionInUrl: false`.
- The publishable key is safe for the client. The service-role key must never
  appear in the app bundle.
- Moving the URL and publishable key to Expo environment configuration is a
  recommended cleanup, not a behavioral requirement.

## 5. Forms And Validation

- React Hook Form `^7.72.1`.
- Zod `^4.3.6` with `@hookform/resolvers`.
- Auth schemas live in `schemas/auth-schemas.ts`; inferred form types live in
  `types/auth-types.ts`.
- Validate on the client for fast feedback. The backend remains authoritative.
- Do not log form values or auth payloads.

## 6. Auth And Sessions

### Auth states

`AuthStatus` is one of:

- `loading` — startup, before the session and guest choice are known.
- `signed-in` — a valid Supabase session exists.
- `guest` — no session, and the user explicitly chose to skip.
- `signed-out` — no session and no stored guest choice.

`useAuthStore(state => state.authStatus === 'guest')` is the shared guest
check. Do not store a derived `isGuest` boolean in the store: a Zustand setter
copies getters into stale values on the first update.

### Startup order

1. `SplashScreen.preventAutoHideAsync()` runs at module load.
2. `onAuthStateChange` is registered before bootstrap so it catches the
   initial session.
3. `supabase.auth.getSession()` runs.
4. If a session exists, it wins and the profile is fetched.
5. If no session exists, the stored guest choice is restored from SecureStore
   under `emi_guest_choice`.
6. The splash screen is hidden only after both paths are resolved.

### Storage

- Supabase session: SecureStore through the custom adapter.
- Guest choice: SecureStore key `emi_guest_choice`, value `"true"`.
- Do not store role, profile, or authorization decisions as the source of
  truth in local storage.

### Roles and host identity

- `profiles.role` is `member` or `admin`.
- The host of a session is `live_podcasts.host_id`, a Supabase user ID.
- Current app routing treats every admin as a potential host. Phase 12 changes
  this to "host of this session."
- `livekit-token` issues a host token only when the caller's user ID matches
  `host_id`. Other signed-in users join as listeners.

### Rules

- Never re-derive guest state from `session === null` inside a screen. Use the
  store.
- Never trust a client-side role check for a privileged action. Re-check in the
  edge function or RLS policy.
- Deep links bypass route guards. The backend must still reject unauthorized
  requests.

## 7. Backend And Data Model

### Platform

- Supabase Postgres, Auth, Storage, and Edge Functions.
- Edge functions run on Deno and use per-function `deno.json` import maps.
- The Supabase CLI is a dev dependency (`supabase ^2.96.0`).

### Core tables

| Table | Purpose | Important columns |
|---|---|---|
| `profiles` | User profile and role | `id`, `full_name`, `avatar_url`, `role` |
| `live_podcasts` | A live session | `id`, `host_id`, `title`, `playlist`, `status`, `is_public`, `is_unlisted`, `livekit_room_name`, `cover_image_url`, `start_time` |
| `podcast_recordings` | A recording segment | `id`, `podcast_id`, `egress_id`, `file_path`, `status`, `publish`, `started_at`, `ended_at`, `duration_seconds` |
| `live_podcast_participants` | Room participants | Session and participant identity |
| `live_podcast_messages` | Live chat | `podcast_id`, `created_at`, message content |
| `testimonies` | Community testimonies | Author and content |
| `testimony_comments` | Comments on testimonies | Testimony and author |
| `testimony_images` | Images attached to testimonies | Testimony and storage path |
| `featured_teaching` | Home featured teaching | Singleton content |
| `home_slider_images` | Home slider positions | Six fixed positions |
| `music_tracks` | Background music library | Track metadata and storage path |

`live_podcasts.status` is `scheduled`, `live`, or `ended`.
`podcast_recordings.status` is `recording`, `completed`, or `failed`.
`podcast_recordings.publish` defaults to `false`.

### Migrations

- All schema and policy changes go through timestamped files in
  `supabase/migrations/`.
- Never edit a migration that has been applied. Add a new corrective
  migration.
- Name files `YYYYMMDDHHMMSS_short_description.sql`.
- Include a rollback note for each policy or destructive change.
- The repository migration history is incomplete compared with the live
  database. Some policies were applied outside the repository, including
  `20261021070246_add_anon_metadata_access_recordings`. Read the live policies
  before making assumptions.
- The two Oct 26 migrations in the working tree are not yet committed:
  - `20261026120000_restore_admin_recording_access.sql`
  - `20261026121000_enforce_live_podcast_message_cleanup.sql`

### Edge functions

| Function | Purpose | Authorization |
|---|---|---|
| `livekit-token` | Issue a LiveKit room token | JWT; host token only if `host_id` matches; 4-hour TTL |
| `livekit-grant-speaker` | Grant publish permission | JWT; host only; room must match active session; guest speaker cap 10 |
| `livekit-revoke-speaker` | Revoke publish permission | JWT; host or the speaker themselves |
| `livekit-mute-speaker` | Mute a published track | JWT; host only |
| `livekit-close-room` | Delete the LiveKit room | JWT; host only |
| `livekit-start-recording` | Start room-composite egress | JWT; admin only; returns an existing active egress if present |
| `livekit-stop-recording` | Stop egress and mark completed; stops every active recording for the podcast; terminal statuses finalized | JWT; admin/host check pending (MF-3) |
| `livekit-egress-ended` | Finalize and rotate recordings on egress end | `verify_jwt = false`; LiveKit `WebhookReceiver` signature validation; service-role DB access |
| `livekit-reconcile-recordings` | **Retired 2026-12-09.** Reconciled stuck `recording` rows and backfilled `duration_seconds` | Source removed from the repo; a 410 tombstone is still deployed and must be deleted in the dashboard. Recovery is now SQL — see `specs/features/recording-reliability/INDEX.md` |
| `music-bot-play` | Play, pause, resume, set volume, warm the bot | JWT; admin only |
| `music-bot-stop` | Stop the music bot | JWT; admin only |
| `delete-account` | Delete the caller's account and owned files | JWT; service role for deletion |
| `share-redirect` | Public share link redirect | `config.toml` sets `verify_jwt = true`; confirm the deployed value |
| `get-recording-url` | Historical anonymous playback URL | **Stale**: code and config remain in the repo, the deployed function was deleted, and guest playback is intentionally blocked |

Current `supabase/config.toml` gaps:

- It lists `get-recording-url`, which is no longer deployed.
- It does not list `livekit-close-room`.
- `music-bot-status/` exists as an empty directory; the status action is
  handled by `music-bot-play`.
- Every function should have an explicit `verify_jwt` entry, and that entry
  must match the deployed function.

### Storage buckets

| Bucket | Read | Write/delete |
|---|---|---|
| `recordings` | Authenticated only | Admin delete; service role for egress |
| `avatars` | Public | Owner write |
| `podcast-covers` | Public | Admin or owner write |
| `home-slider-images` | Public | Admin write |
| `testimony-images` | Public | Authenticated owner write |
| `music` | Public | Admin write |

Confirm bucket policies in the Dashboard before relying on this table. The
`recordings` bucket must stay private and must not be opened to anonymous
reads or writes.

## 8. LiveKit And Recording

### Live audio

- Client: `@livekit/react-native`, `@livekit/react-native-webrtc`,
  `livekit-client`, and the Expo config plugin.
- The host publishes audio. Members subscribe.
- Members request to speak. The host grants, revokes, or mutes.
- The room is capped at a small number of guest speakers; the grant function
  enforces `MAX_GUEST_SPEAKERS = 10`.
- Android audio routing prefers Bluetooth, then headset, then speaker. The app
  switches between media and communication modes only for the Bluetooth-mic
  edge case.
- A foreground service keeps the room alive when the app leaves the
  foreground.

### Recording lifecycle today

1. The host starts recording from the admin screen.
2. `livekit-start-recording` checks the admin role and whether a
   `status = 'recording'` row already exists for the podcast.
3. It starts a room-composite, audio-only OGG egress to the private
   `recordings` bucket using S3-compatible credentials.
4. It inserts a `podcast_recordings` row with `egress_id`, `file_path`, and
   `status = 'recording'`.
5. `livekit-stop-recording` calls LiveKit `stopEgress` and updates the row to
   `completed` with `ended_at`.
6. `livekit-egress-ended` (new, `verify_jwt = false`) validates LiveKit's webhook
   signature with `WebhookReceiver` and uses service-role DB access to finalize
   the matching row (status, `ended_at`, `duration_seconds`) and, on
   `EGRESS_LIMIT_REACHED`, start the next segment (`part_number` + 1) if the
   session is still live and a host is present.

### Known recording gaps

- LiveKit file-output egress has a **3-hour cap**; reaching it yields terminal
  status `EGRESS_LIMIT_REACHED` (handled by `livekit-egress-ended`).
- `livekit-stop-recording` has no admin/host authorization (MF-3).
- There is no reconciliation job for stuck `recording` rows that bypass the
  webhook.
- There is no shared egress-start helper between `livekit-start-recording` and
  the webhook rotation path (used by both today; helper extraction is a follow-up).
- HLS was explored because its limit is 12 hours, but it requires auth,
  download, and playback rework. OGG segment rotation is the chosen direction.

### Recording rules for new work

- Treat `EGRESS_LIMIT_REACHED` as terminal.
- A session-end action must stop every active recording for that podcast.
- Prefer a webhook over a client timer for finalizing recordings.
- A webhook must use `verify_jwt = false` and validate the LiveKit signature
  with `WebhookReceiver`.
- Webhook handlers need service-role database access and the same LiveKit/S3
  environment variables as the start function.
- Use a shared egress-start helper rather than calling the start function from
  inside itself.
- Do not create a second `live_podcasts` row for a new recording part.
  `livekit_room_name` is unique. Insert another `podcast_recordings` row with a
  `part_number` and the same `podcast_id`.
- Make webhook handling idempotent. Repeated `egress_ended` deliveries must not
  create duplicate rows or double-update status.

### Playback

- `getRecordings` returns only `status = 'completed'` rows whose
  `live_podcasts.status = 'ended'`. Non-admins also require `publish = true`.
- Signed-in playback uses a 24-hour storage signed URL.
- Guests see recording metadata with a lock overlay and a "Join to Listen"
  action. `getRecordingSignedUrl` is signed-in only.
- Do not re-enable guest playback through an unauthenticated edge function
  without a security decision and an approved feature frame.

## 9. Media And Device Services

| Package | Use |
|---|---|
| `expo-audio` | Recording playback and audio-session configuration |
| `expo-file-system` | Local downloads and cache |
| `expo-media-library` | Save recordings to the device |
| `expo-sharing` | Share files and links |
| `expo-document-picker` | Pick audio or documents |
| `expo-image-picker` | Profile and session images |
| `expo-clipboard` | Copy payment and share details |
| `expo-haptics` | Touch feedback |
| `expo-secure-store` | Session and guest-choice persistence |
| `expo-splash-screen` | Startup gating |
| `expo-updates` | OTA updates |
| `expo-web-browser` | External links |
| `expo-linking` | Deep links and share URLs |
| `react-native-background-actions` | Background work |
| `react-native-modal` | Modal presentation |

Permissions and native configuration live in `app.json`. Android includes
microphone, camera, network, Bluetooth, foreground-service, wake-lock, and
notification permissions, and blocks broad media-library permissions. iOS
declares microphone, photo-library, camera, and background audio/VoIP modes.
The custom plugins `plugins/with-foreground-service` and
`plugins/with-android-large-heap` are part of the native build.

## 10. Security Model

### Non-negotiables

1. Row-level security is enabled on every app table.
2. Anonymous users get SELECT only, only for explicitly approved public
   content.
3. There are no anonymous INSERT, UPDATE, or DELETE policies.
4. The `recordings` bucket is private. Only authenticated users can read it,
   and only admins can delete from it.
5. The service-role key exists only in edge-function environment variables.
6. Privileged edge functions verify the JWT and re-check role or host
   ownership.
7. Webhooks verify their provider signature before writing.
8. No secrets, tokens, emails, or full auth payloads in logs.
9. Destructive data or storage operations require explicit approval and a
   rollback plan.

### RLS patterns

- Public read:
  `for select to public using (true)` only on reviewed singleton or public
  content tables.
- Published recordings:
  `publish = true` and `live_podcasts.status = 'ended'`.
- Owner write:
  `auth.uid() = user_id` (or the equivalent owner column).
- Admin write:
  `exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')`.
- Remember that permissive policies combine with OR. A new narrow policy does
  not cancel an older broad one.

### Known security gaps to close

- `livekit-stop-recording` has no admin or host authorization.
- The recorded `live_podcasts` guest policy checks `is_public` and `status`
  but not `is_unlisted`; confirm the live policy and enforce unlisted
  sessions in the backend, not only in the app query.
- `get-recording-url` code and config remain in the repo even though the
  deployed function was removed. Remove or archive them deliberately.
- `lib/supabase.ts` hardcodes the project URL and publishable key. This is not
  a secret leak, but environment configuration is preferred.
- The migration history in the repo does not fully match the live database.

## 11. Testing And Quality

### Current state

- Jest 29, `jest-expo` 54, and React Native Testing Library 13 are configured.
- `npm test` runs 4 suites / 23 unit tests in under two seconds.
- `npm run typecheck` and `npm run lint` are the other automated gates.
- Edge functions are excluded from the root TypeScript project and are not
  currently type-checked in CI.
- No CI pipeline is configured.
- No component, route, RLS, or edge-function tests exist yet.

### Required baseline

These scripts are in `package.json`:

```json
{
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "typecheck": "tsc --noEmit",
    "lint": "expo lint"
  }
}
```

Use `jest-expo` as the preset (see `jest.config.js`) and React Native Testing
Library for component tests. Keep tests deterministic: mock Supabase and
LiveKit; never call a live project or room from a unit test.

### What to test

**Unit**

- `lib/formatters.ts` — dates, durations, labels.
- `lib/recording-ui.ts` — playlist colors and display helpers.
- `schemas/auth-schemas.ts` — validation boundaries.
- `store/authStore.ts` — loading, signed-in, guest, signed-out transitions;
  signed-in priority; guest preservation on `clearAuth`.
- `lib/join-menorah.ts` — guest push vs signed-in replace.

**Component**

- `RecordingItem` — guest lock overlay and Join action; signed-in play action;
  admin publish/delete controls.
- `GuestLiveStreamCard` — no room name, Join action only.
- Profile variants — guest "G" and reduced entries vs signed-in profile.
- Home testimonies guest card vs signed-in "Tap to add yours".
- Route guards — guest, member, and signed-out matrices.

**Integration and manual**

- RLS verification by impersonating `anon` and `authenticated` roles.
- Direct write attempts as `anon` must fail.
- Edge-function contracts with mocked LiveKit and Supabase clients.
- LiveKit start/stop, terminal egress status, and webhook idempotency.
- Storage signed URL behavior for guest, member, and admin.

### Manual device QA matrix

| Journey | Guest | Member | Admin / host |
|---|---|---|---|
| Fresh install and welcome | Skip to Home | Sign in | Sign in |
| Tabs | All tabs open | All tabs open | All tabs open |
| Podcast tab | Public live cards, Join only | Live cards, join room | Create and host session |
| Recording playback | Locked, Join CTA | Plays published recordings | Plays all recordings |
| Recording management | Hidden | Hidden | Publish and delete |
| Testimony commenting | Blocked | Allowed | Allowed |
| Profile | "G", three entries | Full profile | Full profile and admin entries |
| Live audio | Cannot join | Hear room, chat, request to speak | Host, mute, grant/revoke, music |
| Recording lifecycle | n/a | n/a | Start, stop, end, publish |
| Background audio | n/a | Continues in background | Continues in background |
| Permissions | No microphone request until needed | Microphone flow works | Microphone flow works |

Also verify on both Android and iOS, and include at least one low-end Android
device for downloads and background audio.

### Definition of done

A feature is done only when:

- its `frame.md`, `plan.md`, and `verification.md` exist and are current;
- tests cover the new logic and access branches;
- `npm test`, `npm run typecheck`, and `npm run lint` pass;
- the manual QA matrix rows for guest, member, and admin are checked;
- the roadmap phase status is updated;
- any new migration has a rollback note and has been applied deliberately.

## 12. Build, Release, And OTA

### EAS configuration

`eas.json` defines:

| Profile | Purpose | Distribution | Channel |
|---|---|---|---|
| `development` | Development client | Internal | `development` |
| `preview` | Internal preview build | Internal | `preview` |
| `production` | Store build | Store | `production` |
| `production-apk` | Android APK | Direct install | `production` |

- EAS CLI version is `>= 18.0.3`.
- `appVersionSource` is `remote`; production builds auto-increment.
- `submit.production` is configured for store submission.

### App identity

- Name: `The Menorah`
- Slug: `The_EMI_App`
- Scheme: `themenorah`
- Android package: `com.snr_roko.the_menorah`
- iOS: tablet support, no bitcode.
- Runtime version policy: `fingerprint`.
- OTA URL: the Expo project `4d60785a-3fab-4fe0-a6a7-c205ea7664b9`.

### OTA rules

- Use EAS Update for JavaScript and asset changes that are compatible with
  the current fingerprint.
- Any native dependency, config plugin, permission, or native code change
  requires a new build.
- Test the production channel after a build, not only the development client.
- Keep a rollback path to the previous build or update.

### Release checklist

1. `npm test`, `npm run typecheck`, and `npm run lint` pass.
2. Manual QA matrix is complete on Android and iOS.
3. Migrations are applied and verified by reading policies back.
4. Edge functions are deployed with the intended `verify_jwt` settings.
5. A production build is created with EAS.
6. The build is smoke-tested against the production Supabase project.
7. The OTA channel is verified.
8. The release and any known gaps are recorded in the roadmap.

## 13. Feature Organization And Triads

From Phase 10 onward, feature organization uses phase directories and phase
indexes.

### Phase directories

Each phase lives in its own directory:

- Phase 10: `specs/features/recording-reliability/`
- Phase 11: `specs/features/library-revamp/`
- Phase 12: `specs/features/data-storage-cleanup/`
- Future phases: `specs/features/<phase-slug>/`

### Phase index

Each phase directory starts with an `INDEX.md` that tracks the phase's mini
features, their status, and whether they are small or growing.

### Big features

A big feature that needs the full process has its own subdirectory with the
triad: `frame.md`, `plan.md`, `verification.md`.

### Mini and small features

Small features are implemented directly and recorded complete in the phase
`INDEX.md`. They do not require their own triad.

### Triad requirements

Every big feature has three artifacts.

#### `frame.md`

Must state:

- status and roadmap phase;
- the problem;
- the outcome;
- scope and out of scope;
- constraints and allowed files;
- evidence and assumptions;
- success criteria;
- risks and open questions.

### `plan.md`

Must state:

- the approach and rejected alternatives;
- ordered steps with explicit human gates where needed;
- the file allowlist;
- verification steps for each phase;
- rollback.

### `verification.md`

Must state:

- status and date;
- evidence: commits, migrations, files, tests;
- what was actually verified;
- manual QA performed;
- known gaps;
- how to re-verify;
- any superseding changes.

### Rules

- Do not implement a feature before its frame and plan are approved.
- One feature per slug. Use kebab-case directory names.
- Link the feature to a roadmap phase.
- Update `verification.md` before marking the roadmap phase done.
- Historical specs migrated from `tasks/` keep their original frame and plan;
  their verification record describes the current state, including anything
  that was later superseded.

### Mini feature completion

A mini feature is complete when:

- its implementation is done;
- tests, typecheck, and lint pass as applicable;
- its behavior is recorded in the phase `INDEX.md`.

A mini feature that later grows into a large effort is promoted to a dedicated
subdirectory with the triad.

## 14. Tooling And Dependency Rules

- Use `npx expo install <package>` for Expo-managed packages so versions match
  the SDK.
- A new native dependency needs a config-plugin and prebuild review and a new
  EAS build. It cannot ship over OTA alone.
- Prefer existing UI primitives and libraries over adding a second solution for
  the same problem.
- Keep `patch-package` patches minimal and document why each exists.
- Edge functions stay on Deno with per-function `deno.json` import maps. Do not
  use Node-only APIs.
- Commit the lockfile; use `npm ci` in CI.
- `legacy-peer-deps=true` is a workaround. Do not add packages that create new
  peer conflicts without resolving them.
- Run `npx tsc --noEmit` after TypeScript changes and `npm run lint` before
  committing.

## 15. Current Gaps And Follow-Ups

These are recorded here so contributors do not mistake a gap for an
intentional design:

- Component, route, RLS, and edge-function tests are still outstanding; the
  first unit suite exists under `specs/features/testing-baseline/`.
- No CI pipeline yet.
- Recording reconciliation for stuck rows is still missing (the webhook covers
  normal terminal flows).
- `livekit-stop-recording` lacks admin/host authorization (MF-3).
- `get-recording-url` repo code and config are stale; the deployed function
  was removed.
- `supabase/config.toml` is missing at least `livekit-close-room` and lists the
  removed function.
- Repo migrations do not fully match the live database.
- The `live_podcasts` guest policy may not enforce `is_unlisted`.
- `lib/supabase.ts` hardcodes the project URL and publishable key.
- `README.md` is still the default Expo readme.
- Node version is not pinned.
