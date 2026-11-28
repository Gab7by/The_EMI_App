# Plan — Library Experience Redesign (L-12.2)

**Status:** Approved 2026-11-28. Steps 1–5 implemented; Step 6 OTA published
(preview, 2026-11-28) and manual QA pending.
**Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
**Frame:** [`frame.md`](./frame.md)

## Approach

Rebuild the Library shell around a full-width section rail and a morphing
header, then fix each section behind it: Sermons states, Books (including the
missing storage bucket), and Bible (start screen + compact reader). Add one
shared pressed-feedback primitive and one lightweight sheet so the fixes are
consistent rather than one-off.

Rejected alternative: patching only the pill colours and the upload modal. It
would leave the stale "Sermons" label, the cross-section search/count, the
Bible re-entry bug, and the missing bucket in place — i.e. it would not satisfy
the report.

## Steps

### Step 0 — Approval gate

**Status:** Approved 2026-11-28.

Frame + plan approved by the user. No code before this is checked.

### Step 1 — Shared primitives and section model

**Goal:** one pressed-feedback primitive, one sheet, one source of truth for the
three sections.

**Work:**

- `components/ui/pressable-scale.tsx` — pressed scale/opacity (array style so
  NativeWind's `className` still merges), optional `haptic`
  (`light`/`medium`/`selection`), `android_ripple`, forwards
  `accessibilityRole`, `accessibilityLabel`, `accessibilityState`, `disabled`,
  `hitSlop`, and `style`.
- `components/ui/sheet.tsx` — transparent `Modal` bottom sheet with backdrop,
  drag handle, close button, safe-area padding, keyboard avoidance, and a
  `visible`/`onClose` contract. No new dependency.
- `lib/library-sections.ts` — `LIBRARY_SECTIONS` in display order
  (`sermons`, `books`, `bible`), per-section `{ label, subtitle, icon }`, and
  `previousSectionAfterBibleClose(current)`.
- Tests: `lib/library-sections.test.ts` (order is Sermons → Books → Bible;
  subtitles are distinct; Bible-close returns the section you came from).

**Verification:** `npm test -- --runInBand`; `npm run typecheck`.

**Gate G1:** visual check of the two primitives on device (press scale, ripple,
sheet open/close, backdrop, keyboard).

**Rollback:** revert the step; no consumers yet.

### Step 2 — Library shell: header, rail, content ownership

**Goal:** the top of the screen reflects and controls the active section.

**Work:**

- `components/library/library-header.tsx` — "Library" title, animated subtitle
  from the section model, contextual right-side action slot.
- `components/library/library-section-rail.tsx` — full-width three-segment
  control: icon + label, animated lime thumb (`withTiming`, measured with
  `onLayout`), `accessibilityRole="tab"`, selected state, `hapticSelection()`.
  Optional horizontal swipe on the content area advances/retreats the section
  and moves the thumb.
- `app/(tabs)/library.tsx`:
  - order Sermons → Books → Bible;
  - remove the hard-coded "Sermons" label, the always-on count, and the
    cross-section search bar;
  - move search inside the Sermons section;
  - render each section in a `flex-1` content area so it owns the screen;
  - remember the section before Bible and return to it on close;
  - clear `bibleBookId`/`bibleChapter` on Bible entry and close (Library only).
- Keep the guest disclaimer modal behaviour unchanged.

**Verification:** typecheck; manual check of all three sections at 320 pt and
430 pt widths; no clipped labels; no stale text.

**Gate G2:** design review of the rail + header on device before touching the
sections.

**Rollback:** revert the step; the old inline layout returns.

### Step 3 — Sermons section

**Goal:** the sermon list is correct and responsive, with real states.

**Work:**

- Move the count ("15 recordings") into the Sermons section header, not the
  global row.
- Add an error state for the recordings query (`isError` → readable message +
  retry) alongside the existing loading/empty/refreshing states.
- Add pressed feedback to `RecordingItem` and `MiniPlayerBar` via
  `PressableScale`; keep the memoized row and the per-row progress contract.
- Keep guest lock overlay and Join routing unchanged.
- Optional: replace the "Load more" button with an end-reached trigger; keep
  the button if the list is small.

**Verification:** `npm test`, `npm run typecheck`, `npm run lint`; manual
guest/member/admin pass.

**Rollback:** revert the step.

### Step 4 — Books: bucket, data layer, upload, states

**Goal:** upload works end to end and every state is honest.

**Work:**

- **Migration** `supabase/migrations/20261128120000_create_books_storage_bucket.sql`:
  - `insert into storage.buckets (id, name, public, file_size_limit,
    allowed_mime_types) values ('books','books',false,52428800,
    array['application/pdf']) on conflict (id) do nothing;`
  - rollback note: `delete from storage.buckets where id='books' and not exists
    (select 1 from storage.objects where bucket_id='books');`
  - the existing policies from `20261122153000` then apply unchanged.
- `lib/books.ts`:
  - `getBooks` throws a typed error instead of returning `[]`;
  - `uploadBook` returns `{ ok: true, book } | { ok: false, code, message }`
    with readable mappings (bucket missing, RLS, too large, wrong type,
    network);
  - use the proven audio/image path — `fetch(uri) → arrayBuffer()` and
    `upload(path, arrayBuffer, { contentType: 'application/pdf', upsert:
    false })` — not `File.bytes()`;
  - extract pure `validateBookFile()` and `mapBookUploadError()` into
    `lib/book-upload.ts` (no Supabase import) so they are unit-testable;
  - clean up the uploaded object if the `books` insert fails.
- `components/library/book-row.tsx` — PDF tile, name, `date · size`, chevron,
  pressed feedback, guest-aware press.
- `components/library/upload-book-sheet.tsx` — mirrors the music sheet:
  - `Sheet` with drag handle, title "Upload book", close X, backdrop tap, and
    Android back all dismiss (no "press back to close" trap);
  - subtitle "PDF only · up to 50 MB";
  - dashed pick card with a lime circular `FileText` icon and "Choose a PDF",
    then a solid card with filename + size + "Replace";
  - labelled "Book name" field pre-filled from the filename;
  - inline red error banner with `AlertCircle` (not an `Alert`);
  - footer: `Cancel` ghost pill + lime `Upload` pill with **dark** text and a
    spinner; disabled state uses `#184832` with muted text;
  - reset all state on close; block dismissal while uploading.
- `app/(tabs)/library.tsx` Books section:
  - skeleton rows while loading (not a lone spinner);
  - empty state with a large lime-tinted book glyph, a real title, role-aware
    body copy, and an admin "Upload your first book" CTA;
  - error state with retry;
  - a proper `+ Upload` pill in the section's meta row (not cramped beside the
    heading);
  - PDF modal: loading, signed-URL failure + retry, `PdfView` error state;
