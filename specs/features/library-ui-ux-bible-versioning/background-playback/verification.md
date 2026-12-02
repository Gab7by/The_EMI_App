# Verification — Library Background Playback (L-12.5)

**Status:** Implemented (2026-11-30), published to Android preview (2026-12-01),
and device-QA'd on Android (2026-12-02). G1, G2 (Android), and G3 pass; iOS,
force-quit, Bluetooth, and the sign-out leak (D-2) remain open.
**Date:** 2026-11-30
**Roadmap phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)
**Implementation commit:** `ec60201` (`feat(library): add background sermon
playback with live hand-off`).

## What changed

- `components/recording/recording-player-provider.tsx` (new) owns the single
  `useAudioPlayer(null)` for the app, plus the queue, current index, loading
  state, session-only position, auto-advance, and the lock-screen/media session.
  `setActiveForLockScreen` registers the media session on the first load,
  `updateLockScreenMetadata` updates it on Next/Previous/auto-advance, and
  `clearLockScreenControls` clears it on Stop and on live hand-off.
- `hooks/useRecordingPlayer.ts` is now a context consumer with the same public
  API plus `currentRecording`. `RecordingPlayerProvider` is mounted once in
  `app/_layout.tsx`, inside `QueryClientProvider` and around the `Stack`.
- `app/(tabs)/library.tsx` drops its local `activeRecording` state and derives
  what is playing from the provider. `playerVisible` stays local. The guest
  gate, upload, book reader, delete, and publish flows are unchanged. The mini
  player and full player read the same provider state, so a tab remount no
  longer loses "now playing".
- `lib/recording-live-arbitration.ts` (new) holds the pure route/room
  predicates; `lib/recording-live-arbitration.test.ts` covers the route matrix,
  room/route combinations, and the explicit-resume rule.

## Live safety evidence

- No live-podcast file was edited. The implementation touched only the six files
  in the plan allowlist; `git show --stat ec60201` lists:
  `app/(tabs)/library.tsx`, `app/_layout.tsx`, `hooks/useRecordingPlayer.ts`,
  `components/recording/recording-player-provider.tsx`,
  `lib/recording-live-arbitration.ts`, and
  `lib/recording-live-arbitration.test.ts`.
- The provider does not import or call `useForegroundService`,
  `startLiveForegroundService`, `stopForegroundService`,
  `react-native-background-actions`, or `AudioSession.startAudioSession`.
  `app/_layout.tsx` keeps its existing LiveKit audio/FGS components verbatim;
  only the provider import and wrapper were added.
- Live is observed read-only through `usePathname()` and the existing
  `useLiveKitStore` selectors (`room`, `connectionState`).
- Hand-off is one-way and platform-specific:
  - Android: `player.pause()` + `clearLockScreenControls()` +
    `setIsAudioActiveAsync(false)` (releases expo-audio focus for LiveKit).
  - iOS: `player.pause()` + `clearLockScreenControls()` only; it never calls
    `setIsAudioActiveAsync(false)`, which would deactivate the shared
    `AVAudioSession` LiveKit uses.
  - Nothing runs when live becomes inactive: no auto-resume and no metadata
    refresh.
- An explicit tap while live is active is refused by `shouldBlockResume`
  before expo-audio is re-enabled or playback starts. On the first explicit
  resume after a hand-off, Android re-enables expo-audio, both platforms
  re-apply the audio mode and re-register the media session, then play.
- The queue, index, and position are preserved across the hand-off, so the
  resumed sermon continues at the same position.

## Local checks (2026-11-30)

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | Pass (no output) |
| Tests | `npm test -- --runInBand` | Pass — 12 suites, 119 tests (8 new arbitration tests) |
| Lint | `npm run lint` | Pass — 0 errors, 32 pre-existing warnings (same count as L-12.4) |
| Android bundle | `npx expo export --platform android` | Pass — `dist/_expo/static/js/android/index-27569e28552afc4077d2986243ee5327.hbc` (26.6 MB) |
| Live files untouched | `git show --stat ec60201` | Pass — six allowlisted files only |

`npm run lint` reports no new warnings in the touched files; the only one in
`app/_layout.tsx` is the pre-existing `bootstrapAuth` dependency warning.
`npm test` prints the pre-existing expected `lib/books.ts` error-path log while
that test passes.

## Manual QA — Android pass 2026-12-02, iOS pending

All rows below require a preview build; none were run in this environment.

### Player and lifecycle

- [x] Play a sermon; leave the Library tab; audio continues; return; the mini
  player matches what is audible. — Android, 2026-12-02.
- [x] Play, pause, seek, ±15 s, speed, Next, Previous, auto-advance, Stop.
  — Android, 2026-12-02.
- [x] Stop clears the full player, mini player, and notification. — Android,
  2026-12-02.
- [ ] Force-quit and relaunch; nothing auto-plays (session-only position).

### Android background and lock screen (Gate G2)

- [x] Home button / screen off: audio continues; media notification shows title
  and artwork; play/pause and ±10 s work; playback survives 5+ minutes.
  — 2026-12-02.
- [x] Android 13+ clean install: confirm whether the media notification appears
  without `POST_NOTIFICATIONS`; record it as a known gap if it does not.
  — 2026-12-02: the notification appears.
- [x] Notification disappears on Stop. — 2026-12-02.

### iOS background and lock screen (Gate G2)

- [ ] Home button / screen off: audio continues; lock screen shows title and
  artwork; play/pause and seek work; playback survives 5+ minutes.
