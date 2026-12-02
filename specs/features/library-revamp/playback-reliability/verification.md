# Verification — Library Playback Reliability (L-4)

**Status:** In progress — steps 1–6b implemented (2026-11-25); Android manual QA
run 2026-12-02 (A, C, D, E pass; B passed inside one recording and failed after a
track switch). Defect D-1 was fixed on 2026-12-02, so B needs one re-run on the
next preview. iOS and Step 7 remain open.
**Roadmap phase:** Phase 11 — Library Revamp (L-4)
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)

Implementation is step-gated. This file is filled in as each step is approved,
implemented, and checked. A step is recorded here when its automated checks
pass; the manual matrix is completed once on the preview build before L-4 is
marked done.

## Automated Checks

Run after **every** step; record the result. The final row must be green
before L-4 is marked done.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ✅ clean |
| Lint | `npm run lint` | ✅ 0 errors (32 pre-existing warnings) |
| Unit tests | `npm test` | ✅ 132/132 pass (13 suites) |

Last run: 2026-12-02, after the D-1 fix (device re-run of section B pending).

Notes:

- Jest is `jest-expo` + `@testing-library/react-native`
  (`.agents/rules/testing-and-release.md`). Tests must not hit the network or
  the live Supabase project.
- `npm run lint` currently reports 0 errors and 32 pre-existing warnings in
  unrelated files; only new errors block a step.

## Step Log

| Step | What shipped | Checks | Commit | Date |
|---|---|---|---|---|
| 1 | `lib/recording-playback.ts` + `lib/recording-playback.test.ts` | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 1 — pure playback helpers` | 2026-11-24 |
| 1a | Platform-aware trust: Android may use its own Ogg duration after load; iOS may not | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 1 — platform-aware duration trust` | 2026-11-25 |
| 2 | Trusted duration + `—:—` state (player + mini player; list untouched) | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 2 — trusted duration` | 2026-11-25 (QA deferred to preview) |
| 3 | Seek clamp in the scrubber + finite/non-negative guard in `seekTo` | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 3 — seek clamping` | 2026-11-25 (QA deferred to preview) |
| 4 | Tap-to-seek from the touch point (`locationX`) + drag from that point + adjustable accessibility | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 4 — tap-to-seek` | 2026-11-25 (QA deferred to preview) |
| 4b | Scrubber feel: ten haptic detents while dragging, medium impact on commit, scrubbed position held after release, 14px thumb with a halo and a 40px touch band | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 4 — scrubber feel` | 2026-11-25 (QA deferred to preview) |
| 5 | Metadata follows playback: displayed recording derived from `loadingId` → player queue + index → last tap; queue also passed to the player screen | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 5 — metadata follows playback` | 2026-11-25 (QA deferred to preview) |
| 6 | Atomic downloads (`.part` → size check → move), cache tier bumped to `sermon-cache-v2/`, empty/`.part` files never playable, 8 new tests | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 6 — download integrity` | 2026-11-25 (QA deferred to preview) |
| 6b | Save to device storage via native `expo-media-library` copy (Music/ folder), sermon-named staging file, write-only permission, user-facing alerts, ≤3 alert buttons on Android | ✅ tsc ✅ lint ✅ test | `fix(library): L-4 step 6b — save to device storage` | 2026-11-25 (QA deferred to preview) |
| 7 | Full verification + docs + close | ☐ tsc ☐ lint ☐ test | — | — |

## Unit Test Coverage

`lib/recording-playback.test.ts` covers (step 1, 25 tests):

- DB duration wins over the player duration on every platform.
- Player duration is rejected for `.ogg` on iOS, but accepted on Android
  (ExoPlayer parses Ogg correctly).
- Player duration is accepted for Apple-native paths (`.m4a`, `.mp3`, `.aac`,
  `.wav`, `.mp4`) only when the DB value is absent.
- Unknown platforms are treated conservatively like iOS.
- `null`, `undefined`, `0`, negative, `NaN`, `Infinity` are treated as
  unknown.
- `clampSeekTarget`: below zero → `0`; above duration → duration; `null`
  duration → `null`; non-finite input → `null`.
- `playbackProgress`: `0` for unknown/invalid; `clamp01` otherwise.
- `seekTargetFromRatio`: ratio clamping and `null` without duration.
- `clampScrubSeekTarget` (step 7/D-1): stays a quarter-second short of the
  duration so a release on the last pixel cannot trigger iOS auto-advance;
  leaves ordinary positions alone; `null` without a trusted duration.
- `formatPlaybackDuration`: `mm:ss` and `—:—`.

`lib/recording-downloads.test.ts` covers (steps 6 + 6b, 15 tests):