- Tests: `lib/book-upload.test.ts` (validation, size/type rejection, error
  mapping) and `lib/books.test.ts` only if a non-Supabase helper remains.

**Gate G3:** approve applying the bucket migration to the live project, then
read it back:

```sql
select id, public, file_size_limit, allowed_mime_types
from storage.buckets where id = 'books';
```

**Verification:** admin upload round trip on device; member open; guest Join
prompt; force an error to see the retry state.

**Rollback:** revert the code step; the bucket can stay (empty) or be dropped
with the rollback SQL above.

### Step 5 — Bible: home, start/reset, compact reader

**Goal:** the Library Bible flow starts at the beginning, reads comfortably, and
keeps the live podcast behaviour.

**Work:**

- `components/podcast/bibleReader.tsx`:
  - add a `Bible home` step: translation chips (all six, full names) + search +
    OT/NT book list; book → chapters → reader;
  - compact reader header (back, `Book Chapter`, close);
  - remove the top translation row; add a floating reading button (current
    version abbreviation) that opens `components/podcast/bibleReadingSheet.tsx`
    with Translation + Text size;
  - serif reading face, tighter top spacing, superscript lime verse numbers;
  - bottom bar `‹ Prev · Chapters · Next ›`;
  - keep copyright + `https://api.bible` visible (placement decided at this
    step; must not disappear);
  - keep `isHost` + `onShare` and the host share control.
- `app/(tabs)/library.tsx`: Library-only start/reset (clear book/chapter on
  entry and close) and return to the previous section.
