# Verification — Bible Versioning (L-12.1)

**Last updated:** 2026-11-27

## Step 1 — Bundle BBE (implemented 2026-11-27)

**Source chosen:** GitHub `seven1m/open-bibles` → `eng-bbe.usfx.xml`
(Bible in Basic English, USFX format, Public Domain), fetched from
`https://raw.githubusercontent.com/seven1m/open-bibles/master/eng-bbe.usfx.xml`.
Chosen over the JSON APIs because it is a single BBE-only file; the JSON APIs
would need ~1,189 chapter requests, and bible-api.com's terms forbid using its
API for full-Bible bulk download.

**Generated:** `lib/bible/data/bbe.json` — 66 books, 1,189 chapters, 31,102
verses, 4,243,336 bytes. Same shape as `web.json` / `kjv.json`:
`{ translation, translationName, books: [{ id, chapters: string[][] }] }`.
Book ids and chapter counts validated against `lib/bible/books.ts` (66/66);
verse numbering validated contiguous with no duplicates; spot checks:
Genesis 1:1 and Revelation 22:21.

**Code:** `lib/bible/index.ts` — added `"bbe"` to `BibleTranslationId`, to
`BIBLE_TRANSLATIONS` (name "Bible in Basic English", shortName "BBE"), and to
`BUNDLED_DATA_LOADERS` (lazy `require("./data/bbe.json")`). `web` remains the
default translation.

**Automated checks (2026-11-27):**
- `npm run typecheck` — pass.
- `npm test -- --runInBand` — pass (6 suites, 63 tests).
- `npm run lint` — pass (0 errors; 32 pre-existing warnings, none in touched files).

**Manual QA:** deferred to the Phase 12 preview build. Rows to check:
- Library Bible reader: choose BBE; open Genesis 1 and Revelation 22; verse
  text renders and chapter navigation works.
- Live podcast reader: choose BBE; confirm the translation choice flows over
  the existing LiveKit signal path and renders there too.

## Step 2 — API.Bible proxy + client wiring (implemented 2026-11-27)

**Licensing decision:** user chose to proceed on **Starter** (2026-11-27).
Evidence and the giving-carve-out analysis are in [`frame.md`](./frame.md).

**Guest-parity decision:** verified that guests can reach the Library
(`app/_layout.tsx` guards `(tabs)` with `authStatus === 'guest'`) and that
`app/(tabs)/library.tsx` renders `BibleReader` without a guest gate — so
WEB/KJV/BBE are guest-readable with no backend. Per user direction, the API
proxy uses the same access level: **public, `verify_jwt = false`**.

**Deployed:** `supabase/functions/bible-chapter` — version 1, ACTIVE,
`verify_jwt: false`. Source matches the repo file (verified via
`get_edge_function`: key read, 14-day cache, verse collector present).
- Reads `API_BIBLE_KEY` from `Deno.env` (Supabase secret); never in client.
- Resolves the Bible id from `/v1/bibles?language=eng` by abbreviation (cached
  14 days) instead of hard-coding edition-specific ids.
- Fetches `/v1/bibles/{id}/chapters/{BOOK}.{chapter}?content-type=json...`,
  groups `attrs.verseId` text nodes into verse-indexed strings, returns
  `verses`, `reference`, and `copyright`.
- Response cache 14 days; in-memory per-IP limit 30 requests/minute; strict
  translation/book/chapter validation. No key or full response logged.

**Client:** `lib/bible/index.ts` registers `nkjv`/`amp`/`msg`, maps app book ids
to API.Bible codes, and adds `getBibleChapterVersesAsync` (in-session cache).
`components/podcast/bibleReader.tsx` uses it for API translations (loading /
error states) and shows the per-version copyright plus a visible, tappable
`https://api.bible` attribution — used by both Library and live-podcast readers.

**Automated checks:** `npm run typecheck` pass; `npm test` pass (63 tests);
`npm run lint` pass (0 errors; 32 pre-existing warnings). Deno is not installed
locally, so the edge function could not be type-checked locally; the Supabase
bundler parsed and deployed it successfully.

**Outstanding before QA:**
1. Set the Supabase secret: add `API_BIBLE_KEY` (value from local `.env`) in
   Supabase Dashboard → Edge Functions → Secrets, or run
   `supabase secrets set API_BIBLE_KEY=<value>`. Until then the function returns
   503. I did not read or print the key.
2. Preview build QA: confirm NKJV/AMP/MSG render in the Library and live
   podcast, guest access works, attribution/copyright are visible.

## Step 3 — caching, call budget, final verification (implemented 2026-11-27)

**Caching:** edge function caches chapter payloads for 14 days (`CACHE_MS`;
API.Bible asks ≤14 days and <500 consecutive verses per cache — one chapter is
under that). The `/bibles` id-resolution list is cached 14 days per instance
(1 call/14 days rather than hard-coded edition IDs). Client keeps a session
cache in `lib/bible/index.ts`, so re-opening a chapter costs no extra call.
Per-IP guard: 30 requests/minute.

**Budget:** Starter = 5,000 calls/month. Typical usage is ~1 API call per
*new* chapter opened per translation; repeated opens are served from cache.
Unused calls do not roll over. If usage grows, Pro ($29/mo, 150,000 calls,
commercial, overage protection) is the upgrade path.

**Live smoke tests (2026-11-27, with the Supabase secret set):**
- NKJV Genesis 1 → 200, 31 verses, first "In the beginning God created the
  heavens and the earth.", copyright returned.
- AMP John 3 → 200, 36 verses, copyright returned.
- MSG John 3 → 200, 36 verses, 0 empty (after range-id fix).
- MSG Obadiah 1 → 200, 21 verses, 0 empty.
- Function deployed through v7 (final): verse parser handles MSG full-range
  ids (`JHN.3.1-JHN.3.2`) and lettered splits (`29a/29b`); temporary debug
  path removed. Deployed source matches `supabase/functions/bible-chapter/index.ts`.

**Error UX + picker (audit fixes 2026-11-27):**
- `lib/bible/index.ts` reads the proxy's JSON error body from
  `FunctionsHttpError.context` and `formatBibleError()` maps it to a short
  user-facing message (not configured / rate limited / translation unavailable
  / service unavailable / chapter unavailable).
- `components/podcast/bibleReader.tsx` keeps the actual error, shows it with a
  **Try again** button, and keeps a distinct "Loading chapter…" state. Verified
  backend error shape: `POST` with unknown translation → `400 {"error":"Unknown translation"}`.
- The 6-version switcher is now a horizontal `ScrollView` so no translation is
  clipped on narrow screens.

**Remaining:** preview-build manual QA for guest access and the error/retry
states (see below).

## Manual QA results — Android preview, 2026-12-02

Confirmed:

- BBE renders in the Library reader; NKJV, AMP, and MSG all render there too.
- The same translations work in the live-podcast Bible reader, including the
  host sharing a passage translation.
- Copyright and the `api.bible` attribution are visible.
- Re-opening a cached chapter is instant (in-session cache works; no extra
  request).

Still open:

- **Guest access** — meaning: a guest (not signed in, `authStatus === 'guest'`)
  can open Library → Bible and read WEB / KJV / BBE from the bundled data, with
  no backend call and no token. NKJV/AMP/MSG are also public through the proxy
  (`verify_jwt: false`), so they are guest-readable by design. This row is about
  confirming a real guest session can read a chapter, not about the member path.
- **Error + retry** — force a proxy failure (e.g. airplane mode on an
  uncached NKJV chapter) and confirm the message plus a working **Try again**.

**Licensing:** user chose **Starter** on 2026-11-27; evidence in `frame.md`.
