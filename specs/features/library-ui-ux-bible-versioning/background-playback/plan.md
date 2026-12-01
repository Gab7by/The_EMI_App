# Plan — Library Background Playback (L-12.5)

**Status:** Approved (G0, 2026-11-30) — Steps 1–4 implemented in `ec60201`;
Step 5 local checks pass, preview OTA pending G4. See
[`verification.md`](./verification.md).
**Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning.
**Frame:** [`frame.md`](./frame.md)

## Approach

Move the single expo-audio player out of the Library screen and into a root
provider, register it with expo-audio's lock-screen/MediaSession APIs, and add a
one-way live hand-off: when the route or the LiveKit store says live audio is
starting, the provider pauses, clears its media session, and disables expo-audio
so live gets the audio focus. It never resumes on its own.

Rejected alternatives:

- **Keep the hook in the Library and only add `setActiveForLockScreen`.** The
  smallest change, but the player would still die or lose its "now playing"
  identity if the tab remounts, and no other screen could observe or control
  it.
- **Use `react-native-background-actions` for Library audio.** That is the
  existing live foreground service. Reusing it would stop or replace the live
  service (`startForegroundServiceNow` stops a running service of a different
  type, and `stopForegroundService` is global). Rejected for live safety.
- **Add native next/previous to the media session.** expo-audio removes or never
  registers those commands; changing it means editing or patching a native
  module and shipping a new build. Out of scope.
- **Auto-resume after live.** Violates the explicit-resume requirement and
  risks surprising the user with audio after a live session.
- **Persist the position.** The requirement is session-only; persistence adds
  storage and cross-device questions for no requested benefit.

## Steps

### Step 0 — Approval gate

**Status:** Approved 2026-11-30.

No code until the frame, the plan, and the live-risk register are approved.

### Step 1 — Live arbitration helpers and tests

**Status:** Implemented; 8 tests pass.

**Goal:** make the live-priority rules pure, reviewable, and testable before any
native player work.

**Work:**

- `lib/recording-live-arbitration.ts` (new):
  - `isLivePodcastRoute(pathname)` — true for the member and host live screens,
    tolerant of expo-router group segments and trailing slashes; false for the
    podcast list, the Library, and lookalike names.
  - `isLiveAudioActive({ liveRoute, liveRoomActive })` — true if either signal is
    true.
  - `shouldHandOffAudioToLive(state)` — the single predicate the provider uses.
  - `shouldBlockResume(state)` — true while live is active, so an explicit tap
    cannot start a sermon under live audio.
  - No React, no native imports.
- `lib/recording-live-arbitration.test.ts` (new): route matrix (member, host,
  group-prefixed, trailing slash, `/podcast`, `/live-podcast-foo`), room/route
  combinations, and the explicit-resume rule.

**Verification:** `npm test -- --runInBand`; `npm run typecheck`.

**Rollback:** delete both files; nothing imports them yet.

### Step 2 — Root player provider

**Status:** Implemented; G1 device smoke pending.

**Goal:** one player for the app, independent of the Library screen's lifecycle.

**Work:**

- `components/recording/recording-player-provider.tsx` (new):
  - Move the body of `hooks/useRecordingPlayer.ts` here: `useAudioPlayer(null)`,
    `useAudioPlayerStatus`, signed-URL/local-file resolution, background cache
    warming, audio-mode setup, queue/index, play/pause, seek, rate, next,
    previous, stop, auto-advance.
  - Add derived `currentRecording`: the loading row when `loadingId` is set,
    otherwise `recordings[currentIndex]`, otherwise null. This replaces the
    Library's local `activeRecording` as the "player is active" signal.
  - Expose the value through a context; `RecordingPlayerProvider` renders its
    children.
  - Keep the existing comments about the single `useAudioPlayer(null)` source
    and the iOS seek tolerance; they document real bugs.
- `hooks/useRecordingPlayer.ts` (rewrite): consume the context and throw a
  clear error if used outside the provider. Keep the public API shape so the
  Library change is small.
- `app/_layout.tsx`: mount `RecordingPlayerProvider` inside
  `QueryClientProvider` and around the `Stack`, alongside the existing
  providers. Do not touch `LiveKitAudioManager`, `LiveKitForegroundService`, or
  `startAudioSession`.
