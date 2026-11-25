# Plan — Library Playback Reliability (L-4)

**Status:** Proposed (2026-11-24). Awaiting frame + plan approval.
**Roadmap phase:** Phase 11 — Library Revamp (L-4)
**Frame:** [`frame.md`](./frame.md)

## Approach

Client-only hardening, delivered one gated step at a time. The player stops
treating the native `status.duration` as truth, exposes an explicit
"duration unknown" state, clamps every seek, implements real tap-to-seek, keeps
metadata in sync with the queue, and validates local cache/download files.

**Rejected alternative:** fix it in one pass. This player is the most
user-visible surface in the app and the failure mode is "jumps to the end";
landing six interacting changes together would make a regression impossible to
isolate. Each step below leaves the app shippable.

**Rejected alternative:** backend format change / native decoder inside L-4.
That changes egress, storage, and possibly app binaries, needs its own security
and cost decisions, and is intentionally a separate mini-feature (B1 duration
completeness, B2 Ogg→AAC/`.m4a`). L-4 must land first and stand alone.

**Accepted limitation:** on iOS, Ogg/Opus seek accuracy remains approximate
until B2. L-4 guarantees labels are honest and a bad number can never fling
playback to the end.

## Implementation Protocol (applies to every step)

1. **Explain first.** Before touching code, present the step in plain language:
   what we are trying to achieve, the concrete problem it removes, the risk,
   and exactly what the user should check at the final preview build.
2. **Wait for an explicit go.** No implementation until the user says to
   proceed with that step. Approval of the frame/plan does **not** approve the
   steps.
3. **One step only.** Touch only the allowlisted files for that step. No
   opportunistic refactors, no batching, no "while I'm here" changes.
4. **Keep it shippable.** After each step the app must build and behave at
   least as well as before.
5. **Checks after each step.** `npx tsc --noEmit`, `npm run lint`,
   `npm test` (new tests where the step adds logic). Report the results.
6. **Device QA is deferred.** The user cannot run a localhost dev build (no
   USB), so steps are not gated on per-step device testing. Each step closes on
   automated checks plus a review of the diff. The manual QA matrix runs once on
   a preview build (`eas build --profile preview`) after Step 6, recorded in
   Step 7.
7. **Commit per step.** One commit per approved step, message
   `fix(library): L-4 step N — <what>`.
8. **Stop if reality contradicts this plan.** If a file, API, or assumption
   differs from what is written here, stop and report before improvising.
9. **Never** touch backend functions, migrations, RLS, storage policies,
   egress configuration, or dependencies in L-4.
10. **Record.** After each step, append the outcome to `verification.md`
    (step log + checks + any manual QA done).

## Steps (a gate before each)

Device checks listed under each step are the QA script for the final preview
build. They are recorded here so nothing is forgotten, but they are not a
mid-step gate: a step closes on automated checks + review, and the preview
build validates the combined result.

### Step 1 — Pure playback helpers + tests

**Goal in plain terms:** put the "rules" of playback in one small, testable
file before any screen uses them, so the risky logic is proven in isolation
instead of being discovered on a phone.

**Problem it solves:** the duration/seek rules currently live inline in
components, mixing "what is true" with "how it is drawn". That is why a bad
native number flows straight into seek math. One tested module gives every
screen the same answer.

**Work**

- New `lib/recording-playback.ts`:
  - `isAppleNativeAudioPath(filePath)` — true for `.m4a`, `.mp3`, `.aac`,
    `.wav`, `.mp4`; false for `.ogg`/unknown.
  - `isUsableDuration(value)` — finite, `> 0`.
  - `resolveTrustedDuration(recording, playerDuration, platform)` —
    DB `duration_seconds` → Android player duration for any format →
    Apple-native player duration on iOS → `null`.
  - `clampSeekTarget(seconds, duration)` — `null` when no trusted duration;
    otherwise `clamp(0 … duration)`, rejecting non-finite input.
  - `playbackProgress(currentTime, duration)` — `0` when duration is
    null/invalid; otherwise `clamp01`.
  - `seekTargetFromRatio(ratio, duration)` — `null` without duration;
    otherwise `clamp01(ratio) × duration`.
  - `formatPlaybackDuration(seconds)` — `mm:ss`, or `—:—` when `null`.
- New `lib/recording-playback.test.ts` covering: DB wins over player; `.ogg`
  player duration is rejected on iOS but accepted on Android; `.m4a` player
  duration is accepted when the DB is empty; zero/negative/NaN/Infinity
  rejected; clamping above and below; ratio math; unknown formatting.

