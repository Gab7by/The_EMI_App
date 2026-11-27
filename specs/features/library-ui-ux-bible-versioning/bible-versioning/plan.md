# Plan — Bible Versioning (L-12.1)

**Status:** Proposed (2026-11-27) — drafted; awaiting approval.
**Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
**Frame:** [`frame.md`](./frame.md)

## Approach

Bundle the public-domain BBE into the app; serve NKJV, AMP, and MSG through
API.Bible; cache per API.Bible rules; keep the shared translation path so the
Library and live podcast both pick the new versions up.

## Steps

### Step 1 — Bundle BBE

**Status:** Done (2026-11-27). Source: `seven1m/open-bibles` → `eng-bbe.usfx.xml`
(Public Domain), converted to `lib/bible/data/bbe.json`; registry + loader wired.
See [`verification.md`](./verification.md).

**Goal:** BBE readable offline in the Library + live podcast.

**Work:** add `bbe` to the translation registry (`BibleTranslationId`,
`BIBLE_TRANSLATIONS`), and add a bundled data loader entry
(`require("./data/<bbe>.json")`) once the public-domain BBE dataset is added.

**Risk:** medium (dataset sourcing/size). **Rollback:** revert the step.

### Step 2 — API.Bible for `nkjv`, `amp`, `msg`

**Status:** Done (2026-11-27) — code written, checks green, function deployed;
awaiting the Supabase secret `API_BIBLE_KEY` and preview-build QA.

**Goal:** NKJV/AMP/MSG chapter content via API.Bible.

**Work:** add an API-backed chapter resolver (REST or SDK) keyed by API.Bible
Bible ids; wire it into the shared translation path used by Library and live
podcast.

**Risk:** medium (external API, key, licensing). **Rollback:** revert the step.

### Step 3 — Caching + call budget

**Status:** Done (2026-11-27). Edge 14-day chapter cache, 14-day Bible-list
resolution cache, in-session client cache, 30 req/min per-IP guard, and budget
notes recorded in [`verification.md`](./verification.md).

**Goal:** respect API.Bible caching (<500 consecutive verses; clear ≤14 days) and
stay within the Starter budget (5,000 calls/month).

**Work:** in-memory cache (existing per-translation cache pattern) + call-budget
notes.

**Constraints:** API.Bible caching — <500 consecutive verses per cache; clear
cache ≤14 days. **Attribution:** Starter-plan users must include a visible
citation and hyperlink to `https://api.bible` within the app's interface;
Pro-plan users are encouraged, but not required, to provide it.

**Rollback:** revert.

## Definition Of Done

- Frame + plan approved.
- Steps 1–3 implemented; `npx tsc --noEmit`, `npm run lint`, `npm test` pass.
- Bible versions usable in Library + live podcast; manual QA deferred to the
  Phase 12 preview build.

## Rollback (whole mini feature)

Revert the step commits; no data migration.
