# Frame — Bible Versioning (L-12.1)

**Status:** Proposed (2026-11-27) — drafted; awaiting approval.
**Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
**Mini feature:** L-12.1 — Bible versioning

## Problem

The Bible reader (`lib/bible/index.ts`) currently supports exactly two bundled,
self-hosted, public-domain translations — the World English Bible (WEB) and the
King James Version (KJV) — and no others. Community interest in adding
International Standard Version (ISV), English Standard Version (ESV), New King
James Version (NKJV), Bible in Basic English (BBE), The Message (MSG), and
Amplified Bible (AMP) has pushed the phase toward a versioning capability.

Licensing research (2026-11-27, API.Bible docs + translation records):

- **BBE** (Bible in Basic English, Ogden/Hooke, ~1949–65) is **public domain** —
  safely **bundlable** into the app with no ongoing license cost. (Confirmed: the
  user's assumption that BBE can be bundled was correct.)
- **ESV, ISV, NKJV, AMP, MSG** are **copyrighted** (Crossway, ISV Foundation,
  Thomas Nelson, Lockman Foundation, Peterson/Wartburg) — require a **licensed
  API**.

Phase 12 decision: bundle BBE; take **NKJV, AMP, MSG** from the API (Starter
allows exactly 3 licensed Bibles — a precise fit); treat ESV/ISV as later
candidates.

## Outcome

When L-12.1 is done:

- BBE is readable in the Library Bible reader and in the live podcast reader,
  bundled offline, no license cost.
- NKJV, AMP, MSG are readable via API.Bible in the Library and live podcast,
  within the Starter budget (5,000 calls/month, caching rules respected).

## Scope

- `lib/bible/index.ts` (+ data loaders): add bundled `bbe`; add API-backed
  translations for `nkjv`, `amp`, `msg`.
- Bible navigation shared by Library and live podcast: the live podcast already
  pushes translation over the wire (`lib/livekit-signals.ts`); widening the
  translation registry should flow through to both surfaces.

## Out of Scope

- ESV / ISV implementation (later mini-features).
- Schema, backend, storage changes (client-side fetch + cache for now).

## Constraints

- No new native dependencies; API access via standard fetch.
- API.Bible caching: <500 consecutive verses per cache; clear cache ≤14 days;
  ESV API: cache ≤500 verses + refresh periodically.
- **Attribution (licensing, 2026-11-27):** Starter-plan users must include a
  visible citation and hyperlink to `https://api.bible` within the app's
  interface. Pro-plan users are encouraged, but not required, to provide this
  attribution.
- Starter is non-commercial; Pro ($29/mo, 150,000 calls, commercial) later.

## Evidence

- API.Bible (2026-11-27): Starter $0/5,000 calls/3 licensed Bibles; Pro $29/150,000.
- Licensing (2026-11-27): BBE public domain; ESV/ISV/NKJV/AMP/MSG copyrighted.
- Attribution (2026-11-27): Starter requires visible citation + hyperlink to
  `https://api.bible`; Pro encouraged-not-required.
- App (2026-11-27): `lib/bible/index.ts` — WEB + KJV bundled; comments note
  NIV/NKJV/RSV copyright blocks bundling.

## Research update — 2026-11-27: BBE source options beyond Free Use Bible API

User asked for lighter-weight BBE-only download options. Verified working sources:

1. **bible-api.com** (Tim Morgan) — JSON Bible API; BBE included, license:
   Public Domain. Full BBE JSON: `https://bible-api.com/data/bbe`;
   chapter-level: `https://bible-api.com/data/bbe/GEN/1`
   (verses: `[{book_id, book, chapter, verse, text}]`).
   Source data: github.com/seven1m/open-bibles (incl. `eng-bbe.usfx.xml`) and
   github.com/seven1m/bible_api. T&Cs: do not use API for full-bible bulk
   download; fetch from source repo instead.

2. **Origins API** (Sociable Studio) — 12 public-domain translations including
   BBE; no API key, no rate limits, edge-cached, CORS open.
   Book index: `https://bible-bbe.originsapi.com/index.json` (verified; 66 books).
   Verse: `https://bible-bbe.originsapi.com/GEN.1.1.json`;
   Chapter: `https://bible-bbe.originsapi.com/GEN.1.json`.

3. **GitHub — seven1m/open-bibles** — public-domain / libre Bible translations in
   standard XML formats; `eng-bbe.usfx.xml` (Bible in Basic English, USFX,
   Public Domain) is a single-translation file:
   `https://raw.githubusercontent.com/seven1m/open-bibles/master/eng-bbe.usfx.xml`.

## Licensing assessment — 2026-11-27: Starter plan and the app's giving feature

User asked whether shipping this production app on the non-commercial Starter
plan breaches API.Bible usage terms, given that the app has giving but the Bible
itself is free and not gated.

**Evidence (API.Bible docs, 2026-11-27):**
- FAQ "What is considered commercial use?": "any use ... in product or service
  that is monetized ... anything that generates revenue is considered
  commercial" (examples: ads, licensing fees, in-app promotions, sponsorships,
  freemium models, paid access).
- Quick Start "Licensing & Access": commercial examples include
  **"Fundraising purposes (excluding non-intrusive tithe/donation links)"**;
  non-commercial examples include **"A free church website"**.
- "How I can use response data": Starter plan — or Pro/Enterprise created with
  non-commercial indicated — may only use response data for non-commercial
  purposes.
- Per-version copyright notice must be displayed alongside displayed Scripture;
  Starter also requires visible `https://api.bible` attribution; cache <500
  consecutive verses, clear ≤14 days.
- FUMS required for web apps; mobile-only apps with no user-accessible web
  functionality are exempt.

**App facts (2026-11-27):**
- `app/(tabs)/giving.tsx` + `lib/giving.ts`: dedicated Giving tab with
  tithe/offering tiles that open a Paystack donation link
  (`EXPO_PUBLIC_PAYSTACK_PAYMENT_URL`); no content gating, no ads, no paid
  access, no in-app purchases.
- `app/(podcast)/live-podcast-member.tsx`: "Give" item inside a "More" bottom
  sheet — opt-in, non-intrusive.
- Some tiles are campaign-specific ("Sonship Conference", "Building Project"),
  which is the one ambiguous point against the "non-intrusive tithe/donation
  links" carve-out.

**Assessment:** Starter is defensible for the current design (free, ungated
Scripture + opt-in donation links closely matches the documented carve-out),
but the broad "anything that generates revenue" wording and campaign tiles mean
it is not unambiguous. Safe alternatives: written confirmation from
support@api.bible, or Pro ($29/mo, commercial, indicates commercial use at
signup). Decision pending user choice; see verification.md.

## Success Criteria

- BBE + NKJV/AMP/MSG usable in Library and live podcast per scope.
- Automated checks green; manual QA deferred to the Phase 12 preview build.