- `app/(tabs)/library.tsx`:
  - Remove the local `activeRecording` state.
  - Derive `currentRecording` from the provider.
  - Keep `playerVisible` local. `handlePlay` still calls `setRecordings(
    filteredRecordings)` then `loadRecording`, and sets `playerVisible` true.
  - `handleStop` calls the provider `stop()` and hides the full player.
  - `hasPrevious`/`hasNext`, the row active state, the mini player, and the
    full player all read from the provider.
  - No change to the guest gate, upload, book reader, or delete flows.

**Verification:** `npm run typecheck`, `npm test -- --runInBand`,
`npm run lint`, `npx expo export --platform android`. On device: play, pause,
seek, speed, next/previous, auto-advance, stop, mini player, full player, and
switching tabs and back (mini player must still describe what is playing).

**Gate G1:** tab-switch/remount smoke check before adding the media session.
At this point nothing about the live hand-off is wired yet.

**Rollback:** revert the provider and restore the original hook; the Library
returns to screen-local playback.

### Step 3 — Lock screen and background playback

**Status:** Implemented; G2 device QA pending.

**Goal:** audio survives the tab, the lock screen, and backgrounding, with
working system controls.

**Work:**

- In the provider, after a recording loads and starts:
  - `player.setActiveForLockScreen(true, metadata, { showSeekForward: true,
    showSeekBackward: true })`, where metadata is the sermon title, `The
    Menorah` as artist, the playlist as album, and the cover URL as artwork.
  - `player.updateLockScreenMetadata(metadata)` when next/previous or
    auto-advance changes the track.
  - `player.clearLockScreenControls()` on stop and whenever audio is handed
    off to live.
- Re-apply `setAudioModeAsync({ playsInSilentMode: true,
  shouldPlayInBackground: true })` on an explicit resume after live (once, not
  per track), because the provider may have disabled expo-audio during live.
- Do not call `useForegroundService`, `startLiveForegroundService`, or
  `stopForegroundService`. expo-audio starts its own `MediaSessionService` when
  `setActiveForLockScreen` is called.
- No notification permission is added; Android 13+ notification visibility is
  a QA item.

**Verification:** on a preview build, Android and iOS:
play → switch tabs → lock → background → notification/lock-screen controls →
unlock → stop. Confirm the title/artwork and ±10 s seek, and that stopping
clears the notification.

**Gate G2:** background and lock-screen pass on both platforms before the live
hand-off is enabled, so any failure is isolated from live.

**Rollback:** remove the lock-screen calls; background behavior falls back to
the previous mode-only setup.

### Step 4 — Live-priority hand-off

**Status:** Implemented; G3 live coexistence QA pending.

**Goal:** live audio always wins, and the sermon never resumes on its own.

**Work:**

- In the provider:
  - Read `const pathname = usePathname()` and
    `const liveRoomActive = useLiveKitStore((s) => s.room !== null &&
    s.connectionState !== "disconnected")`.
  - Compute `liveRoute = isLivePodcastRoute(pathname)` and
    `liveActive = isLiveAudioActive({ liveRoute, liveRoomActive })` through the
    Step 1 helpers.
  - On `liveActive` becoming true:
    - Android: `await setIsAudioActiveAsync(false)` (pauses expo-audio players
      and releases audio focus), then `player.clearLockScreenControls()`.
    - iOS: `player.pause()` and `player.clearLockScreenControls()` only. Never
      call `setIsAudioActiveAsync(false)` here; it deactivates the shared
      `AVAudioSession` that LiveKit uses (verified in
      `node_modules/expo-audio/ios/AudioModule.swift:506-517`).
    - Leave the queue, index, and position intact.
  - On `liveActive` becoming false: do **nothing**. No auto-resume, no
    metadata refresh.
  - In `togglePlayPause` and `loadRecording`, call `shouldBlockResume` first; if
    live is active, do not enable expo-audio or start playback. This covers an
    accidental tap during the transition.
  - On the next explicit resume after a hand-off — whether `togglePlayPause`
    resumes the same sermon or `loadRecording` starts a different one — on
    Android call `setIsAudioActiveAsync(true)` if it was disabled; on both
    platforms re-apply the audio mode, re-register the lock screen, then
    `player.play()`.
- No live file is opened for editing. The provider only imports
  `useLiveKitStore` and `usePathname`.

**Verification:** the live matrix below, on both platforms, with a preview
build and real accounts.

**Gate G3:** live coexistence sign-off. If any live audio regression appears,
stop and report; do not "fix" it by editing live files.

