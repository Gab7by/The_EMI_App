# Frame — Library Experience Redesign (L-12.2)

**Status:** Proposed (2026-11-28) — drafted from a code + live-database audit;
awaiting approval before implementation.
**Phase:** Phase 12 — Library UI/UX Improvements And Bible Versioning
**Mini feature:** L-12.2 — Library experience redesign
**Supersedes:** the original L-12.2 wording ("app-wide UI/UX sweep"), which moves
to a later phase. See "Out of scope".

## Problem

A manual pass over the Library after the Phase 12 preview build found five
concrete defects. They are not cosmetic opinions; each maps to code or live
project state.

1. **The section switcher is broken and lies about state.**
   - `app/(tabs)/library.tsx:274` renders a hard-coded lime **"Sermons"** label
     outside the view conditional. It stays on screen on Books and Bible.
   - The three pills (`:277-291`) put `text-[#8FA396]` on the `Pressable`, which
     is a `View`. React Native does not inherit colour from a `View` to a
     `Text`, so the child `Text` (no colour class) renders black on the dark
     background. Inactive labels are effectively invisible.
   - The count at `:293-297` is always `filteredRecordings.length`, so Books
     shows a recording count.
   - Order is `['sermons', 'bible', 'books']` (`:278`); Books should precede
     Bible.
   - Six-pill translation rows and three-pill section rows were never verified
     on a narrow device.

2. **The section does not own the screen.** The search field (`:300-316`) and
   the count row sit outside the view conditional and render on every section.
   Books repeats its own "Books" heading (`:373`) under the switcher. The
   Library's static subtitle ("Sermons, books, and teachings", `:261`) never
   reflects the active section.

3. **Books upload does not work, and its UI is unfinished.**
   - **Root cause (live project, 2026-11-28):** there is no `books` storage
     bucket. `storage.buckets` contains avatars, chat-images,
     home-slider-images, music, podcast-covers, recordings, and
     testimony-images only. The migration comment
     (`20261122153000_add_books_table_and_policies.sql:10`) says the bucket is
     "created in the Supabase Dashboard"; that manual step was never done.
     Policies exist, uploads cannot succeed. `public.books` has 0 rows.
   - The round trip was never device-verified
     (`specs/features/library-revamp/pdf-books/verification.md:34`).
   - The upload modal has no close control and no backdrop dismissal
     (`library.tsx:520-567`); the only way out is the Android hardware back
     button. The enabled Upload button is white text on lime (`:560`);
     `uploadBook` collapses every failure to `null` (`lib/books.ts:44-67`) so
     the alert cannot say why.
   - `getBooks` swallows errors and returns `[]` (`lib/books.ts:15-19`), so a
     failed query renders as "No books yet".
   - A failed signed URL leaves the PDF viewer spinning forever
     (`library.tsx:505-514`).
   - The empty state is a generic icon + two lines with no next action, and the
     inline "Upload Book" pill is cramped next to the section title.

4. **Bible is hard to enter and hard to read.**
   - `BibleReader` initialises to the reader whenever `bookId && chapter` exist
     (`components/podcast/bibleReader.tsx:53`), and the Library never clears
     them (`library.tsx:39-40`). Closing and reopening jumps straight back to
     the last chapter instead of the start of the flow.
   - `onClose` always returns to Sermons (`library.tsx:359`), even when the user
     came from Books.
   - Before verse 1 the reader stacks `insets.top` + header + a translation row
     + a font-size row + list padding (`bibleReader.tsx:100, 354, 373, 405,
     440`), which is what reads as "text shifted downwards".
   - The translation switcher is a full-width row at the top; there is no
     Library start screen that lets the reader choose a version and a book
     first.

5. **No touch feedback.** The Library surfaces use bare `Pressable` with no
   pressed style, ripple, or haptic (`RecordingItem`, book rows, chapter cells,
   translation pills, nav buttons, mini player). This is the "from not having
   any touch feedback" part of the report.

## Outcome

When L-12.2 is done:

- The Library has one full-width section rail (Sermons → Books → Bible) with a
  sliding lime indicator, icon + label, a header subtitle that changes per
  section, and no stale label or cross-section count.
- Each section owns the content area. Search exists only in Sermons; Books has
  no duplicate heading; the active section is obvious from the header.
