# Roadmap

This roadmap is **chronological**. It records what has shipped, the phase
currently underway, and what comes next. Delivered phases are kept in delivery
order, the active phase is listed as the current phase, and later work is
planned after it.

## Status legend

- **Done** — shipped and observable in the current codebase.
- **In progress** — partially shipped or actively being worked.
- **Planned** — agreed direction, not yet implemented.
- **Open decision** — direction not chosen; do not implement until decided.

## At A Glance

| Order | Phase | Title | Status | Window |
|---|---|---|---|---|
| 0 | Foundation and design system | Done | 2026-04-07 → 2026-04-15 |
| 1 | Authentication and profiles | Done | 2026-04-12 → 2026-05-15 |
| 2 | Live podcast hosting | Done | 2026-04-15 → 2026-06-24 |
| 3 | Live audio, music, background playback | Done | 2026-05-09 → 2026-09-01 |
| 4 | Recordings and library | Done | 2026-05-08 → 2026-08-31 |
| 5 | Community and content | Done | 2026-08-25 → 2026-09-30 |
| 6 | Discipleship | Done | 2026-09-19 → 2026-09-26 |
| 7 | Guest access | Done | 2026-10-13 → 2026-10-22 |
| 8 | Security and data hygiene | Done, close-out folded into Phase 13 | 2026-10-18 → 2026-10-26 |
| 9 | Spec-driven foundation and quality | Done | 2026-11-22 |
| 10 | Recording reliability | Done (serial MFs MF-1–MF-4) | 2026-11-22 → |
| 11 | Library revamp | In progress — Android QA 2026-12-10: L-4 A–E, L-6 5/6, L-7 4/4, L-8, L-9 pass; iOS and L-5 remain | — |
| 12 | Library UI/UX and Bible Versioning | In progress — Android QA run 2026-12-02 (iOS, guest, and D-2 sign-out leak fixed 2026-12-02) | — |
| 13 | Data, storage, and close-out cleanup | Planned (later) | — |
| — | Additional features | Planned (later) | — |

## Current Production Build

| Field | Value |
|---|---|
| Build | `4f8c13a4-bb7b-49ac-bf3f-09a01393394b` (2026-12-10) |
| Profile / environment | `production` / EAS `production` |
| Version | 1.0.0 (versionCode **11**, auto-incremented from 10) |
| Runtime | `82e1f4811f102b56c67b9791dd46e66dae82d785` |
| Commit | `754cb24` (`phase-12-library-ui-ux-bible-versioning`) |
| Artifact | AAB `7tF_2qh3smawM5Ud4cccRpn8FIeXgeZfkFJskc6OWM4` |
| Status | Built; **not submitted** — Play Console upload is manual |

The previous production build was `7467505` at runtime `0bebfda5…`. The new
fingerprint means this release cannot be delivered by OTA to the older
production client, and a new OTA channel baseline starts with this build.

## Delivered Phases

### Phase 0 — Foundation And Design System

**Status:** Done
**Window:** 2026-04-07 → 2026-04-15

**Scope**
- Expo project initialization, TypeScript, reset script, NativeWind/Tailwind,
  design tokens, auth shell, reusable components, custom tab bar.

**Exit criteria met:** yes.

---

### Phase 1 — Authentication And Profiles

**Status:** Done
**Window:** 2026-04-12 → 2026-05-15

**Scope**
- Supabase email/password auth, SecureStore persistence, auth store, profile
  fetching, member/admin roles, profile/account editing.

**Exit criteria met:** yes.

---

### Phase 2 — Live Podcast Hosting

**Status:** Done
**Window:** 2026-04-15 → 2026-06-24

**Scope**
- Podcast tab, live-session cards, session creation, LiveKit rooms, chat,
  speakers, room close, session end.

**Exit criteria met:** yes.

---

### Phase 3 — Live Audio, Music, And Background Playback

**Status:** Done
**Window:** 2026-05-09 → 2026-09-01

**Scope**
- Background music, foreground service, Android audio routing, Bluetooth,
  music controls, speaker controls, race fixes.

**Exit criteria met:** yes.

---

### Phase 4 — Recordings And Library

**Status:** Done
**Window:** 2026-05-08 → 2026-08-31

**Scope**
- Recording start/stop via LiveKit egress, recording rows, library playback,
  downloads, publish/delete controls, member disclaimer.

**Exit criteria met:** yes.

---

### Phase 5 — Community And Content

**Status:** Done
**Window:** 2026-08-25 → 2026-09-30

