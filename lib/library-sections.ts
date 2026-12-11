/**
 * Pure section model for the Library. Kept free of React Native / icon imports
 * so it can be unit-tested without the app runtime.
 *
 * Display order is intentional: Sermons → Books → Bible.
 */
export type LibrarySection = "sermons" | "books" | "bible"

export type LibrarySectionMeta = {
  id: LibrarySection
  label: string
  subtitle: string
}

export const LIBRARY_SECTIONS: readonly LibrarySectionMeta[] = [
  {
    id: "sermons",
    label: "Sermons",
    subtitle: "Recorded sessions and teachings",
  },
  {
    id: "books",
    label: "Books",
    subtitle: "PDF books from the ministry",
  },
  {
    id: "bible",
    label: "Bible",
    subtitle: "Scripture in six translations",
  },
] as const

export const DEFAULT_LIBRARY_SECTION: LibrarySection = "sermons"

export const getLibrarySection = (id: LibrarySection): LibrarySectionMeta =>
  LIBRARY_SECTIONS.find((section) => section.id === id) ?? LIBRARY_SECTIONS[0]

/**
 * The Bible opens as a full-screen flow. When it closes, return the user to
 * the section they came from; if that was somehow Bible itself, fall back to
 * Sermons rather than leaving the screen blank.
 */
export const sectionToRestoreAfterBibleClose = (
  previous: LibrarySection
): LibrarySection => (previous === "bible" ? DEFAULT_LIBRARY_SECTION : previous)
