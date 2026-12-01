# Plan — Library Media Format Upgrade (L-7)

**Status:** Approved (2026-11-27); implementation in progress — Steps 1–3 shipped
and deployed, Step 4 confirmed, manual QA pending on the single preview build.
**Roadmap phase:** Phase 11 — Library Revamp (L-7)
**Frame:** [`frame.md`](./frame.md)

## Approach

Move the recording egress from Ogg/Opus to AAC audio (in an MP4 container, per
LiveKit's egress capability surface), so that iOS's AVFoundation reports an exact
timeline and the native player can honestly be the authoritative duration source
for new recordings. Legacy Ogg recordings keep the L-4 trust policy.

**Decision (2026-11-27):** AAC-in-MP4 locked in as the L-7 format; MP3 rejected on
quality grounds for mixed speech+music content.

**Key research finding (2026-11-27, LiveKit docs / server-sdk v2.1.0):** the
egress `EncodedFileType` enum is `DEFAULT_FILETYPE(0) | MP4(1) | OGG(2) | MP3(3)`
— **there is no `AAC` member**. AAC audio is selected through codec settings
(`EncodingOptions.audioCodec = AudioCodec.AAC`, `audioBitrate: 128`, shown in the
LiveKit egress docs for composite egress), and realtime/WebRTC audio is stored as
Ogg/Opus. The L-7 file output is therefore an MP4 container holding AAC audio
(file type `MP4`). **Correction (2026-12-01):** egress appends the container
extension itself, so a `.m4a` filepath was written as `<ts>.m4a.mp4` while
`file_path` stored `<ts>.m4a` — playback then signed a key that did not exist.
The filepath is now extensionless (`<ts>.mp4`), and finalization stores the
filename LiveKit reports.

**Rejected alternative:** add a native decoder (ffmpeg/VLC) client-side to read
Ogg/Opus. Needs explicit approval + new build; does not fix the server-side
duration story and is superseded by moving off Ogg.

**Accepted limitation:** existing published Ogg objects are not re-encoded; they
keep the L-4 policy (iOS: database duration; Android: player).

## Implementation Protocol (applies to every step)

1. **Explain first.** Plain language: goal, problem, risk, what to verify.
2. **Wait for an explicit go.** Frame/plan approval does not approve steps.
3. **One step only.** Touch only the allowlisted files for that step.
4. **Keep it shippable.** After each step: `npx tsc --noEmit`, `npm run lint`,
   `npm test`, diff review.
5. **Device QA deferred** to the single preview build; steps close on automated
   checks + diff review.
6. **Commit per step.** `fix(library): L-7 step N — <what>`.
7. **Stop if reality contradicts this plan.**
8. **Never** change schema, RLS, storage policies, or the 3-hour egress cap
   behavior beyond the format swap.

## Steps (gate before each)

### Step 1 — Confirm the AAC egress configuration surface (read-only)

**Goal:** confirm, in code, how the egress service is configured to produce AAC
(audio codec + container) for file output, and what filename results.

**Work:** inspect `livekit-egress-ended` / `livekit-stop-recording` egress
options against the SDK surface (`EncodedFileOutput`, `EncodedFileType`, encoding
options).

**Result (2026-11-27, read-only):** confirmed.

- Current egress shape: `startRoomCompositeEgress(roomName, { file: EncodedFileOutput({ fileType: EncodedFileType.OGG, filepath, output: { case: 's3', … } }) }, { audioOnly: true })`.
- `EncodedFileType` has **no AAC** member (DEFAULT/MP4/OGG/MP3).
- `AudioCodec.AAC = 2` exists; `EncodingOptions` carries `audioCodec` (default
  `OPUS`) and `audioBitrate` (default 128); LiveKit docs show
  `startRoomCompositeEgress(roomName, outputs, { audioOnly: true, encodingOptions: new EncodingOptions({ audioCodec: AudioCodec.AAC, audioBitrate: 128 }) })`.
- Therefore AAC is expressible as: file type `MP4` + `audioCodec: AAC` + `audioBitrate` + audio-only output → AAC-in-MP4 (≈`.m4a`).

**Risk:** low (read-only).
**Rollback:** n/a.
**Allowlist:** none (docs/source read only).

### Step 2 — Backend egress: OGG → AAC (MP4 container) in `livekit-egress-ended`

**Status:** Done (2026-11-27) — shipped in commit `05c07a7`; deployed (egress-ended v3, start-recording v17; both AAC/MP4).

**Goal:** new recordings produce an AAC audio file rather than Ogg/Opus.

**Work:** set file type / audio codec accordingly; filename extension update.

**Risk:** medium (egress change; rollback = flip back to OGG).
**Rollback:** flip egress file type back to OGG.

**Allowlist:** `supabase/functions/livekit-egress-ended/index.ts`.

---

(Step ordering note: `livekit-stop-recording` writes the duration/ended_at and
references the file; any filename/status assumptions must be updated in step 2 as
part of the same change, per the one-step-only rule, or split into a separate step
with its own gate.)

### Step 3 — Duration-heal guards per format

**Status:** Done (2026-11-27) — shipped in commit `daf8907`; deployed (reconcile v13).

**Goal:** keep the heal truthful when durations now come from AAC files.

**Work:** adjust file-size plausibility per byte-rate for AAC; keep the 3-hour
egress cap guard.

**Allowlist:** `supabase/functions/livekit-reconcile-recordings/index.ts`.

### Step 4 — Client trust matrix for AAC

**Status:** Done (2026-11-27) — no code change needed; the existing client helpers
already accept AAC paths, covered by tests (see verification).

**Goal:** new AAC recordings resolve to player-authoritative duration on iOS and
Android; legacy Ogg keeps the L-4 policy.

**Work:** tests for AAC (iOS player trusted via Apple-native `.m4a`/`.mp4`;
Android player trusted); no behaviour change expected if the existing helpers
already accept `.m4a`/`.mp4`.

**Allowlist:** `lib/recording-playback.ts`, `lib/recording-playback.test.ts`.

## QA / success criteria pointers (full list in frame)

1. New AAC recording: iOS player-authoritative, accurate, no `—:—`.
2. Legacy Ogg: still plays via L-4 policy.
3. Tests/lint/typecheck pass; platform trust matrix covers AAC.
4. Preview build manual QA.

## Open items resolved vs. outstanding

- **Resolved (2026-11-27):** no `EncodedFileType.AAC`; AAC via codec/container
  (`EncodedFileType.MP4` + `AudioCodec.AAC`, bitrate 128, audio-only).
- **Resolved (2026-11-27):** LiveKit's audio-only composite egress accepts the
  codec settings; the resulting file is an MP4 container holding AAC, written
  under the `.m4a` filename.
- **Outstanding:** none for the step scope — the single preview-build manual QA
  pass remains before L-7 closes.

## Risks And Open Questions

- Egress capability uncertainty (partially resolved; Step 1 confirms).
- File-size guard calibration for AAC.
- New-vs-retroactive scope (decided in frame; legacy Ogg retained).