- Books upload works end to end on device: private `books` bucket exists, an
  admin can pick, name, upload, and see the book; members can open the PDF;
  guests still get the Join prompt.
- Books handles loading (skeleton), empty (role-aware copy + admin CTA), error
  (readable message + retry), and PDF-failure states.
- The Library Bible flow always starts at a Bible home (version chooser + book
  list), then chapters, then the reader; closing returns to the section you
  came from and resets the flow.
- The reader is compact: no translation row at the top, a floating reading
  button for version + text size, text starting near the top, and visible
  copyright/attribution.
- Live podcast keeps its current behaviour: a host's shared reading still jumps
  the member to the shared book/chapter/translation.
- Interactive Library surfaces give visible pressed feedback and a light
  haptic.

## Scope

- Library shell: header, section rail, section metadata, content ownership.
- Sermons: search placement, count placement, loading/empty/error states,
  touch feedback on rows and the mini player.
- Books: bucket migration, data-layer error results, upload sheet, book list
  states, PDF viewer states.
- Bible: Library start/reset flow, Bible home (versions + books), compact
  reader, floating reading sheet, live-podcast parity.
- Shared UI primitives used by the above (`PressableScale`, a lightweight
  sheet).
- Tests for the new pure logic and the guest/member/admin branches.
- Phase docs and verification.

## Out of scope

- **Library background playback.** It needs a root-level player store, an
  owner-aware foreground service, and live-priority arbitration. It is
  behaviour, not styling, and is proposed as its own later phase/triad
  (`library-background-playback`).
- **The app-wide UI/UX sweep.** The original L-12.2 scope is moved to a later
  phase so this Library pass keeps a clean QA gate.
- **Share preview metadata.** The `v0-the-menorah.vercel.app` share site is
  external; the badge/OG fix happens there, not in this repo.
- New Bible translations or changes to the API.Bible proxy.
- Schema/RLS changes beyond creating the missing `books` storage bucket.
- Guest, member, or admin access changes.
- New native dependencies, config plugins, or permissions.

## Constraints

- Preserve guest/member/admin behaviour. Guests read book metadata and the
  Bible; tapping a book or a recording routes to the shared Join flow; the
  recording player never opens for a guest.
- Route guards remain UX only; RLS and edge functions stay the enforcement.
- The `books` bucket is **private**, PDF-only, with a size limit; files are read
  through signed URLs.
- No anonymous INSERT/UPDATE/DELETE. The existing `books` table and storage
  policies are reused; only the bucket row is added.
- OTA-safe: no native dependency, `app.json`, or permission change. Only JS and
  one SQL migration.
- Reuse the existing dark-green/lime palette, NativeWind, `expo-haptics`,
  `expo-linear-gradient`, `lucide-react-native`, Reanimated, and the existing
  `components/ui/` primitives. No second design language.
- Touch targets at least 44×44 where practical; icon-only controls get labels;
  state is not conveyed by colour alone.
- API.Bible Starter attribution stays visible (citation + `https://api.bible`
  link). Moving it must not make it disappear.
- The Bible reader is shared with the live podcast. Changes must keep the host
  "Share with everyone" path and the member jump-to-shared-reading path intact.

## Reference patterns (existing uploads, 2026-11-28)

The Books flow must match how the app already uploads music and images, not
invent a parallel style:

- **Audio (background music)** — `components/podcast/musicSheet.tsx`:
  `PodcastBottomSheet` with a backdrop `Pressable` that closes on outside tap
  plus `onRequestClose` for Android back; a dashed pick card with a lime
  circular icon and the chosen filename; `Clear` + `Upload` pills with dark
  text on lime and a spinner; a success/error banner with `CheckCircle2` /
  `AlertCircle`; disabled buttons use `#184832` with muted text; the upload
  block sits below the list because it is an occasional action.
- **Audio data layer** — `lib/storage.ts:141-186`: `DocumentPicker` with
  `copyToCacheDirectory: true`, then `fetch(uri) → arrayBuffer()` and
  `supabase.storage.upload(path, arrayBuffer, { contentType, upsert: false })`.
  This is the proven RN body type; `uploadBook` should copy it instead of
  `File.bytes()`.