**Risk:** low — additive module, nothing imports it yet. The only real risk is
the trust rule itself: Android accepts any format's player duration, iOS only
the Apple-native list. Tests pin both branches.

**User verifies:** nothing on device yet. Review that the rule "DB first,
Apple-native player second, otherwise unknown" matches the agreed behaviour.

**Rollback:** delete the two new files.

**Allowlist:** `lib/recording-playback.ts`, `lib/recording-playback.test.ts`.

---

### Step 2 — Trusted duration and the unknown state

**Goal in plain terms:** every duration shown by the player (total label,
mini-player progress, ±15 limits) comes from one trusted value; if there is no
trusted value, show `—:—` and refuse to scrub instead of showing nonsense.

**Problem it solves:** today the metadata line uses the DB duration while the
scrubber uses the native player duration, so iOS can show `76:34` and
`97663:11` on the same screen. With no DB duration it shows only the garbage
number. This step removes the second source of truth.

**Work**

- `app/(tabs)/library.tsx`:
  - Compute
    `trustedDuration = resolveTrustedDuration(activeRecording, duration, Platform.OS)`.
    `duration` comes from the hook (`status.duration`) and is `0` until the
    player is ready, so with no DB value Android shows `—:—` briefly and then
    the correct total; iOS stays unknown for Ogg.
  - Pass it to `RecordingPlayerScreen`; mini-player progress uses
    `playbackProgress(currentTime, trustedDuration)`.
- `components/recording/RecordingPlayerScreen.tsx`:
  - Prop becomes `duration: number | null`.
  - Metadata line keeps the DB duration (omit when absent).
  - ±15 buttons clamp to `trustedDuration` and are disabled when it is `null`.
- `components/recording/AudioProgressBar.tsx`:
  - Prop becomes `duration: number | null`.
  - Right label uses `formatPlaybackDuration` → `—:—` when unknown.
  - When the resolved duration is unknown: no thumb, no pan handling, no seek;
    elapsed time still updates. (On Android this only happens before the player
    is ready or when its value is unusable; DB-less Ogg then gets a real
    duration.)
  - Internal math uses only the trusted duration.
- `hooks/useRecordingPlayer.ts`: no behaviour change in this step.

**Risk:** medium — first step that changes what users see. A recording with a
real DB duration must keep its total; an iOS `.ogg` without one must show
`—:—`, while Android keeps its own correct value once loaded. The library list
must stay unchanged (database-only). Guests never reach this screen, but
re-check the locked state afterwards.

**Preview-build QA (both platforms, member account):**

- "DELIVER ME FROM DEATH" total is `76:34` on iOS (the old `97663:11` values
  are gone).
- iOS: a recording whose database duration is null shows `—:—`, the thumb is
  gone, and tapping/dragging the bar does nothing; the elapsed time still
  counts.
- Android: the same null-duration recording shows `—:—` only for the moment
  before the player is ready, then shows its correct total and can be
  scrubbed.
- Android recordings with a DB duration are unchanged.

**Rollback:** revert the step commit; step 1 helpers remain unused.

**Allowlist:** `app/(tabs)/library.tsx`,
`components/recording/RecordingPlayerScreen.tsx`,
`components/recording/AudioProgressBar.tsx`.

---

### Step 3 — Seek clamping and the hook guard

**Goal in plain terms:** no seek may ask for a time outside the recording. A
tap or drag becomes a position between `0` and the trusted duration, never an
enormous value.

**Problem it solves:** the current scrubber computes `scrubProgress × duration`
with the native duration; on iOS that is hundreds of thousands of seconds.
AVPlayer clamps to the end, fires `didJustFinish`, and auto-advance makes it
look like the recording reloaded. Clamping removes the trigger.

**Work**

- `hooks/useRecordingPlayer.ts`: `seekTo` ignores non-finite or negative
  targets (defence in depth; no clamping to `status.duration`, which is the
  untrusted value).
- `components/recording/AudioProgressBar.tsx`: `finishScrub` uses
  `clampSeekTarget(ratio, duration)`; no seek when `null`.
- `components/recording/RecordingPlayerScreen.tsx`: ±15 use `clampSeekTarget`.

**Risk:** medium — seek is core behaviour. A too-aggressive clamp could pin
playback at `0` or the end; tests + the helper guard against that. Patch 1 in
`useRecordingPlayer` already sets seek tolerance; do not remove it.