- Live podcast: verify no prop or behaviour change; the member jump-to-shared
  reading must still work.

**Verification:** typecheck, tests, lint; manual Library and live-podcast
reader pass for guest/member/admin; host share → member jump.

**Gate G4:** design review of the compact reader on device before OTA.

**Rollback:** revert the step; the previous reader returns.

### Step 6 — Checks, docs, OTA, QA

**Goal:** ship JS-only to the preview channel and record the evidence.

**Work:**

- `npm test`, `npm run typecheck`, `npm run lint` (0 errors).
- Update `verification.md`, the Phase 12 `INDEX.md`, and `specs/roadmap.md`.
- Fix the stale phase index in `specs/features/README.md` (Phase 12 is
  `library-ui-ux-bible-versioning`; Phase 13 is `data-storage-cleanup`).
- Publish `eas update --branch preview` (after the preview build that includes
  `react-native-nitro-modules` exists). No native change.
- Run the manual QA rows in `verification.md`.

**Gate G5:** approve publishing the OTA.

## File allowlist

App / UI:

- `app/(tabs)/library.tsx`
- `components/library/library-header.tsx` (new)
- `components/library/library-section-rail.tsx` (new)
- `components/library/book-row.tsx` (new)
- `components/library/upload-book-sheet.tsx` (new)
- `components/ui/pressable-scale.tsx` (new)
- `components/ui/sheet.tsx` (new)
- `components/recording/RecordingItem.tsx`
- `components/recording/MiniPlayerBar.tsx`
- `components/recording/RecordingPlayerScreen.tsx` (pressed feedback only)
- `components/podcast/bibleReader.tsx`
- `components/podcast/bibleReadingSheet.tsx` (new)

Logic:

- `lib/library-sections.ts` (new)
- `lib/book-upload.ts` (new)
- `lib/books.ts`
- `lib/bible/index.ts` (export helpers only; no new translations)
- `types/book-types.ts` (only if a result type is added)

Backend:

- `supabase/migrations/20261128120000_create_books_storage_bucket.sql` (new)

Tests:

- `lib/library-sections.test.ts` (new)
- `lib/book-upload.test.ts` (new)
- `lib/bible.test.ts` (new)

Docs:

- `specs/features/library-ui-ux-bible-versioning/library-experience/frame.md`
- `specs/features/library-ui-ux-bible-versioning/library-experience/plan.md`
- `specs/features/library-ui-ux-bible-versioning/library-experience/verification.md`
- `specs/features/library-ui-ux-bible-versioning/INDEX.md`
- `specs/roadmap.md`
- `specs/features/README.md`

Any file outside this list stops the step and comes back for approval.

## Verification

- Every step: `npm run typecheck`.
- Logic steps: `npm test -- --runInBand`.
- All steps: `npm run lint` (0 errors; warnings must not grow).
- Manual QA matrix: guest / member / admin × Sermons / Books / Bible, plus the
  live-podcast reader and host share.
- Device widths: ~320 pt (small) and ~430 pt (large).
- Offline / forced-error pass for Books and API.Bible.

## Risks and rollback

- **Bucket migration:** additive and idempotent (`on conflict do nothing`).
  Rollback drops it only when empty. No table or policy change.
- **Shared Bible reader:** the Library-only reset lives in `library.tsx`; the
  reader's live-podcast path must not change. If it does, revert step 5.
- **Upload body type:** if `Uint8Array` fails on device, switch to
  `ArrayBuffer`; no schema impact.
- **Rail animation:** if it janks on low-end Android, drop the thumb animation
  and keep the selected background.
- **OTA:** publish only after the preview build that includes the nitro peer.
  A JS update cannot add native code.
- Whole-feature rollback: revert the step commits in reverse order; the bucket
  may remain empty.

## Definition of done

- Frame + plan approved.
- Steps 1–6 checked; `npm test`, `npm run typecheck`, `npm run lint` pass.
- Books upload round trip verified on device; guest/member/admin branches
  verified.
- Bible Library flow and live-podcast share verified.
- `verification.md` current; Phase 12 index and roadmap status updated.
- OTA published to preview and QA rows checked.
