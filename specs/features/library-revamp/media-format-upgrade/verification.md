# Verification — Media Format Upgrade (L-7)

**Status:** In progress — Steps 1–3 shipped and deployed (2026-11-27); Step 4 confirmed against the client helpers/tests; manual QA deferred to the single preview build; sign-off pending.
**Roadmap phase:** Phase 11 — Library Revamp (L-7)
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)

Implementation is step-gated. Steps 1–3 are implemented and shipped; Step 4 was
confirmed against the existing client surface with no behaviour change required.
The manual matrix is completed once on the single preview build before L-7 closes.

## Automated Checks

Run after **every** step; record the result.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ✅ clean (app graph; Deno functions not in scope) |
| Lint | `npm run lint` | ✅ 0 errors (32 pre-existing warnings) |
| Unit tests | `npm test` | ✅ 63/63 pass (6 suites) |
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

## Deployment Record

| Function | Version | `verify_jwt` | Byte check vs. local file |
|---|---|---|---|
| `livekit-start-recording` | 17 | `true` | ✅ deployed Step 2 (typed upload) |
| `livekit-egress-ended` | 3 | `false` | ✅ deployed Step 2 (typed upload) |
| `livekit-reconcile-recordings` | 13 | `false` | ✅ deployed Step 3 (typed upload) |

## Manual QA Matrix (deferred to the single preview build)

- [ ] New AAC recording: iOS player-authoritative, accurate, no `—:—`.
- [ ] Legacy Ogg: still plays via L-4 policy.
- [ ] Long AAC recording (>3 h): over-cap run finalizes part 1 (no 500) and
      rotates part 2 (L-6 live QA + L-7 preview QA).
- [ ] Guest/member/admin behaviour preserved.

## Accepted Limitations

- Legacy Ogg objects are not re-encoded; they keep the L-4 policy.
- The byte-rate guard is a lower bound, not a measurement (same as L-6).

## Final Sign-Off

- [x] Steps 1–3 implemented and logged.
- [x] Automated checks green.
- [x] Deployed functions are ACTIVE and byte-identical to the reviewed source
      (typed uploads).
- [x] Step 4 verified in code/tests; no behaviour change required.
- [ ] Manual matrix checked (single preview build, pending).
- [ ] L-7 marked done (pending the preview-build QA pass).
