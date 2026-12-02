# Verification — Media Format Upgrade (L-7)

**Status:** In progress — Steps 1–5 shipped and deployed 2026-12-01. Android
device QA 2026-12-02: new AAC accurate, legacy Ogg plays, roles preserved. The
long-recording rotation test and iOS remain open.
**Roadmap phase:** Phase 11 — Library Revamp (L-7)
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)

Implementation is step-gated. Steps 1–5 are implemented and shipped. Step 5
fixed a real playback outage: the egress filepath and the stored `file_path`
disagreed on the extension, so every AAC recording failed to sign. The manual
matrix is completed once on the single preview build before L-7 closes.

## Automated Checks

Run after **every** step; record the result.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ✅ clean (app graph; Deno functions not in scope) |
| Lint | `npm run lint` | ✅ 0 errors (32 pre-existing warnings) |
| Unit tests | `npm test` | ✅ 119/119 pass (12 suites) |
| Deno syntax | `npx esbuild <fn>/index.ts --loader:.ts=ts` | ✅ reconcile parses after Step 3 |

Backend step note: the Deno edge functions are not part of the Jest/TS app
graph, so their verification is code review, a syntax parse, the checks above,
and the live deploys recorded below.

## Step Log

| Step | What shipped | Checks | Commit | Date |
|---|---|---|---|---|
| 1 | Read-only: confirmed the AAC egress configuration surface (no `EncodedFileType.AAC`; AAC via codec/container) | ✅ — | — | 2026-11-27 |
| 2 | Backend egress: OGG → AAC (MP4 container) in `livekit-egress-ended` + `livekit-start-recording`; filename → `.m4a`; rotation egress gets AAC too | ✅ tsc ✅ lint ✅ test ✅ parse | `05c07a7` | 2026-11-27 |
| 3 | Duration-heal guards per format: per-format byte-rate floor (AAC ≈ 16,000 B/s at 128 kbps; legacy Ogg/Opus keeps 4,000 B/s) | ✅ tsc ✅ lint ✅ test ✅ parse | `daf8907` | 2026-11-27 |
| 4 | Client trust matrix for AAC: no code change needed; existing helpers/tests already accept AAC paths | ✅ tsc ✅ lint ✅ test | — | 2026-11-27 |
| 5 | Egress filename fix: extensionless filepath (`<ts>.mp4`), finalize/reconcile store LiveKit's reported filename; 3 legacy `.m4a` rows healed to `.m4a.mp4` | ✅ tsc ✅ lint ✅ test (119/119) ✅ deploy v19/v5/v15 | `197e3fd` | 2026-12-01 |

## Step 2 — Backend egress: Ogg → AAC (MP4 container) (2026-11-27)

**Goal:** new recordings produce an AAC audio file rather than Ogg/Opus, so iOS
AVFoundation gets an exact timeline and the player can honestly be the
authoritative duration source for new recordings.

**Result (2026-11-27, Steps 1 + 2):**

- Step 1 (read-only): confirmed against the LiveKit server-sdk v2 surface that
  `EncodedFileType` has no `AAC` member; AAC arrives via codec settings
  (`EncodingOptions.audioCodec = AudioCodec.AAC`, `audioBitrate: 128`) with the
  `MP4` container. The L-7 file output is therefore an MP4 container holding AAC
  (the AAC-in-MP4 equivalent of `.m4a`).
- Step 2 (shipped, commit `05c07a7`): both the start-recording egress and the
  rotation egress in `livekit-egress-ended` now emit
  `{ audioOnly: true, encodingOptions: { audioCodec: AAC, audioBitrate: 128 } }`
  with `EncodedFileType.MP4`, filename `<podcastId>/<ts>.m4a`.

**Deployed:** `livekit-egress-ended` v3 (was 2), `livekit-start-recording` v17
(was 16) — both ACTIVE, `verify_jwt` false / true respectively.

## Step 3 — Duration-heal guards per format (2026-11-27)

**Goal:** keep the heal truthful when durations now come from AAC files.

**Work:** replaced the flat byte-rate floor with a per-format floor in
`livekit-reconcile-recordings`:

- AAC (`m4a` / `mp4` / `aac`) → ≈16,000 B/s (AAC at the 128 kbps the egress emits).
- Legacy Ogg/Opus → conservative 4,000 B/s floor (unchanged).
- Missing/unreadable object → unverifiable → never written.

**Deployed:** `livekit-reconcile-recordings` v13 (was 12) — ACTIVE.

## Step 4 — Client trust matrix for AAC (2026-11-27)

Confirmed against `lib/recording-playback.ts` and
`lib/recording-playback.test.ts`:

- Apple-native extensions accepted for the iOS player (`.m4a`, `.mp4`, `.aac`,
  `.mp3`, `.wav`); Ogg/Opus (`.ogg`, `.opus`) rejected on iOS.
- Android trusts its own player duration for any supported format.
- New AAC rows: the finalize path (L-6) writes `duration_seconds` from the
  egress end; the player value is accepted via the Apple-native path on iOS and
  via Android's own parsing.

No behaviour change was required — the existing helpers already cover AAC.

## Step 5 — Egress filename mismatch: `.m4a` vs `.m4a.mp4` (2026-12-01)

**Symptom:** the two most recent (AAC) recordings loaded indefinitely and never
started. Tapping a legacy Ogg afterwards appeared to "fix" them: it showed a
pause state because the library fell back to the Ogg that was still playing.