**Scope**
- Testimonies, comments, images, featured teaching, home slider, Bible
  navigation, giving, share links, live link messages.

**Exit criteria met:** yes.

---

### Phase 6 — Discipleship

**Status:** Done
**Window:** 2026-09-19 → 2026-09-26

**Scope**
- Learning paths, School of Spiritual Foundation, Sonship.

**Exit criteria met:** yes.

---

### Phase 7 — Guest Access

**Status:** Done
**Window:** 2026-10-13 → 2026-10-22

**Scope**
- Guest auth state, SecureStore choice, tab access, approved anonymous reads,
  guest profile, guest live cards, join prompts, comment restriction.

**Exit criteria met:** yes.

---

### Phase 8 — Security And Data Hygiene

**Status:** Done, with close-out items folded into Phase 13
**Window:** 2026-10-18 → 2026-10-26

**Completed work**
- Guest read policies, no anonymous writes, private `recordings` bucket, admin
  recording read/delete restore, live-chat cleanup trigger, deployed
  `get-recording-url` removal, debug-log cleanup.

**Close-out folded into Phase 13**
- Final live-policy verification, including the `live_podcasts.is_unlisted`
  question, and migration-history reconciliation against the live database.

---

### Phase 9 — Spec-Driven Foundation And Quality

**Status:** Done
**Window:** 2026-11-22

**Scope**
- Mission, tech stack, roadmap, feature triad, root `AGENTS.md`, detailed
  `.agents/rules/`, Jest/RNTL baseline, scripts.

**Exit criteria met:** yes.

---

## Phase 10 — Recording Reliability

**Status:** Done (current — serial MFs MF-1–MF-4 shipped)
**Started:** 2026-11-22
**Depends on:** Phase 8 security fixes, Phase 9 test baseline

### Problem

LiveKit file-output egress stops at a three-hour cap with terminal status
`EGRESS_LIMIT_REACHED`. The stop function does not recognize that terminal
status, returns 502 before updating the row, and leaves stuck `recording` rows.
There is no `egress_ended` webhook, reconciliation job, or `duration_seconds`
writer.

### Scope — mini features

Tracked in `specs/features/recording-reliability/INDEX.md`.

| Mini feature | Scope | Status |
|---|---|---|
| MF-1 | Treat `EGRESS_LIMIT_REACHED` as terminal; finalize row instead of returning 502 | Implemented (2026-11-22) |
| MF-2 | Egress lifecycle and rotation: `egress_ended` webhook, stop-all at session end, unique `egress_id` index, `part_number` labels, rotation on cap — **Implemented (2026-11-22); rotation defect found 2026-12-07 (inserted part 1), fixed and deployed 2026-12-09** |
| MF-3 | Host control authorization and routing: host-only authorization for `livekit-stop-recording` (strict; admins not allowed); session-aware routing (card + admin-screen redirect) — **Implemented (2026-11-22)** |
| MF-4 | Reconciliation of stuck recording rows and duration backfill — `livekit-reconcile-recordings` (v6) runs via cron every 10 min | Implemented (2026-11-22); **cron never ran and the function was retired 2026-12-09** — recovery is now a documented SQL runbook in `specs/features/recording-reliability/INDEX.md` |

Mini-feature rule: small items are implemented directly and recorded complete in
the phase `INDEX.md`; only items that grow into large features receive their own
`frame.md` / `plan.md` / `verification.md` triad.

**MF-3 — session-aware host routing:** implemented. `components/podcast/livestreamCard.tsx` routes by host (`profile?.id === hostId` → admin screen); `app/(podcast)/_layout.tsx` remains the coarse gate (`isSignedIn && isAdmin`); `app/(podcast)/live-podcast-admin.tsx` (commit `6820fd4`) redirects non-hosts to the member screen on load, so admins who aren't the host can't use the admin screen even via deep links. `livekit-stop-recording` is host-only on the backend (v19).

### Why a second `live_podcasts` row is rejected

`live_podcasts.livekit_room_name` is unique, so a second row would break live
status, chat, participants, and room lookup.

### Exit criteria

- A three-hour cap produces a completed or failed row, never a stuck `recording` row.
- Every terminal egress status is persisted with a diagnosable reason.
- Session end stops all active recordings for the podcast.
- Multiple parts are distinguishable in the library.
- Repeated webhook deliveries are idempotent.

### Open decision

**Recording rotation — decided on 2026-11-22: webhook-driven rotation chosen.**

The three-hour file-output egress cap means long sessions need more than one
recording segment.

