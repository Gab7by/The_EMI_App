# Verification — Recording Finalization (L-6)

**Status:** Implementation complete (2026-11-27) — Steps 1–4 shipped and
deployed. Android device QA run 2026-12-02: healed total, Android player total,
seeking, and the guest block all pass; the iOS `—:—` row and the live over-cap
run are still open.
**Roadmap phase:** Phase 11 — Library Revamp (L-6)
**Frame:** [`frame.md`](./frame.md) · **Plan:** [`plan.md`](./plan.md)

## Automated Checks

Run after **every** step; record the result.

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | ✅ clean (app graph; Deno functions not in scope) |
| Lint | `npm run lint` | ✅ 0 errors (32 pre-existing warnings) |
| Unit tests | `npm test` | ✅ 63/63 pass (6 suites) |
| Deno syntax | `npx esbuild <fn>/index.ts --loader:.ts=ts` | ✅ three functions parse |

Backend step note: the Deno edge functions are not part of the Jest/TS app
graph, so their verification is code review, a syntax parse, the checks above,
and the live runs recorded below.

## Step Log

| Step | What shipped | Checks | Commit | Date |
|---|---|---|---|---|
| 1 | Finalization writes `duration_seconds` (stop); reconcile heals ended-less rows via live session end time; backfill uses `ended_at` → live end fallback | ✅ tsc ✅ lint ✅ test | `4c6945f` | 2026-11-25 |
| 2 | Cap guard: no duration above the 3 h egress cap + 10 min slack is written; implausible rows finalize without a duration | ✅ tsc ✅ lint ✅ test ✅ parse | this commit | 2026-11-26 |
| 3 | File-size guard: a derived duration is written only when the stored object can hold it (≥ 4,000 B/s); missing/unreadable objects are unverifiable; 13 impossible values repaired to `null` | ✅ tsc ✅ lint ✅ test ✅ parse | this commit | 2026-11-26 |
| 4 | Cap finalize: nanosecond→second conversion in the webhook and reconcile; `ended_at` from the egress end; duration guarded; rotation unchanged; stop covers every active part and never rewrites a finalized one | ✅ tsc ✅ lint ✅ test ✅ parse ✅ logic sim | this commit | 2026-11-27 |

## Step 4 — Cap finalize and rotation (2026-11-27)

**Symptom.** No recording ever produced a second part (0 rows with
`part_number > 1` across 242 recordings). Over-cap sessions ended single-part and
the tail of the session was never recorded.

**Evidence.**

| Session | Egress (LiveKit) | Status | Stored file | Unrecorded tail |
|---|---|---|---|---|
| MEGA ONE WORD (11-26) | 18:59:05.919 → 21:59:06.358 = 10,800.4 s | `EGRESS_LIMIT_REACHED` | 173,864,568 B, updated 21:59:11 | ~38 m 46 s |
| FRESH OIL 2 (11-25) | 12:00:36.334 → 15:00:36.674 = 10,800.3 s | `EGRESS_LIMIT_REACHED` | 175,290,615 B, updated 15:00:41 | ~10 m 30 s |

LiveKit delivered `egress_ended` at the cap and the function returned **500**
three times on each day (11-25 15:00:48.117/.626/.949; 11-26
21:59:13.108/.421/.878). Every delivery was a 1,640-byte request and an 82-byte
gzipped response — byte-exact for
`{"ok":false,"error":"Finalize error","egressId":"<18 chars>"}`.

**Root cause.** `egressInfo.endedAt` is int64 **nanoseconds** in a string. The
handler read it as milliseconds and multiplied by 1000, producing
`1,795,730,344,562,622,500`. `duration_seconds` is a Postgres `integer`, so the
UPDATE was rejected (`22003 integer out of range`) and the handler returned
before the rotation block. `livekit-reconcile-recordings` had the same unit
mistake (`Number(endedAt) * 1000` → `Invalid Date` → `RangeError`), so the
catch-all could not finalize these rows either.

**Fix shipped.**

| Function | Change |
|---|---|
| `livekit-egress-ended` | `egressSeconds()` converts LiveKit ns once; `ended_at` comes from the egress end; `duration_seconds` only when `isPlausibleDuration` (3 h + 10 min). Rotation and the live/host guard untouched. |
| `livekit-reconcile-recordings` | egress map stores seconds, so the existing `* 1000` → `new Date()` path is valid. |
| `livekit-stop-recording` | stops the union of the caller's `egressId` and every `status='recording'` row for the podcast; the finalize UPDATE is restricted to `status='recording'` so part 1's cap end is never overwritten. |