**Preview-build QA (both platforms):**

- Drag near the end and release: playback lands at the end but does not
  auto-advance to the next recording.
- Press rewind at `0:00` and forward at the end: nothing goes negative or past
  the total.
- Normal mid-track drags still seek to the intended area.

**Rollback:** revert the step commit; duration/unknown state from step 2 stays.

**Allowlist:** `hooks/useRecordingPlayer.ts`,
`components/recording/AudioProgressBar.tsx`,
`components/recording/RecordingPlayerScreen.tsx`.

---

### Step 4 — Real tap-to-seek + accessibility

**Goal in plain terms:** tapping a point on the bar seeks to that point;
dragging starts from where the finger landed, not from the current playback
position.

**Problem it solves:** the bar only reads `gestureState.dx`, so a tap produces
zero movement and seeks to "current position". Visually it is a scrubber, so
users tap it and nothing happens (or, before step 3, it flung to the end). This
makes the gesture match the visual.

**Work**

- `components/recording/AudioProgressBar.tsx`:
  - On grant, read `nativeEvent.locationX / trackWidth` as the starting
    progress (clamped), not the live playback progress.
  - On move, `startProgress + dx / trackWidth`.
  - On release, seek once via `clampSeekTarget`.
  - Keep the live preview label and haptics.
  - Add `accessible`, `accessibilityRole="adjustable"`,
    `accessibilityValue` (min/now/max/text), and
    `accessibilityActions` increment/decrement of ±15 s with
    `onAccessibilityAction`.
  - No gesture when duration is `null`.

**Risk:** medium — gesture handling is easy to regress (thumb fighting the
finger, double seeks, missed taps). The existing decoupling of scrub position
from live status must be preserved. iOS seek landing may still be approximate
until B2; it must not jump to the end.

**Preview-build QA (both platforms):**

- Tap at ~25%, ~50%, ~75%: playback moves to roughly that point; no end-jump.
- Drag from the current position: preview follows the finger, one seek on
  release.
- With a screen reader, the bar reports "adjustable" and increment/decrement
  moves ±15 s.

**Rollback:** revert the step commit; clamped drag from step 3 remains.

**Allowlist:** `components/recording/AudioProgressBar.tsx`.

---

### Step 5 — Metadata follows playback

**Goal in plain terms:** the title, artwork, date, duration line, and mini
player always describe the recording you are actually hearing — including
after Next, Previous, and auto-advance.

**Problem it solves:** `activeRecording` is only set when a row is tapped.
When the hook advances, the audio changes but the screen keeps the old title
and artwork. That is why a bogus iOS seek looked like "the same recording
reloaded with a different duration".

**Work**

- `app/(tabs)/library.tsx`:
  - Destructure the hook's queue as `playerQueue` (the query data keeps its
    name) and derive
    `currentRecording = playerQueue[currentIndex ?? -1] ?? activeRecording`.
  - Use `currentRecording` for the full player, the mini player, and the
    mini-player progress; keep `activeRecording` as the "player is open" flag.
  - Ensure `handleStop` still clears both.
- `components/recording/RecordingPlayerScreen.tsx` and
  `components/recording/MiniPlayerBar.tsx`: no prop-shape change expected;
  confirm they render the derived recording.
- Re-check `handleDelete`'s `activeRecording?.id` comparison after the change.

**Risk:** medium — index drift if the filtered list changes while playing.
Mitigation: render from the hook's own queue (the list the player is actually
iterating), fall back to `activeRecording`, and never index out of bounds.
Do not auto-close the player on refetch.

**Preview-build QA (both platforms):**

- Start recording A, press Next → title/artwork/date/duration and mini player
  all show B.
- Press Previous → back to A.
- Let a short recording finish → it auto-advances and the UI follows.
- Tap row A, then tap row B while A plays → B is shown immediately.
- Stop → player and mini player disappear.

**Rollback:** revert the step commit; the player still plays, but metadata may
lag again.

**Allowlist:** `app/(tabs)/library.tsx`
(plus `components/recording/MiniPlayerBar.tsx` only if a prop fix is proven
necessary).

---

### Step 6 — Cache and download integrity

**Goal in plain terms:** a download that was interrupted can never be played
as if it were complete; the app downloads to a temporary file, checks it, and
only then puts it in place.