Phase 10 shipped the serial MFs (MF-1–MF-4, 2026-11-22); the webhook-driven
rotation remains the decided path. See the general "Open Decisions" section in
`specs/roadmap.md` for the full record.

**Defect found 2026-12-07, fixed 2026-12-09.** Rotation started the next egress
but labelled it part 1. `.order('part_number.desc')` is invalid postgrest-js — it
sends `part_number.desc.asc`, the query errors, the error is ignored, and `?? 0`
computes part 1. On 2026-12-04 the cap webhook created `ec750da9-…` as part 1
nine seconds after part 1 ended; no client start call occurred.
`livekit-start-recording` also hardcoded part 1, so a manual stop/restart in one
session repeated the same collision. Both now read `max(part_number) + 1` and
fail loudly on a lookup error (`livekit-egress-ended` v6,
`livekit-start-recording` v20). The rotated row was repaired to part 2. The
library still does not read `part_number`, so parts surface as separate
recordings.

---

## Phase 11 — Library Revamp (In Progress)

**Status:** In progress — L-1–L-3 done. Android device QA: L-4 passes A–E
(section B re-run 2026-12-10); L-6 passes 5 of 6 rows (live over-cap run
2026-12-10); L-7 passes 4 of 4 (over-cap rotation 2026-12-10 — the mis-numbered
part defect found 2026-12-07 was fixed and deployed 2026-12-09); L-8
Android-QA'd 2026-12-10 (parts labelled, ordered, and shown in the detail
player); L-9 Android-QA'd 2026-12-10 (server-side search with session paging).
Remaining before the phase closes: the iOS pass (L-4, L-6, L-7) and L-5.
**Depends on:** Phase 10 (done)

### Problem

The library must consume recordings produced by the new recording flow and
grow in content.

### Scope — mini features

Tracked in `specs/features/library-revamp/INDEX.md`.

| Mini feature | Scope | Status |
|---|---|---|
| L-1 | Reuse the Bible already present in the podcast experience inside the library — reuse of `components/podcast/bibleReader.tsx` via a header entry point; entry-point/polish work is L-3/L-4 — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-2 | PDF books (admin upload + Library list/open PDF, `react-native-pdf-jsi`) — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-3 | Library UI changes — three-way switcher Sermons \| Bible \| Books (default Sermons); Bible chip → shared BibleReader; upload wired — **Implemented (2026-11-22)** | Implemented (2026-11-22) |
| L-4 | Library playback reliability — client-only hardening (trusted duration + `—:—` on iOS, seek clamping, tap/drag-to-seek, metadata sync, cache integrity, save-to-device); Steps 1–6b implemented; Android passes A–E (section B re-run 2026-12-10); iOS and Step 7 pending — **Implemented (2026-11-26); Android QA passed** | Implemented (2026-11-26); iOS + Step 7 pending |
| L-5 | Additional features | Planned (later; out of scope for now) |
| L-6 | Recording finalization — stop writes `duration_seconds`; reconcile heals ended-less rows; cap guard + file-size guard so a healed duration is never one the media cannot hold; cap finalize fix (ns→s) shipped so the webhook finalizes and rotates at the 3 h cap; unresolvable rows stay honest `null` (79 today); Android QA 5/6 (over-cap run 2026-12-10); iOS pending — **Implemented and deployed (2026-11-27)** | Implemented and deployed (2026-11-27); Android QA 5/6, iOS pending |
| L-7 | Media format upgrade — Ogg/Opus → AAC/`.m4a` for an exact iOS timeline; steps 1–5 shipped and deployed; Android QA 4/4 (AAC accurate, legacy Ogg, roles; over-cap rotation 2026-12-10); iOS pending — **Implemented (2026-12-01)** | Implemented (2026-12-01); Android QA 4/4, iOS pending |
| L-8 | Recording parts in the library — label each rotated part (`Part 1 of 2`), order parts adjacent and ascending by start time, continue playback into the next part, and name the part in the detail player; client-only — [`recording-parts/`](./features/library-revamp/recording-parts/) | Implemented 2026-12-09; Android QA passed 2026-12-10 |
| L-9 | Server-side library search — read-only RPC joins the session, searches title/playlist in Postgres under RLS, pages by session so parts stay together; screen debounces and pages the results — [`library-search/`](./features/library-revamp/library-search/) | Implemented 2026-12-10; Android QA passed 2026-12-10; iOS not run |

### Library direction

- Add books later; the Bible is already available in the podcast and should be
  reused in the library rather than rebuilt.
