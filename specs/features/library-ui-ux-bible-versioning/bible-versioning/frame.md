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

## Success Criteria

- BBE + NKJV/AMP/MSG usable in Library and live podcast per scope.
- Automated checks green; manual QA deferred to the Phase 12 preview build.
