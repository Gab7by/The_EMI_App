# Frame — Library Media Format Upgrade (L-7)

**Status:** Approved (2026-11-27); implementation in progress — Steps 1–3 shipped
and deployed, Step 4 confirmed against the client helpers/tests, manual QA pending
on the single preview build.
**Roadmap phase:** Phase 11 — Library Revamp (L-7)
**Feature slug:** `media-format-upgrade` under `specs/features/library-revamp/`

## Problem

L-4 (playback reliability) could not remove the root cause of wrong playback
durations on iOS: all recordings are Ogg/Opus, and AVFoundation mis-computes the
Ogg/Opus timeline (estimates from byte size/bitrate, ignores granule positions —
Apple WebKit bug 293310; `expo-audio` iOS backend reads
`currentItem.duration.seconds`).

The consequence is that the player cannot be treated as authoritative while the
backend emits Ogg. L-4 therefore made the database value authoritative on iOS and
the player value authoritative only on Android (or on Apple-native formats), and
the library list is database-only.

Verified in this session (2026-11-26/27): Morning Glory (2026-11-26) reported
`duration_seconds` **3938** (65:38) while the player read **711** (11:51) — the
player implied ~710 kbps for a ~128 kbps Opus file; the stored object
(63,151,440 bytes) corroborates the database value (65:07 at 128 kbps). The same
pattern held for Fresh Oil and Morning Glory (23 Nov). Separately, the "very small
durations" users saw were traced to truncated local cache files (pre-atomic
download code); cache clearing fixed it locally, and the fix is already in the
L-4 branch (`c0a9aef` atomic writes, `6ad47cd` cache-dir bump).

The real fix is therefore not another client workaround: **stop emitting Ogg and
emit AAC** so that iOS's AVFoundation gets a natively-timed stream and the player
can honestly be authoritative.

## Outcome

When L-7 is done:

- New recordings egress as AAC audio in an MP4 container
  (`EncodedFileType.MP4` + `AudioCodec.AAC`) under the same private `recordings`
  bucket layout. Egress appends the container extension itself, so the stored
  object is `<live-podcast-id>/<timestamp>.mp4`. (Verified 2026-12-01: the
  original `<timestamp>.m4a` filepath was actually written as
  `<timestamp>.m4a.mp4`, which broke playback — see `verification.md`.)
- On iOS, an AAC recording loads with the player as the trusted duration source;
  on Android, the player is trusted for AAC too. The database value remains the
  fallback / display value, exactly as L-4 designed.
- Legacy Ogg recordings keep working through the L-4 policy (iOS: database
  value; Android: player). No regression, no migration of old objects.
- The library list stays database-only; list durations do not change.

## Scope

- `supabase/functions/livekit-egress-ended/index.ts`: egress output file type
  OGG → MP4/AAC. The filepath is extensionless; egress writes `<ts>.mp4`, and
  finalization stores the filename LiveKit reports in `fileResults`.
- `supabase/functions/livekit-stop-recording/index.ts`: any filename or status
  assumptions that assume `.ogg`.
- Duration-heal guards: re-derive the file-size plausibility check for AAC byte
  rate; keep the 3-hour egress cap guard.
- Client: minimal/no change expected (already Apple-native-aware for `.m4a`);
  only touch if the egress change surfaces a gap.
- Tests: extend the platform-trust matrix with AAC rows (iOS AAC → player;
  Android AAC → player; Ogg legacy unchanged).

## Out of Scope

- Retroactive re-encode of existing Ogg recordings into AAC. Legacy Ogg objects
  stay in place and continue through the L-4 trust policy.
- Any schema, RLS, storage-policy, or egress-cap change beyond the format swap.
- Native decoder additions (ffmpeg/VLC) — would need explicit approval and a new
  build.
- Phase 12 data/storage cleanup work (orphaned files, stuck rows, missing
  published files).

## Constraints

- File allowlist from `plan.md` only.
- No schema/RLS/storage-policy changes; the `recordings` bucket stays private
  (authenticated read, admin delete).
- No new dependencies; no native changes; no guest behavior change.
- Preserve guest/member/admin branches and the existing visual language.
- Duration trust remains platform-aware and keyed per recording via
  `file_path`; must not break the legacy Ogg path.
- Tests deterministic, no network/live Supabase access.
- One step at a time with explicit approval before each step.

## Evidence

- 2026-11-26: Morning Glory (`2026-11-26`) — DB 3938 s vs player 711 s (11:51);
  object 63,151,440 bytes → 16,036 B/s ≈ DB. Player implied ~710 kbps.
- 2026-11-26/27: truncated local cache files traced to pre-atomic download code
  (`lib/recording-downloads.ts`); fix in branch; cleared cache resolved locally.
- LiveKit egress protobuf exposes `FileInfo.duration` (ns) — the muxer's true
  media length (candidate for future authoritative duration source).
- **Research (2026-11-27, LiveKit docs / server-sdk v2.1.0):** the egress
  `EncodedFileType` enum is `DEFAULT_FILETYPE(0)`, `MP4(1)`, `OGG(2)`, `MP3(3)` —
  **there is no `AAC` member**. AAC must therefore arrive via codec selection
  (e.g. `EncodingOptions.audioCodec = AudioCodec.AAC`) with a container chosen
  from the codec; for realtime/WebRTC audio LiveKit stores Ogg/Opus. The docs show
  AAC audioBitrate options in composite egress (`audioCodec: AudioCodec.AAC,
  audioBitrate: 128`). This re-scopes L-7: the file output will likely be an MP4
  container (or DEFAULT) holding AAC audio, not an "AAC file type".

## Success Criteria

1. A newly egressed AAC recording (`.m4a`) loads on iOS with an accurate,
   player-authoritative duration (no `—:—`, no estimate).
2. Legacy Ogg recordings continue to play under the L-4 policy (iOS: DB; Android:
   player) with healed/capped durations.
3. Guest/member/admin behaviour preserved; guests cannot obtain a token.
4. `npm test`, `npm run typecheck`, `npm run lint` pass; platform-trust matrix
   covers AAC.
5. Manual QA rows on the preview build, including a long AAC recording.

## Decision (2026-11-27)

- L-7 locks in **AAC audio in an MP4 container (≈ `.m4a`)** as the target egress
  format. LiveKit's `EncodedFileType` has no `AAC` member (DEFAULT/MP4/OGG/MP3), so
  AAC arrives via codec selection with the MP4 container; the resulting audio-only
  file is the AAC-in-MP4 equivalent of `.m4a`.
- **MP3 is rejected** as the L-7 target: quality at equivalent bitrate does not
  hold once the real content mix is known — live participant audio **plus**
  server-published music — and MP3 is the weaker codec for mixed speech+music.

## Risks And Open Questions

- **LiveKit SDK capability:** whether `EncodedFileType.AAC` is available in
  `livekit-server-sdk@2` and which container it writes (`.aac` vs `.m4a`) — must
  be resolved before implementation.
- **New vs retroactive scope:** new recordings AAC only; existing Ogg objects
  remain legacy. Decision needed in `plan.md`.
- **File-size guard:** AAC byte-rate differs from Opus; the heal's plausibility
  check may need a per-format constant.
- **Playback quality/bitrate:** changing egress bitrate changes file sizes; the
  ≥4,000 B/s guard and the 3-hour cap must hold.
- The player-authoritative simplification for new content can only be *fully*
  realised after AAC lands; L-4's Ogg special-casing must stay for legacy rows.