**Root cause (confirmed in the live project):** `EncodedFileType.MP4` makes
egress append `.mp4` to the configured filepath. The backend configured
`<ts>.m4a`, so Storage holds `<ts>.m4a.mp4`, while `podcast_recordings.file_path`
stored `<ts>.m4a`. `getRecordingSignedUrl()` therefore signed a key that does not
exist, returned `null`, and `player.replace()` was never reached. Every older row
is `.ogg`, where configured name and object name agree — which is why only the
two new recordings failed.

**Data heal (applied once, 3 rows, guarded by object existence):**

| Recording | Old `file_path` | New `file_path` |
|---|---|---|
| `304e0a0c-1d08-4d09-9084-fd7c5f75249a` (2026-11-30) | `f4041e87…/1796079503861.m4a` | `…1796079503861.m4a.mp4` |
| `4703e58a-75c9-45a5-8c14-4bf6bc98b1df` (2026-11-29) | `b94f192c…/1795983178496.m4a` | `…1795983178496.m4a.mp4` |
| `6a0d226f-d217-43e1-a5f9-b160774e1540` (2026-11-28, unpublished) | `07c7e96d…/1795867250118.m4a` | `…1795867250118.m4a.mp4` |

The UPDATE only ran where the object was missing under the old name and present
under the new one; it returned the three rows above. Post-heal check: **0** rows
remain whose `file_path` has no matching storage object among `.m4a` paths.

**Code fix (commit `197e3fd`):**

- `livekit-start-recording`: the egress filepath is now extensionless
  (`<podcastId>/<ts>`); the inserted row stores `<ts>.mp4`.
- `livekit-egress-ended`: `resultFilename()` reads the authoritative filename
  from `fileResults[].filename` (legacy `file.filename` fallback) and writes it
  to `file_path` at finalization; the rotation egress uses the same extensionless
  base.
- `livekit-reconcile-recordings`: the egress map carries the final filename, and
  rows finalized by the reconciler overwrite `file_path` with it. Finalization
  paths remain idempotent (`status = 'recording'` guard).

**Checks:** `npm run typecheck` clean; `npm test` 119/119 in 12 suites;
`npm run lint` 0 errors / 32 pre-existing warnings.

**Deployed and verified** (source re-read from the deployed function):

| Function | Version | `verify_jwt` | Marker check |
|---|---|---|---|
| `livekit-start-recording` | 19 (was 17) | `true` | `filepath: fileBase`, `file_path: filePath` ✅ |
| `livekit-egress-ended` | 5 (was 3) | `false` | `resultFilename`, `fileResults`, `file_path = actualFilePath` ✅ |
| `livekit-reconcile-recordings` | 15 (was 13) | `false` | `fileResults?.find`, `file_path = egressInfo.filename` ✅ |

**Not run:** the reconciler was not invoked after deploy. It would backfill
`duration_seconds` on 80 completed rows, which is a separate data write and needs
its own approval.

**Remaining QA:** device test of the two healed recordings (Android) — first play
streams; the background cache should then make replays local. If an MP4 is not
fast-start, first playback may still buffer; that would be a separate finding,
not this path bug.

**Separate pre-existing issue (not fixed, out of scope):** 9 `.ogg` rows (5 of
them `publish = true`) point at storage objects that no longer exist — e.g.
`fc6935b6…/1778866696179.ogg` while the folder holds `1778864828517.ogg` only.
These recordings cannot play for the same reason (signing fails), but they were
not part of L-7 and removing or re-pointing rows needs explicit approval.

## Deployment Record

| Function | Version | `verify_jwt` | Byte check vs. local file |
|---|---|---|---|
| `livekit-start-recording` | 19 | `true` | ✅ deployed Step 5 (typed upload, extensionless base) |
| `livekit-egress-ended` | 5 | `false` | ✅ deployed Step 5 (typed upload, filename from `fileResults`) |
| `livekit-reconcile-recordings` | 15 | `false` | ✅ deployed Step 5 (typed upload, filename from `fileResults`) |

Superseded: `livekit-start-recording` 17, `livekit-egress-ended` 3,
`livekit-reconcile-recordings` 13 (Steps 2–3, `.m4a` filepath).

## Manual QA Matrix (deferred to the single preview build)

- [x] New AAC recording: iOS player-authoritative, accurate, no `—:—`. — Android
      confirmed 2026-12-02 (the two healed recordings play and report correctly);
      iOS still to confirm.
- [x] Legacy Ogg: still plays via L-4 policy. — Android, 2026-12-02.
- [ ] Long AAC recording (>3 h): over-cap run finalizes part 1 (no 500) and
      rotates part 2 (L-6 live QA + L-7 preview QA). Not testable yet — no
      session has run past the cap since the fix.
- [x] Guest/member/admin behaviour preserved. — Android, 2026-12-02, with the
      sign-out caveat recorded in `library-experience/verification.md` (D-2).

## Accepted Limitations

- Legacy Ogg objects are not re-encoded; they keep the L-4 policy.
- The byte-rate guard is a lower bound, not a measurement (same as L-6).

## Final Sign-Off

- [x] Steps 1–3 implemented and logged.
- [x] Automated checks green.
- [x] Deployed functions are ACTIVE and byte-identical to the reviewed source
      (typed uploads).
- [x] Step 4 verified in code/tests; no behaviour change required.
- [ ] Manual matrix checked — 3 of 4 rows on Android 2026-12-02; the >3 h
      rotation row and iOS are open.
- [ ] L-7 marked done (pending the rotation run).