- `parseContentLength`: case-insensitive lookup; missing/chunked/empty/zero/
  negative/non-numeric headers are "size unknown".
- `isCompleteDownload`: rejects a truncated file, accepts a file that reached
  the announced size, tolerates a larger file, and only enforces a size when
  one is actually known.
- `exportNameFor`: sermon title plus recording extension; neutral fallback for
  blank titles; illegal characters stripped; 80-character cap; default
  extension when the path has none.

## Preview Build (single QA pass)

A localhost dev build is not available (no USB), so the matrix below is run
once, on a preview build after Step 6, instead of after every step:

```bash
eas build --profile preview --platform ios
eas build --profile preview --platform android
```

Install via internal distribution, then work through sections A–E. Steps 1–6
close on automated checks + review; this build is the gate for Step 7.

## Manual QA Matrix

Run on the preview build installed on a physical iOS device and a physical
Android device. Mark each cell `pass`, `fail`, or `n/a` (with a reason).

Legend: ✅ pass · ☐ not run · ⚠️ partial (failed after a track switch on the
2026-12-02 build; D-1 is fixed in code and this row needs one re-run on the next
preview build).

**Android pass 2026-12-02** (preview build, runtime `0419f5fe…`): A, C, D, E
complete. B is marked ⚠️ because the seek bar desyncs when the user moves to a
different recording without stopping the first one. iOS has not been run yet.

### A. Duration display and unknown state

| # | Scenario | iOS | Android |
|---|---|---|---|
| A1 | "DELIVER ME FROM DEATH" total shows `76:34` (not `97663:11`, `448:17`) | ☐ | ✅ |
| A2 | A recording with a DB duration shows the same total in the metadata line and the scrubber | ☐ | ✅ |
| A3 | A recording with no DB duration: iOS shows `—:—`, no thumb, cannot be scrubbed | ☐ | n/a |
| A3b | A recording with no DB duration: Android shows `—:—` briefly, then the correct total; scrubbing works | n/a | ✅ |
| A4 | Elapsed time still updates for a recording with no DB duration | ☐ | ✅ |
| A5 | Mini-player progress matches the real position (not pinned near 0 on iOS) | ☐ | ✅ |

### B. Seeking

| # | Scenario | iOS | Android |
|---|---|---|---|
| B1 | Tap at ~25% / 50% / 75% seeks there; playback continues | ☐ | ⚠️ |
| B2 | Drag from the touch point; preview follows the finger; one seek on release | ☐ | ⚠️ |
| B3 | Drag to the far right: lands at the end, does **not** auto-advance | ☐ | ⚠️ |
| B4 | Rewind-15 at `0:00` stays at `0` | ☐ | ⚠️ |
| B5 | Forward-15 near the end clamps to the total | ☐ | ⚠️ |
| B6 | Tap/drag on `—:—` does nothing (no seek, no crash) | ☐ | ⚠️ |
| B7 | Screen reader: bar is "adjustable"; increment/decrement moves ±15 s | ☐ | ⚠️ |

### C. Metadata and queue

| # | Scenario | iOS | Android |
|---|---|---|---|
| C1 | Start A, press Next → title, artwork, date, duration, mini player show B | ☐ | ✅ |
| C2 | Press Previous → back to A | ☐ | ✅ |
| C3 | Let a short recording finish → auto-advance, UI follows | ☐ | ✅ |
| C4 | Tap A, then tap B while A plays → B shown immediately | ☐ | ✅ |
| C5 | Stop → full player and mini player disappear | ☐ | ✅ |
| C6 | Admin deletes the currently playing recording → playback stops cleanly | ☐ | ✅ |

### D. Cache and downloads

| # | Scenario | iOS | Android |
|---|---|---|---|
| D1 | Download a recording → completes, plays locally, share/save unchanged | ☐ | ✅ |
| D2 | Kill the app mid-download → relaunch → not treated as downloaded; play streams or re-downloads | ☐ | ✅ |
| D3 | A previously cached recording re-caches once into the v2 directory, then is instant | ☐ | ✅ |
| D4 | No `.part` file is ever returned as a playable local file | ☐ | ✅ |
| D5 | Download failure (airplane mode) degrades to streaming, no crash | ☐ | ✅ |

### E. Roles and regression

| # | Scenario | iOS | Android |
|---|---|---|---|
| E1 | Guest: Library rows still show the lock overlay; the player never opens | ☐ | ✅ |
| E2 | Guest: no token/room/recording access is introduced | ☐ | ✅ |
| E3 | Member: full play/seek/next/previous/stop flow | ☐ | ✅ |
| E4 | Admin: existing publish/delete rows and upload flows unchanged | ☐ | ✅ |
| E5 | Bible and Books views unaffected by player changes | ☐ | ✅ |
| E6 | No new native permission, config plugin, or dependency | ☐ | ✅ |