- Fix iOS slider and forward/seek issues in the library (L-4 — client-only;
  root Ogg/Opus fix is L-7, AAC/`.m4a`).
- The library revamp is next after the recording phase.

---

## Phase 12 — Library UI/UX Improvements And Bible Versioning (In Progress)

**Status:** In progress — Android device QA ran 2026-12-02. L-12.1: BBE/NKJV/AMP/MSG
in the Library and live reader, attribution, and caching pass; guest access and
error/retry open. L-12.2: member and admin rows pass (including the books upload
round trip); guest and live-share rows open. L-12.3: 8 of 10 reader rows pass;
offline error and landscape open. L-12.4: admin delete verified on device.
L-12.5: G1, G2 (Android), and G3 pass; iOS, force-quit, and Bluetooth open.
**Both defects found on 2026-12-02 are fixed:** the seek desync after switching
recordings (L-4) and the sign-out leak that let a guest resume a loaded sermon
(D-2). The same sign-out teardown also disconnects the LiveKit room (stopping
the published mic and the Android foreground service), clears the React Query
cache, and drops cached book links. Section B of the L-4 matrix needs a device
re-run.
**Security remediation (Batch A) started 2026-12-02:** Slice 1 (backend-only
access control: profiles privilege escalation, live-chat spoofing, recordings
storage read, close-room binding, config hygiene) is applied and verified, and
the Slice 2 backend half (guest/member/host `live_podcasts` visibility plus the
private-session token rule) landed 2026-12-09 in
[`security-remediation/`](./features/security-remediation/). The remaining Slice
2 revokes, Slice 3, and Slice 4 wait on a new production build and a deploy
window.
**Depends on:** Phase 11 — Library Revamp (Android QA done 2026-12-10; iOS run pending).

### Problem

Phase 11 delivered playback reliability, finalization, and the AAC media-format
fix, but the surrounding app UI/UX has not yet been swept for improvement, and the
Library's Bible surface has no versioning of its own.

### Scope — mini features

Tracked in `specs/features/library-ui-ux-bible-versioning/INDEX.md`.

| Mini feature | Scope | Status |
|---|---|---|
| L-12.1 | Bible versioning — BBE bundled; NKJV/AMP/MSG via API.Bible proxy | Android QA 2026-12-02: translations, attribution, caching pass; guest access + error/retry open |
| L-12.2 | Library experience redesign — section rail + morphing header, Books upload/states (including the missing `books` bucket), Bible home + compact reader, pressed-feedback primitives — [`library-experience/`](./features/library-ui-ux-bible-versioning/library-experience/) | Implemented + preview OTA published (2026-11-28; PDF caching 2026-11-30); Android QA 2026-12-02: member + admin pass; guest/live-share open; **D-2 fixed 2026-12-02** |
| L-12.3 | Book reader presentation — edge-to-edge horizontal paging, fading chrome, page jump, PDF contents, device-local resume — [`book-reader/`](./features/library-ui-ux-bible-versioning/book-reader/) | Implemented + preview OTA published (2026-11-30); Android QA 2026-12-02: 8/10 rows pass |
| L-12.4 | Admin book delete — confirm dialog, row removal, reading-position cleanup, admin storage DELETE policy (`20261130120000`, applied 2026-11-30) | Implemented + preview OTA published (2026-11-30); device QA passed 2026-12-02 |
| L-12.5 | Library background playback — root player provider, lock-screen/MediaSession controls, live-priority hand-off with explicit resume — [`background-playback/`](./features/library-ui-ux-bible-versioning/background-playback/) | Implemented (`ec60201`, 2026-11-30); Android QA 2026-12-02: G1/G2/G3 pass; iOS + force-quit/Bluetooth open |

### Library direction

- UI/UX improvements flow through the Library, podcast, and shared components
  without regressing guest/member/admin behaviour.
- New Bible versions are content additions shared by the Library and live podcast
  reader paths.
- The original L-12.2 "app-wide UI/UX sweep" moves to a later phase so the
  Library experience can close with its own QA gate.
- Library background playback (L-12.5 — root player provider + expo-audio
  media session + live-priority hand-off) has its own
  [`background-playback/`](./features/library-ui-ux-bible-versioning/background-playback/)
  triad. It is implemented; the hand-off only reads live state, no live-podcast
  file changed, and device QA plus the preview OTA are still open.
- The share-preview metadata fix is external (`v0-the-menorah.vercel.app`) and
  has no repo work in this phase.