**Local verification (2026-11-27).**

| Check | Result |
|---|---|
| `npx tsc --noEmit` | ✅ clean (app graph) |
| `npm run lint` | ✅ 0 errors (32 pre-existing warnings) |
| `npm test` | ✅ 63/63 pass (6 suites) |
| esbuild parse (3 functions) | ✅ |
| ns→s conversion, both incidents | ✅ 10,800 s, plausible, fits int4 |
| `ended_at` from egress | ✅ `2026-11-26T21:59:06.358Z` / `2026-11-25T15:00:36.674Z` |
| Garbage timestamps (`null`, `''`, `0`, `'abc'`, `'-5'`) | ✅ null → duration stays null; the UPDATE cannot fail |

**Live verification: pending** — the functions are deployed; one session past 3 h
must still confirm that part 1 finalizes with no 500, part 2 is inserted with
`part_number = 2`, and both finalize at session end with part 1 keeping the cap
as its end.

## Deployment Record

| Function | Version | `verify_jwt` | Byte check vs. local file |
|---|---|---|---|
| `livekit-stop-recording` | 24 | `true` | ✅ deployed Step 4 (typed upload) |
| `livekit-reconcile-recordings` | 15 | `false` | ✅ Step 4 logic, redeployed as v15 in `197e3fd` (2026-12-01) |
| `livekit-egress-ended` | 5 | `false` | ✅ Step 4 logic, redeployed as v5 in `197e3fd` (2026-12-01) |

Two earlier uploads were typed by hand and were wrong — broken CORS header names
and `LIVEKIT_SECRET` instead of `LIVEKIT_API_SECRET` (stop would have failed
outright). Both were replaced with byte-exact uploads from the working tree and
checksum-verified. The reconcile cron was set `active = false` while the
fabrication risk was investigated, then re-enabled on the guarded build.

Step 4 (cap finalize + rotation) was deployed on 2026-11-27 as
`livekit-stop-recording` v24 / `livekit-reconcile-recordings` v12 /
`livekit-egress-ended` v3. The L-7 Step 5 filename fix (`197e3fd`,
2026-12-01) redeployed the latter two as v15 / v5 carrying the same ns→s
conversion; the stop function is unchanged. Only the live over-cap run remains
unverified.

## Live Verification (Supabase MCP, 2026-11-26)

**Why the guards exist.** A recording that hits the three-hour egress cap while
its live session keeps running has a resolvable "end" hours past the end of the
file. Step 1 would have written `end_time − started_at` for those rows; the
client trusts the database, so that becomes a false total.

| Bucket (100 null-duration rows before the heal) | Rows | Evidence |
|---|---|---|
| Resolvable within the cap | 34 | — |
| Over cap (up to 43,774 s ≈ 12.2 h) | 63 | files average 152 MB (max 167 MB) ≈ the capped 3 h media |
| No end time anywhere | 2 | — |
| Non-positive interval | 1 | no file |

**Run 1 (cap guard only, v9):** `backfilled: 34`, `skipped: 64`. Correct for the
cap class, but a file-size check showed 13 of the 31 ended-less heals pointed at
an object too small to hold the value (0.0 MB → 10,836 s; 0.1 MB → 10,274 s;
three rows had no stored object at all). Those rows regressed from an honest
`—:—` to a false total, so Step 3 was added.

**Run 2 (file-size guard, v11):** `backfilled: 1`, `skipped: 79` — with one
control row (52 MB, 3,432 s) deliberately nulled beforehand. The control was
restored to 3,432 s, proving the signed-URL `HEAD` size read works; all 13
impossible rows stayed `null`, proving the guard rejects them.

**Run 3 (idempotency):** `backfilled: 0`, `skipped: 79`, `reconciled: 0`.

**Final invariants (240 completed recordings):**

| Check | Result |
|---|---|
| Rows with a duration | 161 |
| Rows with an honest `null` | 79 |
| Non-positive durations | 0 |
| Durations above the cap guard (> 11,400 s) | 0 |
| Maximum duration | 11,308 s (within the 3 h cap) |
| Healed rows whose file cannot hold the value | 0 |

