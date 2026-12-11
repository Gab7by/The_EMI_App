# Frame — Library UI (L-3)

**Status:** Implemented (2026-11-22)
**Roadmap phase:** Phase 11 — Library Revamp
**Feature slug:** `library-ui` under `specs/features/library-revamp/`

## Problem

The Library tab has grown organically: a header with a "Library" title and
subtitle, an icon row with a "Read Bible" button and book-music icon, a
"Sermons" section with title + count, the search box, the member disclaimer
modal, the sermons ScrollView, the MiniPlayerBar, and the RecordingPlayerScreen.

Phase 11's L-2 (PDF books) is in the Library now — books appear in the Books
view, admins can upload, and tapping opens the PDF in `PdfView` — but the UI
was not built *for* books. L-3: the Library UI itself — books and sermons
become first-class sections with a three-way switcher (Sermons default,
Books, Bible), per the user's decisions (own chip for the Bible — header icon
removed; Books view already had the upload button wired).

## Outcome

The Library has a three-way switcher near the Sermons title:
`Sermons` (default) · `Bible` · `Books`. Tapping a chip switches `view`.

- **Bible** → shared `BibleReader` (`components/podcast/bibleReader.tsx`),
  same component as the podcast screens; close returns to Sermons.
- **Books** → Books view (L-2 behavior preserved): admin "Upload Book"
  button opens the upload modal; books list with name/size/date rows.
- **Sermons** (default) → recordings list, search, disclaimer (L-2/L-3).

Guests see all three chips; books tap routes to Join; upload stays
admin-only. Header "Read Bible" icon removed — the chip is the single
entry point.

## Scope

- `app/(tabs)/library.tsx`: three-way conditional —
  `view === 'bible'` → `BibleReader` (close → Sermons),
  `view === 'books'` → books fragment, else sermons fragment.
- Switcher: `(['sermons', 'bible', 'books'] as const)`; chips render
  Sermons/Bible/Books with `accessibilityLabel`s; default `view = 'sermons'`.
- Books view (L-2 preserved): header "Books" + admin "Upload Book" → modal;
  list rows: name `font-medium` 2 lines, second line `text-[11px]` `#8FA396`
  (`{date} · {size}`); empty state; count footer; PDF modal unchanged.
- Guest/admin/member branches intact (member/admin open PDF via `getBookSignedUrl`).

## Out of Scope

- iOS slider and forward/seek fixes (that's L-4).
- Books sales, categories, guest login prompts, share, legal screens.
- Backend changes for books (L-2 covered that).

## Constraints

- Keep signed-in, admin, and guest branches intact (guests see books; member/admin get book open).
- Preserve the L-2 features: upload modal, PDF modal.

## Evidence

- L-2 (`ace8ed5`): `app/(tabs)/library.tsx` mounts `BibleReader` + Books view with switcher near the Sermons title (default Sermons); `lib/books.ts`; books migration applied live.
- L-3 (`app/(tabs)/library.tsx`): three-way conditional; `BibleReader` at `view === 'bible'`; switcher chips `['sermons','bible','books']`; `isBibleOpen` state removed.

## Risks

- Switching books into a switcher view risks changing Books reachability;
  all three views stay reachable via the chip.