## Defect D-1 — seek desync after switching tracks (found 2026-12-02, fixed 2026-12-02)

**Symptom (reported).** Play recording A, then tap recording B without stopping:
B's audio starts, but the scrubber is wrong — the elapsed label can show a time
larger than the new total (reported as "555 out of 120"), and a tap on the bar
can seek past the end of the file. The bar and the "Now Playing" detail do not
switch cleanly from A to B.

**Cause (code, not device-specific).** `RecordingPlayerProvider` swaps
`currentRecording` to B immediately (before B's signed URL resolves), but keeps
serving A's live player status. During that window:

- `app/(tabs)/library.tsx` calls
  `resolveTrustedDuration(currentRecording, duration, Platform.OS)`. On Android
  the untrusted-duration branch accepts the player's own `status.duration`,
  which is still **A's** duration while B is loading — so the scrubber's total
  and its seek clamp are A's.
- `AudioProgressBar` renders `displayedTime = currentTime` (the raw prop) when
  not scrubbing. `currentTime` is still A's position, so the elapsed label can
  exceed the new total. Only the thumb is clamped (`playbackProgress`), not the
  label.
- The scrubber reset its held position on `[duration]` change only, so when A
  and B happened to share a duration, the post-seek hold was not cleared.
  Nothing reset `isScrubbing` on a track change.
- `commitSeek` was captured once by the `PanResponder` created in a `useRef`,
  closing over the `duration` value from the first render (null), so the held
  position was never applied after mount.
- Underneath all of it, `loadRecording` had no request identity: a slow signed
  URL for A could resolve after the user had already chosen B and overwrite the
  audio, index, and metadata (or start playback after Stop).

**Fix (2026-12-02).**

- `components/recording/recording-player-provider.tsx`: every load takes a
  monotonic `loadToken`; anything resolving after a newer load or after `stop()`
  is discarded before it can touch the player or the UI. `stop()` also bumps the
  token and clears the queue so Next/Previous cannot resume it.
- `app/(tabs)/library.tsx`: while `loadingId` is set, the native duration is
  withheld from `resolveTrustedDuration` and the native position is not used, so
  the new row shows its own DB duration (or `—:—`) instead of A's status.
  Rows are highlighted by recording id, not by queue index.
- `components/recording/AudioProgressBar.tsx`: new `sourceKey` resets scrub and
  pending state on a track change; `commitSeek` reads `durationRef`; the
  displayed elapsed time is clamped to the trusted duration; scrub, ±15 s, and
  accessibility seeks all use `clampScrubSeekTarget` so a seek on the last pixel
  lands 0.25 s short of the end (no iOS `didJustFinish` auto-advance).
- `lib/recording-playback.ts`: `SCRUB_END_GUARD_SECONDS` +
  `clampScrubSeekTarget`, unit-tested.

**Verification.** `npm test` 132/132 (13 suites), `npm run typecheck` clean,
`npm run lint` 0 errors. Device re-run of section B is the remaining check.

## Accepted Limitations (record, do not "fix" here)

- **iOS Ogg/Opus timeline:** AVFoundation still mis-times Ogg/Opus
  (Apple WebKit bug 293310). A seek may land late on iOS until the backend
  media upgrade (B2, AAC/`.m4a`). L-4 guarantees it never jumps to the end and
  never displays a fabricated total.
- **96 recordings show `—:—` on iOS:** they have no `duration_seconds` in the
  database; B1 (duration completeness) resolves the iOS gap. Android's player
  still reports its own correct duration after load, and the library list stays
  database-only on both platforms. This is the agreed, honest state.
- **One re-cache per recording:** the cache-directory bump to v2 re-fetches
  previously cached recordings once.

## Out of Scope (verified untouched)

- `supabase/functions/**` (egress, reconcile, recording start/stop).
- Migrations, schema, RLS, storage policies, `recordings` bucket.
- `live_podcasts` data, duration backfill, Ogg→AAC migration.
- Native dependencies, config plugins, permissions, app binaries.
- Guest playback/join/recording behaviour.

## Final Sign-Off

- [ ] All steps complete and logged.
- [ ] Automated checks green.
- [ ] Manual matrix complete on iOS and Android.
- [ ] Accepted limitations recorded.
- [ ] `INDEX.md` and `specs/roadmap.md` updated.
- [ ] No security regression; guest/member/admin behaviour preserved.
- [ ] L-4 marked done.