- **Images** — `lib/storage.ts:65-94` uses the same `fetch → arrayBuffer`
  path; `app/(profile)/slider-images.tsx` shows the replace-in-place and
  busy-state pattern (pencil overlay, `ActivityIndicator`, `hapticSuccess`).
- **Sheet shell** — `components/podcast/livePodcastShared.tsx:1541-1594`
  (`PodcastBottomSheet`): nested `SafeAreaProvider` inside the `Modal` so the
  sheet measures the real bottom inset, backdrop press, `maxHeight` 82%,
  `rounded-t-[24px]`, drag handle.

The new `components/ui/sheet.tsx` mirrors that shell for Library surfaces
without coupling the Library to the podcast component.

## Approved decisions (2026-11-28)

1. **Section switcher:** full-width rail with a sliding lime thumb, icon +
   label, morphing header subtitle, optional horizontal swipe. (Rejected: cover
   cards, full pager, colour-only fix.)
2. **Bible entry:** a Bible home screen with translation chips + searchable
   book list, then chapters, then reader. Version can be changed later from the
   reader.
3. **Recording:** Phase 12 / L-12.2 as a full triad, not a mini feature. The
   app-wide sweep moves later.
4. **Books bucket:** create it with a timestamped migration, then verify it
   against the live project.

## Evidence

- Code audit (2026-11-28): `app/(tabs)/library.tsx`,
  `components/podcast/bibleReader.tsx`, `components/recording/RecordingItem.tsx`,
  `components/recording/MiniPlayerBar.tsx`, `lib/books.ts`.
- Live database (2026-11-28): `select id, name, public from storage.buckets`
  returned no `books` row; `select count(*) from public.books` returned `0`.
- Existing policies (2026-11-28): `pg_policies` for `storage.objects` shows
  `Admins can upload books to storage` (INSERT) and `Members and admins can read
  book files` (SELECT), both scoped to `bucket_id = 'books'`.
- Prior spec (2026-11-22): `pdf-books/verification.md` records the upload round
  trip as still pending.
- Build constraint: the preview build is being rebuilt for the missing
  `react-native-nitro-modules` peer (`bfebd1d`); after that, JS-only changes can
  ship through `eas update` on the preview channel.

## Success criteria

A human can verify all of these on a preview build:

1. Library opens on Sermons; the rail shows Sermons, Books, Bible in that order;
   no stale "Sermons" label appears on Books/Bible; no sermon count appears on
   Books.
2. Switching sections changes the header subtitle and the content area fills
   the screen; search appears only in Sermons.
3. Admin uploads a PDF: pick, name, upload, success, appears in Books; member
   opens it; guest sees it and gets the Join prompt.
4. Turning off the network (or forcing a bad key) shows readable error states
   with retry, not infinite spinners or "No books yet".
5. Bible opens at the Bible home, not the last chapter; version and book can be
   chosen; the reader starts near the top; the floating button changes version
   and text size; closing returns to the previous section and resets the flow.
6. A host's shared reading still moves a member to the shared passage in the
   live podcast.
7. Every tappable Library control shows pressed feedback; no invisible labels
   on a narrow phone.

## Risks and open questions

- **RN upload body.** `uploadBook` currently sends a `Uint8Array`
  (`lib/books.ts:39-42`). Supabase's own guidance says RN should send an
  `ArrayBuffer` and that Blob/File/FormData "does not work as intended". After
  the bucket exists, the round trip must be verified; switch to `ArrayBuffer`
  if it fails.
- **Shared reader regression.** The Bible reader is used by both Library and
  live podcast. The Library-only start/reset must be implemented in the parent
  (clearing `bookId`/`chapter`), not by changing the shared component's
  live-podcast behaviour.
- **Rail motion on low-end Android.** Reanimated thumb animation must stay on
  the UI thread; fall back to a non-animated selected background if it janks.
- **OTA runtime.** The preview build must be rebuilt once for the nitro peer
  before OTA updates can be trusted.
- **Open:** should the rail also support horizontal swipe, or is tap-only
  enough for v1?
- **Open:** should the Bible home remember the last translation between
  sessions (not the chapter), or always default to `web`?
- **Open:** copyright placement in the compact reader — pinned one/two-line
  citation vs. a footer at the end of the chapter. Compliance requires it to
  stay visible; the exact treatment is a step-6 design decision.
- **Open:** the 50 MB per-book limit is a proposal; confirm it is acceptable.