**Rollback:** remove the live effect and the `shouldBlockResume` calls; the
player returns to normal background playback. The app never depends on the
hand-off for correctness of live itself.

### Step 5 — Checks, docs, and preview OTA

**Status:** Local checks pass and [`verification.md`](./verification.md) is
recorded; preview OTA awaits G4.

**Work:**

- `npm run typecheck`, `npm test -- --runInBand`, `npm run lint`,
  `npx expo export --platform android`.
- `specs/features/library-ui-ux-bible-versioning/background-playback/verification.md`
  with actual results and the manual QA matrix.
- Update the Phase 12 `INDEX.md` (L-12.5 row) and `specs/roadmap.md`.
- Publish `eas update --branch preview --platform android` and
  `--platform ios`; record group IDs, runtime versions, and the commit.

**Verification:** the checks above plus the OTA arriving on a preview build.

**Gate G4:** explicit go-ahead before publishing.

## Gates

- **G0** — frame + plan + live-risk register approved (before Step 1).
- **G1** — root player smoke check: tab switch/remount, queue, mini player.
- **G2** — background/lock-screen pass on Android and iOS.
- **G3** — live coexistence sign-off (member, host, guest).
- **G4** — explicit go-ahead before the preview OTA.

## File allowlist

- `components/recording/recording-player-provider.tsx` (new) — root player,
  lock screen, live hand-off.
- `hooks/useRecordingPlayer.ts` — context consumer with the same API.
- `app/_layout.tsx` — mount the provider only.
- `app/(tabs)/library.tsx` — consume the provider; remove local active state.
- `lib/recording-live-arbitration.ts` (new) — route/room predicates.
- `lib/recording-live-arbitration.test.ts` (new) — unit tests.
- `specs/features/library-ui-ux-bible-versioning/background-playback/frame.md`
  (new).
- `specs/features/library-ui-ux-bible-versioning/background-playback/plan.md`
  (new).
- `specs/features/library-ui-ux-bible-versioning/background-playback/verification.md`
  (new, Step 5).
- `specs/features/library-ui-ux-bible-versioning/INDEX.md` — L-12.5 row.
- `specs/roadmap.md` — Phase 12 status.

Explicitly not touched: `app/(podcast)/*`, `components/podcast/*`,
`store/livekit-store.ts`, `lib/livekit*`, `hooks/use*Room*`, `lib/foreground-service.ts`,
`hooks/useForegroundService.ts`, `app.json`, `supabase/**`, or any edge function.

## Verification matrix

| Area | Check |
|---|---|
| Player | Play, pause, seek, ±15 s, speed, next, previous, auto-advance, stop |
| Lifecycle | Leave Library tab; return; mini player still matches audio |
| Android background | Home button; screen off; notification controls; no kill after 5 min |
| iOS background | Home button; screen off; lock-screen controls; no kill after 5 min |
| Session-only | Force-quit; relaunch; nothing auto-plays |
| Member + live | Sermon playing → open live → join → sermon pauses; live clean; leave → stays paused; explicit resume at position |
| Host + live | Sermon playing → start live → pause before mic publishes; no echo; leave → stays paused |
| Guest | Join prompt on play; no audio, notification, or player state |
| Focus | Bluetooth/headset connect/disconnect during playback and live |
| Regression | Library books, Bible, upload, delete; podcast list; live join/leave |

## Risks and rollback

- **Live regression is the stop condition.** Any echo, ducking, dropped live
  audio, or changed live notification behavior stops the work and is reported
  before another attempt. The hand-off only reads live state; if it cannot be
  made safe, the feature ships without it and live stays exactly as it is.
- **Native auto-resume.** Verify that a sermon paused for live does not resume
  when live ends. The early route trigger plus direct pause should avoid
  expo-audio's internal `isPaused` path; if it does not, the fallback is to
  keep `setIsAudioActiveAsync(false)` until the user taps play.
- **iOS session category.** If resume after live sounds wrong, re-apply the
  audio mode before the first resumed play; do not touch LiveKit's
  configuration.
- **Notification permission.** If Android 13+ hides the media notification on a
  clean install, document it and rely on the media session; adding a permission
  prompt is a separate decision.
- **Rollback:** revert the feature commits and, if already published, roll the
  preview branch back to the previous update group. No migration, data, or
  live configuration is involved.