### Security remediation (Batch A)

Cross-cutting hardening recorded in
[`security-remediation/`](./features/security-remediation/). It lives in Phase
12 because it was found during the same QA pass, not because it is Library work.

- **Slice 1 — applied and verified 2026-12-02.** Profiles UPDATE is column-scoped
  (no self-promotion to admin), live-chat inserts are bound to the sender and a
  live session, recording objects are readable only when published and ended
  (plus admins), `livekit-close-room` requires the podcast's own room name, and
  `config.toml` matches the deployed functions.
- **Slice 2 — backend half applied 2026-12-09.** Anon sees listed public live
  sessions only; authenticated members keep unlisted public sessions; hosts read
  their own rows; `livekit-token` refuses a non-host on a private session. Still
  deferred until a new production build exists: the explicit guest column list,
  the anon `livekit_room_name` revoke, and the anon `profiles.role` revoke.
- **Slice 3 — chat images.** Private bucket, admin-only upload, participant read,
  signed URLs.
- **Slice 4 — closed 2026-12-09 by deletion.** `livekit-reconcile-recordings` was
  removed instead of given a secret: its cron never ran, no recording was ever
  stuck, and an unauthenticated function holding the service-role key was the
  larger risk. A missed `egress_ended` webhook is now recovered with the SQL
  runbook in `specs/features/recording-reliability/INDEX.md`.

### Exit criteria

- L-12.2 findings implemented behind the existing design language; Books upload
  works end to end (private bucket + admin round trip + member read + guest Join
  prompt).
- At least one new Bible version usable in the Library and in the live podcast.
- Phase marked done via its triad and verification record.

---

## Phase 13 — Data, Storage, And Close-Out Cleanup (Later)

**Status:** Planned (later)
**Absorbs:** the Phase 8 close-out, which is not small enough to justify its own
phase.

### Cleanup items

Tracked in `specs/features/data-storage-cleanup/INDEX.md`.

- Five stuck Oct 26–30 `podcast_recordings` rows with valid OGG files still marked
  `recording`.
- Four older stuck `recording` rows.
- Four published rows whose files are missing from storage.
- 175 orphaned storage files, approximately 566 MB.
- 4,246 stale `live_podcast_messages` rows.
- Stale `get-recording-url` function code and `config.toml` entry.
- Phase 8 close-out items: live `live_podcasts` policy on `is_unlisted`, final
  policy verification, migration-history reconciliation.

---

## Additional Features (Later)

- Guest unlock prompts, giving prompts, the Legal screen, testimony moderation,
  push notifications, and other backlog items not pulled into Phases 10–12.
- **Share App** — wired 2026-12-10 (Android Play Store link, neutral iOS copy);
  device QA pending. Record: [`features/share-app/`](./features/share-app/).
- No iOS listing or `ios.bundleIdentifier` exists yet; iOS remains
  build-unconfigured.

---

## Open Decisions

### Recording Rotation

**Status:** Decided on 2026-11-22 — webhook-driven rotation chosen.

The three-hour file-output egress cap means long sessions need more than one
recording segment.

Decision:

1. Webhook-driven rotation — chosen; needs host-presence guard and idempotency.
   Phase 10 is implementing MF-1 first so terminal statuses finalize cleanly.

Options previously considered:

2. Stop at the cap, no rotation.
3. App-side timer rotation.
4. HLS — 12-hour limit; explored and not chosen.

Rotation behaviour itself is still unchanged: the 10,800 s egress cap rotates
once and the restarted segment runs unrotated. Only the `part_number` labelling
was fixed (2026-12-09); how a rotated session ends, and whether parts are grouped
in the library, remain undecided.

---

## How To Update This Roadmap

- Keep phases in chronological order.
- Mark a phase **Done** only when its exit criteria are met and a verification
  record exists.
- Add a new phase only with a clear problem, scope, and exit criteria.
- Add small phases together; do not create a phase for a single small item. The
  Phase 8 close-out was folded into the Phase 12 cleanup phase for this reason.
- From Phase 10 onward, the phase directory under `specs/features/` starts with
  an `INDEX.md` that tracks its mini features; each big feature gets a triad in
  its own subdirectory, and each mini or small feature is implemented and
  recorded complete directly in the phase index.
- Link a feature to a roadmap phase.
- Update `verification.md` before marking the roadmap phase done.

## Related Documents

- `specs/mission.md`
- `specs/tech-stack.md`
- `specs/features/README.md`
- `AGENTS.md`
- `.agents/rules/`
