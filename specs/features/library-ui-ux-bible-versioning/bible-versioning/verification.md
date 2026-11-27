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

## Steps 3 — caching budget notes / final verification — pending