**Problem it solves:** `getLocalPlaybackUri` accepts any existing file and the
background cache skips anything that exists. A killed download leaves a
truncated `.ogg` that is replayed forever — the most plausible cause of
Android reading `55:04` for a ~3-hour file. It also protects the future
`.ogg`→`.m4a` migration from stale caches.

**Work**

- `lib/recording-downloads.ts`:
  - Bump the cache directory to `sermon-cache-v2/` so pre-fix files are
    ignored (the OS reclaims the old directory).
  - Download both tiers to `<final>.part`, tracking the expected byte count
    from the download progress/headers; verify the written size equals it
    before moving.
  - Delete any existing `.part` and final destination first, then
    `moveAsync` atomically.
  - `getLocalPlaybackUri` never returns a `.part` file and requires
    `size > 0`.
  - `deleteDownloadedRecording` removes the `.part` too.
  - Keep the MIME/extension map as-is (already supports `.m4a`).
- Do **not** change the download UI, sharing, or SAF save behaviour.

**Risk:** medium — a size check that is too strict (missing `Content-Length`,
chunked responses) would make every download fail. Mitigation: only enforce
when an expected size is actually known; otherwise accept a non-empty file
after a successful download. Disk errors must degrade to streaming, never to
a crash.

**Preview-build QA (both platforms):**

- Download a recording → it completes, plays locally, shares/saves as before.
- Kill the app mid-download → relaunch: the recording is not treated as
  downloaded; playing it streams (or re-downloads) instead of playing a
  truncated file.
- Play an old previously cached recording → it re-caches once into the v2
  directory (briefly streaming), then is instant again.

**Rollback:** revert the step commit; old cache directory and behaviour
return. No user data is deleted by the revert.

**Allowlist:** `lib/recording-downloads.ts`
(plus `lib/recording-downloads.test.ts` only if a pure size-validation helper
is extracted for testing).

---

### Step 7 — Verification, docs, and close

**Goal in plain terms:** prove the whole feature on both platforms and close
the record.

**Problem it solves:** step-gated work is only safe if the combined result is
verified and written down.

**Work**

- Run `npx tsc --noEmit`, `npm run lint`, `npm test`.
- Complete the manual QA matrix in `verification.md` (iOS + Android; guest,
  member, admin; next/previous/auto-advance; interrupted download; unknown
  duration).
- Record the accepted limitation (iOS Ogg seek accuracy until B2) and the
  `—:—` rows until B1.
- Update `specs/features/library-revamp/INDEX.md` (L-4 done) and
  `specs/roadmap.md` (Phase 11 status).

**Risk:** low. This step changes documentation only.

**User verifies:** the matrix results match what they see on their devices
before L-4 is marked done.

**Rollback:** documentation only; correct the record.

**Allowlist:** `specs/features/library-revamp/playback-reliability/verification.md`,
`specs/features/library-revamp/INDEX.md`, `specs/roadmap.md`.

---

## File Allowlist (whole feature)

- `lib/recording-playback.ts` *(new)*
- `lib/recording-playback.test.ts` *(new)*
- `lib/recording-downloads.ts`
- `hooks/useRecordingPlayer.ts`
- `components/recording/AudioProgressBar.tsx`
- `components/recording/RecordingPlayerScreen.tsx`
- `components/recording/MiniPlayerBar.tsx` *(only if step 5 proves it needed)*
- `app/(tabs)/library.tsx`
- `specs/features/library-revamp/playback-reliability/frame.md`
- `specs/features/library-revamp/playback-reliability/plan.md`
- `specs/features/library-revamp/playback-reliability/verification.md`
- `specs/features/library-revamp/INDEX.md`
- `specs/roadmap.md`

Anything else needs a plan amendment and approval first.

## Definition Of Done

- Frame, plan, and verification are current.
- `npm test`, `npm run typecheck`, `npm run lint` pass.
- The manual QA matrix is checked on iOS and Android, with guest/member/admin
  branches preserved.
- No backend, schema, RLS, storage-policy, egress, or dependency change.
- iOS no longer shows extreme totals or jumps to the end from a tap/drag.
- Unknown durations show `—:—` and cannot be scrubbed.
- Metadata follows the playing recording.
- Interrupted downloads are never playable as complete.

## Rollback (whole feature)

Revert L-4 commits in reverse order. Step 1 is additive and can stay. No data,
storage object, or backend state is created by L-4, so no recovery path is
needed beyond the code revert. Previously cached files in the old cache
directory are harmless and OS-reclaimable.
