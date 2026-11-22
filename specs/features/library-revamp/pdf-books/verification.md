# Verification — PDF Books

**Status:** Draft (triad updated 2026-11-22; implementation not started)
**Date:** 2026-11-22
**Roadmap phase:** Phase 11 — Library Revamp
**Source:** PDF format chosen; user answers recorded (2026-11-22).

## Evidence

- Research on PDF options (websearch, 2026-11-22): `react-native-pdf-jsi` v6
  (Nitro/New Arch, Android PDFium + iOS PDFKit) chosen over `react-native-pdf`
  and pdf.js-in-WebView.
- Repo state: Phase 11 branch `phase-11-library-revamp`; L-1 (Bible reuse) is
  done — see `specs/features/library-revamp/INDEX.md`.
- Research on EPUB options (websearch, 2026-11-22): PDF first; WebView EPUB
  readers noted as deferred options (prose-reader, react-native-simple-epub-reader).

## User answers (2026-11-22)

- Switcher near the Sermons title swaps Sermons ↔ Books; default view is Sermons.
- Guests see books in the Library (metadata); tapping a book routes to Join.
- Upload is admin-only; category stores `null` for now (nullable column).

## To verify later (per `plan.md`)

- [ ] Migration applies cleanly; read back `pg_policies` for the `books` table.
- [ ] `npm test`, `npx tsc --noEmit`, `npm run lint` pass.
- [ ] Admin can pick + upload a PDF; the row lands in the books table with `category = null`.
- [ ] Non-admin and anonymous get 403 on insert; members can open/read.
- [ ] Guests see the books list; tapping a book routes to the shared Join flow.
- [ ] Default Library view is Sermons; switcher near Sermons title switches to Books.
- [ ] Manual QA on Android (PDFium build works) and iOS (PDFKit path).

## Known gaps / not yet done

- `react-native-pdf-jsi` install + Android PDFium integration.
- Upload UI.
- Books view + switcher.
- PDF modal.

## How to re-verify

After implementation: `npm test && npx tsc --noEmit && npm run lint`, then a
dev-device round trip:
- Library opens on Sermons; tap the switcher near "Sermons" → Books view.
- Admin: "Upload book" → pick PDF → name → Upload → appears in Books view.
- Tap a book as a member → PDF modal opens and renders.
- Tap a book as a guest → Join prompt; book still visible in Books view.
