# Frame — Library Playback Reliability (L-4)

**Status:** Proposed (2026-11-24). Implementation is step-gated: no code starts
until this frame and `plan.md` are approved, and each plan step is released
individually.
**Roadmap phase:** Phase 11 — Library Revamp (L-4)
**Feature slug:** `playback-reliability` under `specs/features/library-revamp/`

## Problem

The Library's full-screen recording player is unreliable on iOS:

1. **Wrong total duration.** The scrubber's total label shows values like
   `97663:11`, `448:17`, `12420:29`, `3401:06` instead of the real length
   (`76:34`, `55:04`). The same screen can show two different totals: the
   metadata line uses the database value, the scrubber uses the native player's
   value.
2. **Tapping the scrubber can jump to the end.** A tap or tiny drag computes a
   seek target from the player's duration; when that duration is garbage, the
   target is enormous and the player clamps to the end. That fires
   `didJustFinish`, which auto-advances to the next recording — so it looks
   like the recording "reloaded" with yet another wrong duration.
3. **Tap-to-seek is not implemented.** The scrubber only accumulates finger
   movement (`dx`); tapping anywhere does not seek to the tapped point, on
   either platform.
4. **Stale metadata after next / previous / auto-advance.** The audio changes,
   but the player and mini player keep showing the recording that was
   originally tapped.
5. **Truncated downloads can be played.** An interrupted cache/download leaves
   a partial file that is treated as complete, and it is never re-downloaded.
   This is the most plausible cause of short readings such as `55:04` on
   Android for a file that is really ~3 hours.

**Root cause on iOS (verified, out of scope to fix here):** all recordings are
Ogg/Opus. iOS playback goes through AVPlayer (`expo-audio/ios/AudioPlayer.swift`
returns `currentItem.duration.seconds`), and AVFoundation mis-computes Ogg/Opus
duration (estimates from bitrate/size, ignores granule positions — Apple WebKit
bug 293310). Android's Media3/ExoPlayer parses the same files correctly.

L-4 cannot remove the AVFoundation bug. It stops the app from trusting the
player's lie, makes the UI honest, and prevents the bug from becoming a
jump-to-end or a false "reload". The real fix is a separate backend media
upgrade (AAC/`.m4a`): duration completeness (B1) and format migration (B2).

## Outcome

When L-4 is done:

- The scrubber's total is the database duration when one exists. When none
  exists, the player uses its own duration only where that platform is
  trustworthy: Android may show its correct Ogg duration once the recording is
  loaded; iOS shows `—:—` and disables scrubbing (no garbage numbers, no false
  progress).
- The library list is unchanged: it shows a duration only when the database
  has one. L-4 does not add duration metadata to list rows.
- No seek can exceed the trusted duration. A tap can no longer fling playback
  to the end.
- Tapping the bar seeks to the tapped position; dragging starts from the touch
  point, with the same live preview and haptics.
- The player and mini player always show the recording that is actually
  playing, including after next, previous, and auto-advance.
- An interrupted cache/download can never be played as if complete; stale
  possibly-truncated caches from before this change are ignored.
- Android behaviour is unchanged or improved; guest/member/admin behaviour is
  preserved; guests still cannot open the player.

## Scope

- New pure helpers + unit tests: extension check, platform-aware trusted
  duration resolution, seek clamp, progress, seek target.
- `app/(tabs)/library.tsx`: compute trusted duration; derive the displayed
  recording from the playing queue/index; mini-player progress.
- `components/recording/RecordingPlayerScreen.tsx`: trusted duration prop,
  unknown-duration state, ±15 clamps.
- `components/recording/AudioProgressBar.tsx`: `duration: number | null`,
  disabled/unknown rendering, tap-to-seek via `locationX`, drag from touch
  point, accessibility (adjustable).
- `hooks/useRecordingPlayer.ts`: hard guard in `seekTo` (ignore non-finite or
  negative targets).
- `lib/recording-downloads.ts`: `.part` downloads, size validation, atomic
  rename, cache-directory version bump, ignore `.part` files.

## Out of Scope

- **Backend media upgrade** — duration backfill/reconcile fix (B1) and
  Ogg→AAC/`.m4a` egress + migration (B2). Separate mini-feature; chosen as a
  separate triad. L-4 does not change egress, storage, schema, RLS, or edge
  functions.
- Native Ogg/Opus decoder dependencies (VLC/ffmpeg) — would need explicit
  approval and a new build.
- Granule-level Ogg duration parsing in the client.
- Visual redesign of the player; changing guest keyboard behaviour; books or
  Bible features.