**Repair record (recoverable).** The 13 rows set back to `null` are derivable
again from `live_podcasts.end_time − started_at`; they were nulled because their
stored object cannot hold that length:

| Recording id | Duration reverted | Object size |
|---|---|---|
| `f074a669-c64b-441e-b03d-980826b70786` | 10,836 s | 0.04 MB |
| `83cc4d75-fdc1-4e5d-80f5-a3fcacd5a1d5` | 10,274 s | 0.09 MB |
| `1025778a-c23c-44eb-911f-b48a4460316c` | 8,708 s | 2.79 MB |
| `b88e4438-772c-4c31-a027-185fde9d9124` | 4,594 s | no object |
| `d3fca52b-4cae-4239-a6dc-eb1e93bc933a` | 4,093 s | 3.24 MB |
| `e3e9957d-fe13-4917-a458-2772949a8c69` | 3,787 s | 2.21 MB |
| `d6f06807-0c44-48a2-beb3-2a5e99ed90e2` | 2,097 s | 2.75 MB |
| `0f873fa6-c710-4277-bab4-8798e06f508b` | 1,962 s | 1.94 MB |
| `d2da0203-8134-4365-a04d-7ad2368d87d6` | 1,956 s | 1.09 MB |
| `3430d136-33a2-4c3d-b814-2b05c9c19246` | 941 s | no object |
| `77deb350-8923-411d-91f3-12de122549c9` | 350 s | 0.56 MB |
| `9b981af8-b95d-44a8-9710-2eab95307d96` | 90 s | no object |
| `1c50d702-8874-4103-94b9-e0c2239c354a` | 65 s | 0.15 MB |

## Manual QA Matrix

Backend-only change; the manual surface is the library showing healed durations.
Deferred to the single preview build.

- [x] A healed recording plays and shows its real total (not `—:—`). — Android,
      2026-12-02.
- [ ] A still-null recording shows `—:—` on iOS with scrubbing disabled.
- [x] Android shows a player-derived total for a still-null recording. — 2026-12-02.
- [x] Seeking in a healed recording lands where tapped (no jump to end). — 2026-12-02.
- [x] Guest still cannot play a recording or open a recording URL. — 2026-12-02.
      Caveat: a sermon already loaded before sign-out survives the logout and is
      still controllable by the guest (see `library-experience/verification.md`
      → Defect D-2). The row passes for a fresh guest session, which is what
      this check covers.
- [ ] Live session over the 3 h cap: part 1 finalizes (no webhook 500), part 2 is
      created and listed; part 1 keeps the cap length, part 2 plays.

## Accepted Limitations

- **79 recordings keep a `null` duration** — 63 over the egress cap, 13 whose
  stored file is too small or missing, 2 with no end time, 1 non-positive. They
  are honest unknowns: iOS shows `—:—`, Android falls back to the player's own
  Ogg duration.
- **The size check is a lower bound** (4,000 B/s), not a measurement. It rejects
  what the file cannot contain; it cannot prove the exact length. An exact Ogg
  granule probe was considered and deliberately not taken (L-6 scope).
- **`livekit-stop-recording` has no size check.** At stop time the object may
  still be finalizing, so a check there would race; the reconcile backfill
  re-checks size once the file has settled.
- **Four pre-existing webhook-finalized rows** disagree with their file size by
  more than 25%. Their `ended_at` comes from LiveKit and was left untouched; they
  are outside this heal.
- LiveKit `endedAt` remains the authoritative end for webhook-finalized rows.

## Final Sign-Off

- [x] Steps 1–4 implemented and logged.
- [x] Automated checks green.
- [x] Deployed functions are byte-identical to the reviewed source (Steps 2–4;
      Step 4 redeployed as v15/v5 on 2026-12-01, stop unchanged at v24).
- [x] Live heal verified (control restored, impossible values rejected, idempotent).
- [ ] Step 4 verified on a live over-cap run.
- [ ] Manual matrix checked — Android done 2026-12-02 (4 of 6 rows); iOS and the
      over-cap run pending.
- [x] `INDEX.md` and `specs/roadmap.md` updated.
- [x] No breaking changes; guest/member/admin behaviour preserved.
- [ ] L-6 marked done (pending the iOS row and the over-cap run).
