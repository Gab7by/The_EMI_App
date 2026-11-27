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

## Steps 2–3 — pending

**Licensing decision pending (2026-11-27):** Starter appears defensible because
API.Bible's "Licensing & Access" page excludes "non-intrusive tithe/donation
links" from commercial use and lists "a free church website" as non-commercial;
this app's Giving tab and in-room "Give" sheet are opt-in donation links with no
content gating. However, the FAQ's broader "anything that generates revenue is
commercial" wording and campaign-specific giving tiles create ambiguity. Await
user decision: proceed on Starter, request written confirmation from
support@api.bible, or upgrade to Pro before release (and indicate commercial use
at signup). Full evidence in [`frame.md`](./frame.md).

- Step 2: API.Bible for `nkjv`, `amp`, `msg` (Starter key is in `.env`; do not
  read or print its value).
- Step 3: API.Bible caching (<500 consecutive verses, clear ≤14 days), visible
  `https://api.bible` attribution in-app (Starter requirement).
