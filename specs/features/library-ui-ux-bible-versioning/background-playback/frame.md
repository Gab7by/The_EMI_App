# Frame — Library Background Playback (L-12.5)

**Status:** Approved (G0, 2026-11-30) — implemented in `ec60201`; device gates
G1–G3 and the preview OTA (G4) pending. See
[`verification.md`](./verification.md).
**Roadmap phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning.
**Parent feature:** [`library-experience/`](../library-experience/) (L-12.2).
**Index:** [`../INDEX.md`](../INDEX.md)

## Problem

Sermon playback is owned by the Library screen, not the app:

- `useRecordingPlayer` is instantiated inside `app/(tabs)/library.tsx`, so the
  player's lifetime, queue, and "now playing" identity are tied to that one
  screen.
- `setAudioModeAsync({ shouldPlayInBackground: true })` is called, but
  `setActiveForLockScreen` is never used. There is no media notification, no
  lock-screen metadata, and no explicit hand-off to expo-audio's Android
  `MediaSessionService`, so background and locked-screen playback are not
  reliable and cannot be controlled while the app is away.
- Opening a live podcast while a sermon is playing can leave both audio streams
  running. The sermon can request or hold audio focus, competing with live.
- There is no defined contract for what should happen when live audio starts,
  and no session-scoped resume rule.

The consequence is the reported behavior: leaving the Library tab or locking the
phone loses control of playback, and live audio can be mixed with a sermon.

## Outcome

- A sermon keeps playing when the user leaves the Library tab, locks the phone,
  or backgrounds the app.
- The lock screen / media notification shows the sermon title, artwork,
  play/pause, a seek bar, and ±10 s seek. In-app next/previous and auto-advance
  keep working.
- Starting or joining a live podcast suspends sermon audio immediately: it is
  paused, its lock-screen controls are cleared, and (on Android) expo-audio
  releases audio focus. Live audio is never ducked, echoed, or interrupted by
  the sermon.
- After leaving live, the sermon stays paused until the user explicitly resumes;
  it resumes at the same position.
- Resume state is session-only. A cold start never auto-plays a sermon.
- Audio only. No video, no shared player with LiveKit, no live-podcast behavior
  change.

## Scope

- A root `RecordingPlayerProvider` mounted once in `app/_layout.tsx`, owning the
  single expo-audio player, the queue, current index, loading state, and
  position.
- `hooks/useRecordingPlayer.ts` becomes a thin context consumer with the same
  public API, so the Library call site stays familiar.
- Lock-screen/MediaSession integration through expo-audio's
  `setActiveForLockScreen`, `updateLockScreenMetadata`, and
  `clearLockScreenControls`.
- Live-priority arbitration that observes the current route and the existing
  LiveKit store, then hands audio away from expo-audio before live connects.
- The Library keeps only its full-screen `playerVisible` state; "what is
  playing" is derived from the provider, so the mini player survives a tab
  remount.
- A pure, tested arbitration helper in `lib/recording-live-arbitration.ts`.
- Unit tests for the arbitration rules and the route predicate.

## Out of scope

- Any edit to live-podcast files: `app/(podcast)/*`, `components/podcast/*`,
  `store/livekit-store.ts`, `lib/livekit*`, `hooks/use*Room*`, the LiveKit edge
  functions, or the live foreground-service code.
- OS notification next/previous. expo-audio's Android session explicitly
  removes next/previous commands and iOS registers only play/pause and seek.
  In-app next/previous (already in the full player) remain the controls.
- A global mini player on every tab. The media notification is the control
  surface outside the Library; this can be a follow-up.
- Persisted/cross-session resume positions.
- Video playback or sharing the player with LiveKit.
- New native dependencies, config plugins, permissions, migrations, RLS, or
  auth changes.

## Constraints

- **JS only.** Must ship over the existing preview runtime.
- **One player.** Exactly one expo-audio player exists, at the root.
- **Never use the live foreground service for Library audio.**
  `lib/foreground-service.ts` is a single global
  `react-native-background-actions` service used by LiveKit. Starting it with a
  different type stops the running service, and `stopForegroundService()` stops
  it globally. Library audio must use expo-audio's own `MediaSessionService`.
- **Read-only live observation.** The provider may read `useLiveKitStore`
  (`room`, `connectionState`) and `usePathname`; it may not write to those
  stores or edit live code.
- **Explicit resume.** No automatic resumption when live ends.
- **Guest behavior unchanged.** Guests still see the Join prompt and never load
  a recording or start a notification.
- **Session-only position.** No AsyncStorage, file, or database writes for
  resume.

## Evidence

- `hooks/useRecordingPlayer.ts:32-34` — one `useAudioPlayer(null)` per hook.
- `hooks/useRecordingPlayer.ts:61-67` — background audio mode set once, no
  lock-screen registration.
- `hooks/useRecordingPlayer.ts:109-151` — queue, next/previous, auto-advance.
- `app/(tabs)/library.tsx:104-140` — hook instantiated in the screen; "active"
  recording is local state.
- `app/(tabs)/library.tsx:172-195, 301-302` — play, stop, mini-player
  derivation and offset.
