# Verification — PDF Books

**Status:** Draft (triad written 2026-11-22; implementation not started)
**Date:** 2026-11-22
**Roadmap phase:** Phase 11 — Library Revamp
**Source:** This feature is written to the PDF format choice, see `frame.md`.

## Evidence

- Research on PDF options (websearch, 2026-11-22): `react-native-pdf-jsi` v6
  (Nitro/New Arch, Android PDFium + iOS PDFKit) chosen over `react-native-pdf`
  and pdf.js-in-WebView.
- Repo state: Phase 11 branch `phase-11-library-revamp`; L-1 (Bible reuse) is
  done — see `specs/features/library-revamp/INDEX.md`.
- Research on EPUB options (websearch, 2026-11-22): decided PDF first; WebView
  EPUB readers noted as deferred options (prose-reader, react-native-simple-epub-reader).

## To verify later (per `plan.md`)

- [ ] Migration applies cleanly; read back `pg_policies` for the `books` table.
- [ ] `npm test`, `npx tsc --noEmit`, `npm run lint` pass.
- [ ] Admin can pick + upload a PDF; the row lands in the books table.
- [ ] Non-admin gets 403 on insert; guests get 403.
- [ ] Books list shows on Library for signed-in users; PDF opens and renders.
- [ ] Manual QA on Android (PDFium build works) and iOS (PDFKit path).

## Known gaps / not yet done

- `react-native-pdf-jsi` install + Android PDFium integration.
- Upload UI.
- Books list.
- PDF modal.

## How to re-verify

After implementation: `npm test && npx tsc --noEmit && npm run lint`, then a
dev-device round trip: admin → Library → Upload book → pick PDF → name → Upload
→ books list → tap book → PDF modal.
