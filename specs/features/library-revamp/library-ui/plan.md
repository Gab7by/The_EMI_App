# Plan — Library UI (L-3)

**Roadmap phase:** Phase 11 — Library Revamp

## Approach

Two-stage: (1) agree on the layout via open decisions, (2) restructure the
Library screen around those decisions — extract the Sermons view and Books
view as first-class sections with consistent visuals, polish L-2's surfaces.

Rejected alternative: a full redesign in one go — L-3 should land incrementally.

## Steps (gates after each) — all done (2026-11-22)

1. ✅ Decisions confirmed: three-way switcher, Bible own chip, default Sermons,
   upload wired (already in L-2).
2. ✅ Restructured `app/(tabs)/library.tsx`: three-way conditional — `view === 'bible'`
   → `BibleReader` (close → Sermons), `view === 'books'` → books fragment, else
   sermons fragment; removed unused `isBibleOpen` state; switcher chips
   `['sermons','bible','books']`; header "Read Bible" icon removed.
3. ✅ Books view kept/polished per L-2 (upload modal, rows, empty state).
4. ✅ Styling pass: reused existing tokens; no new tokens.
5. ✅ Verify: `npx tsc --noEmit`, `npm run lint`, `npm test` pass.

## File Allowlist

- `app/(tabs)/library.tsx`
- `components/library/books-view.tsx` (new, if arrangement needs it)
- `components/library/sermons-view.tsx` (new, if arrangement needs it)
- `specs/features/library-revamp/library-ui/frame.md`
- `specs/features/library-revamp/library-ui/plan.md`
- `specs/features/library-revamp/library-ui/verification.md`
- `specs/features/library-revamp/INDEX.md`

## Rollback

Revert the screen restructure; L-2 (books data + PDF modal) remains.