- `app/_layout.tsx:66-74, 292-294` — LiveKit foreground service is global.
- `app/_layout.tsx:188-201` — LiveKit `AudioSession` starts at app boot on
  Android.
- `store/livekit-store.ts:22-30, 51-60, 97-114, 154-169` — room/connection
  state and the live foreground service lifecycle.
- `lib/foreground-service.ts:57-111` — the single shared service and its
  stop/replace behavior.
- `node_modules/expo-audio/android/.../AudioPlayer.kt:104-121` —
  `setActiveForLockScreen` starts/clears the media session.
- `node_modules/expo-audio/android/.../AudioControlsService.kt:352-370` — the
  service is started with `startForegroundService`.
- `node_modules/expo-audio/android/.../AudioMediaSessionCallback.kt:30-40` —
  next/previous are removed.
- `node_modules/expo-audio/ios/MediaController.swift:207-218` — play/pause and
  seek only.
- `node_modules/expo-audio/android/.../AudioModule.kt:60-100, 118-208` —
  transient focus handling, `setIsAudioActiveAsync`, and the native
  focus-gain auto-resume path.
- `app.json:24-27` — iOS `UIBackgroundModes` already contains `audio`.
- `node_modules/expo-audio/android/src/main/AndroidManifest.xml` — the
  `mediaPlayback` foreground service is already declared.

## Success criteria

1. Playing a sermon and switching to another tab keeps audio running.
2. Locking the phone keeps audio running; the lock screen shows the sermon
   title and artwork with play/pause and ±10 s seek.
3. Backgrounding the app keeps audio running; the media notification controls
   work.
4. Starting a live podcast (host) or joining one (member) pauses the sermon
   before live audio is audible. Live audio has no ducking, echo, or dropout.
5. Leaving live leaves the sermon paused; the user must tap play, and it resumes
   at the same position.
6. Next/previous in the full player still move through the queue, and
   auto-advance still works.
7. Force-quitting and relaunching does not auto-play anything.
8. Guests still get the Join prompt and no playback or notification.
9. `npm run typecheck`, `npm test`, `npm run lint`, and an Android export pass.
10. No live-podcast file is modified.

## Risks and open questions

### Live-podcast risk register (must be accepted before implementation)

1. **Two foreground services, one live.** LiveKit uses
   `react-native-background-actions`; expo-audio uses its own
   `MediaSessionService`. They must never be started or stopped from each
   other's code. The Library side will not import or call
   `startLiveForegroundService`, `stopForegroundService`, or
   `useForegroundService`.
2. **Audio focus.** On Android, expo-audio requests transient focus when a
   sermon plays and releases it when playback stops. On live activation the
   provider will call `setIsAudioActiveAsync(false)`, which releases focus and
   pauses every expo-audio player, **before** LiveKit connects. This switch
   affects only expo-audio; it does not touch LiveKit. **On iOS it must not be
   called**: the native implementation deactivates the shared `AVAudioSession`
   with `.notifyOthersOnDeactivation`, and LiveKit uses that same session.
   iOS uses a plain `player.pause()` plus `clearLockScreenControls()` instead.
3. **Native auto-resume.** expo-audio's `AUDIOFOCUS_GAIN` handler auto-plays
   players it paused internally (`isPaused = true`). A sermon paused directly by
   the app is not in that state, and the early route-based hand-off should
   prevent the focus-loss path entirely. This must be verified on device: a
   sermon paused for live must not resume when live ends.
4. **Trigger ordering.** The primary trigger is the route entering
   `/(podcast)/live-podcast-member` or `/(podcast)/live-podcast-admin`, which
   happens before the screen mounts and connects. The LiveKit `room` /
   `connectionState` check is the backstop for any other entry path. A live
   session merely *appearing in the podcast list* does not pause Library audio;
   only starting or joining one does. If the intent is "any live session
   anywhere pauses Library audio", that needs a live-list subscription and is a
   separate decision.
5. **iOS audio session.** expo-audio and LiveKit share the process-wide
   `AVAudioSession`. The provider therefore never deactivates it while live may
   use it. Pausing the player and clearing the media session is enough on iOS;
   the audio mode is re-applied only on explicit resume. Verify that live
   audio starts cleanly after a sermon was playing and that a resumed sermon
   sounds correct afterwards.
6. **Android notification permission.** Android 13+ may not show the media
   notification without `POST_NOTIFICATIONS`. Playback and the media session
   should still work; verify the notification and lock-screen behavior on a
   clean install. No new permission is added by this change.
7. **OS controls are limited.** The media session will expose play/pause,
   ±10 s seek, and the progress bar. Next/previous stay in-app only, because
   expo-audio removes or never registers those commands. Adding them would need
   native work and a new build, which is out of scope.

### Other open questions

- **Global mini player.** Out of scope initially. When the user is on another
  tab, the media notification is the control surface; returning to the Library
  restores the mini player from provider state. Say if a bar above the tab bar
  on every tab is wanted instead.
- **Live start without joining.** See risk 4. The frame assumes "starts" means
  the host enters the live screen and "joins" means a member enters it.
- **Resume after live.** The frame requires an explicit tap. It does not
  auto-resume, even if the sermon was playing when live started.