- [ ] Lock-screen controls disappear on Stop.

### Live coexistence (Gate G3)

- [x] Member: sermon playing → open live → join → sermon pauses before live
  audio is audible; live is clean (no ducking, echo, or dropout); leave live →
  sermon stays paused; tap play → resumes at the same position. — Android,
  2026-12-02.
- [x] Host: sermon playing → start live → sermon pauses before the mic
  publishes; no echo; leave live → stays paused; explicit resume works.
  — Android, 2026-12-02.
- [x] A sermon paused for live does not resume on its own when live ends
  (native `AUDIOFOCUS_GAIN` backstop; see frame risk 3). — Android, 2026-12-02.
- [ ] After a resumed sermon, live audio still starts cleanly and LiveKit's
  foreground notification is unchanged.
- [x] Guest: play a sermon row → Join prompt; no audio, no notification, no
  player state. — 2026-12-02 for a fresh guest session. **Caveat:** a sermon
  already playing when the member signs out survives into the guest session —
  see `library-experience/verification.md` → Defect D-2.

### Regression

- [x] Library books, Bible, upload, delete, publish still work. — 2026-12-02.
- [x] Podcast list and live join/leave still work. — 2026-12-02.
- [ ] Bluetooth/headset connect and disconnect during sermon playback and
  during live.

## Gates

- **G0** — approved 2026-11-30 (frame, plan, live-risk register).
- **G1** — root player smoke check: **passed on Android 2026-12-02**.
- **G2** — background/lock-screen: **Android passed 2026-12-02** (notification
  appears on Android 13+ without `POST_NOTIFICATIONS`); iOS pending.
- **G3** — live coexistence sign-off: **passed on Android 2026-12-02** for
  member, host, and a fresh guest session; the sign-out leak is D-2.
- **G4** — preview OTA: **published 2026-12-01** (Android, group
  `1ac5e4b6…`).

## Known gaps

- iOS background/lock-screen behaviour and the native auto-resume backstop are
  unverified on a device (Android passes).
- Sign-out can leave a loaded sermon controllable by a guest (D-2 in
  `library-experience/verification.md`); it is a guest-access regression and
  must be fixed before Phase 12 closes.
- OS next/previous remain unavailable by design (expo-audio does not register
  them); in-app Next/Previous and auto-advance are the controls.
- There is no global mini player outside the Library; the media notification is
  the control surface while another tab is open.
- Position is session-only by design; there is no persisted resume point.

## Published update (2026-12-01)

- Branch `preview`, platform **Android only** (per the standing instruction),
  runtime version `0419f5fedc0eeac5af73b44e0fd74c530e35ed40`.
- **Current update:** group `1ac5e4b6-a4b0-4d68-8554-2812259c60f4`, Android
  update `01a2325c-3d2b-7fb9-929e-b621bb124e68`, commit `82998b2`.
- Contents: L-12.5 background playback (`ec60201`), removal of the
  "Feature In Progress / Continue to Test" prompt (`4eb4d0a`), the book-upload
  button fix and book-row chevron removal (`82998b2`), and a corrected LiveKit
  endpoint (see below).

### Endpoint regression and fix

The first update today (group `9e2bcda3-b5fd-4160-8a98-fe77632fb038`) broke live
podcasts: every room showed the connecting overlay forever, for hosts and
members alike.

- Cause: `eas update` was run without `--environment`, so `EXPO_PUBLIC_*` came
  from the local `.env`, whose `EXPO_PUBLIC_LIVEKIT_URL` points at
  `the-menorah-6lo4kzkf.livekit.cloud`. The installed preview build was compiled
  with the EAS `preview` environment, whose value is
  `the-menorah-cpsmzn2y.livekit.cloud`. The backend still issued valid tokens
  (`livekit-token` returned 200 throughout — verified in the project logs), but
  the client connected to the wrong LiveKit project, so the room never
  established and the token/connect error was swallowed into the overlay.
- Fix: republished with `eas update --environment preview`, and confirmed the
  uploaded Hermes bundle contains only `the-menorah-cpsmzn2y.livekit.cloud`.
- Standing rule: **always pass `--environment preview|production` to
  `eas update`.** The local `.env` was aligned to the EAS `preview` value on
  2026-12-01, but the flag is what guarantees a release matches the environment
  the installed build was compiled with.
- The broken update was superseded, not rolled back; nothing is partially
  published. Two earlier attempts of the fix failed at the EAS asset stage
  ("Asset processing timed out", `ECONNRESET`); the third succeeded.

Device QA ran on Android 2026-12-02: G1, G2 (Android), and G3 (member, host,
fresh guest) pass. Still open: iOS background/lock screen, force-quit
no-autoplay, Bluetooth/headset transitions, live restart after a resumed sermon,
and the sign-out leak (D-2).

## Rollback

Revert `ec60201` and this documentation commit. The Library returns to
screen-local playback. No migration, data, storage object, live configuration,
or published update is involved.

## How to re-verify

1. `npm run typecheck && npm test -- --runInBand && npm run lint`.
2. `npx expo export --platform android`.
3. Publish: **Android is published** (branch `preview`, 2026-12-01, group
   `1ac5e4b6-a4b0-4d68-8554-2812259c60f4`, runtime `0419f5fe…`). iOS is
   deliberately not published — the standing instruction is Android-only until
   told otherwise; publish `--platform ios` only on an explicit request. Record
   every new group ID, runtime version, and commit here.
4. Run the manual QA matrix above on a preview build with a real member, host,
   and guest account.
