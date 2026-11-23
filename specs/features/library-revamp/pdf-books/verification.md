# Verification — PDF Books

**Status:** Implementation done (code + migration + MF-2 functions live); manual device QA pending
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

## Verification status (2026-11-22)

Live on the project:

- [x] Migration `20261122153000_add_books_table_and_policies` applied; `pg_policies` read back: `Guests and members can read books` (SELECT, public), `Admins can insert/update/delete books`, `Admins can upload books to storage`, `Members and admins can read book files`.
- [x] `npm test`, `npx tsc --noEmit`, `npm run lint` pass in this branch.
- [x] MF-2 live: `livekit-egress-ended` v1 ACTIVE (verify_jwt=false, WebhookReceiver-validated), `livekit-stop-recording` v19 ACTIVE (verify_jwt=true, host-only auth + stop-all), `livekit-start-recording` v16 ACTIVE (part_number=1).

Pending verification:

- [ ] Admin pick + upload round trip on device.
- [ ] PDF modal renders on device.
- [ ] Guests see the books list; tapping a book routes to the shared Join flow.

## Known gaps / not yet done

- Manual QA on Android (PDFium build works) and iOS (PDFKit path).
- Admin upload / member read round trips pending device testing.

## How to re-verify

After implementation: `npm test && npx tsc --noEmit && npm run lint`, then a
dev-device round trip:
- Library opens on Sermons; tap the switcher near "Sermons" → Books view.
- Admin: "Upload book" → pick PDF → name → Upload → appears in Books view.
- Tap a book as a member → PDF modal opens and renders.
- Tap a book as a guest → Join prompt; book still visible in Books view.