- Fixing the 96 recordings that are missing durations in the database — the
  UI shows `—:—` until B1 lands.

## Constraints

- File allowlist from `plan.md` only.
- No new dependencies; no native changes; no backend deploys in L-4.
- Preserve guest/member/admin branches and the existing visual language
  (`.agents/rules/ui-and-navigation.md`).
- Duration trust is platform-aware: Android's ExoPlayer parses Ogg correctly
  and may supply the player duration when the database has none; iOS
  AVFoundation may not. This applies once a recording is loaded in the player,
  not to the library list.
- Tests must be deterministic and must not touch the network or the live
  Supabase project (`.agents/rules/testing-and-release.md`).
- One step at a time, with a plain-language explanation and explicit approval
  before each step (see `plan.md` → Implementation Protocol).
- Manual QA is consolidated into one preview build after the code steps (no
  localhost dev build is available); steps close on automated checks and a
  diff review.

## Evidence

Verified 2026-11-23 via Supabase MCP + source inspection:

| Recording | DB `duration_seconds` | Session start→end | File | Android | iOS |
|---|---|---|---|---|---|
| DELIVER ME FROM DEATH | **4594 (76:34)** | 4601 s | 74.2 MB ≈ 129 kbps → 4594 s | 76:34 ✓ | 97663:11 / 448:17 ✗ |
| THE SHORTCUT OF RIGHTEOUSNESS | **NULL**, `ended_at` NULL | 12,315 s (3h25m) | 175.1 MB ≈ 129 kbps → **~3h** (3h egress cap) | 55:04 (suspect) | 12420:29 / 3401:06 ✗ |

- All 236 recording objects are `.ogg`; egress is configured
  `EncodedFileType.OGG` (`supabase/functions/livekit-start-recording/index.ts`).
- 96 of 235 `completed` recordings have both `duration_seconds` and `ended_at`
  NULL (61 published). Reconcile finalises fallback rows without duration
  (`supabase/functions/livekit-reconcile-recordings/index.ts` step 4) — B1.
- `expo-audio/ios/AudioPlayer.swift:36-37` → `currentItem?.duration.seconds`;
  Android uses `androidx.media3`.
- `components/recording/AudioProgressBar.tsx` uses only `gestureState.dx`
  (no `locationX`) and seeks with `scrubProgress * duration`.
- `app/(tabs)/library.tsx` sets `activeRecording` only in `handlePlay`; nothing
  syncs it with the hook's `currentIndex`.
- `lib/recording-downloads.ts` downloads directly to the playable path and
  treats any existing file as complete.
- Apple WebKit bug 293310: Ogg/Opus duration is estimated from bitrate/size;
  the timeline itself can be scaled. Still present in Safari 26.1 / macOS 27
  beta per the bug's latest comments.

## Success Criteria

A human can confirm all of the following on a real device:

1. iOS, "DELIVER ME FROM DEATH": the total reads `76:34`, not `97663:11`.
2. Tapping the bar at roughly 50% moves playback there and never ends the
   track. (Before B2 the landing point may still be approximate on iOS; it must
   not jump to the end.)
3. On iOS, a recording with no database duration shows `—:—`, no thumb, and
   cannot be scrubbed; elapsed time still updates. On Android the same
   recording shows the player's correct total once it has loaded.
4. Next / previous / auto-advance updates the title, artwork, date, and
   duration line in both the full player and the mini player.
5. Killing the app mid-download leaves nothing playable; a later play
   re-fetches instead of playing a truncated file.
6. Android: everything above plus exact seeks; no regression.
7. `npx tsc --noEmit`, `npm run lint`, `npm test` pass.
8. Guest: Library locked overlay unchanged; the player never opens.

## Risks And Open Questions

- **iOS seek accuracy stays approximate until B2.** L-4 can stop the extreme
  jumps but cannot correct AVFoundation's Ogg timeline. This is accepted and
  recorded in `verification.md`.
- **96 recordings show `—:—` on iOS until B1.** The library list still shows no
  duration for those rows (it is database-only), and Android's player shows its
  own correct duration after load. Intentional; better than a lie.
- **Cache directory bump** (v2) forces one re-download of previously cached
  recordings. Old files stay in the old cache dir until the OS reclaims them.
- **Shared components:** `AudioProgressBar` is used only by the recording
  player today; `useRecordingPlayer` is Library-only. Verify no other importer
  before each step.
- **Step-gated delivery** means several sessions; each step must leave the app
  shippable.
- No open decisions remain for L-4. B1/B2 decisions (egress vs transcode,
  worker, retention, bitrate) belong to the separate mini-feature.
