import { BIBLE_BOOKS, getBibleBook, type BibleBook } from "./books"
import { supabase } from "../supabase"

export * from "./books"

// Bundled, self-hosted, public-domain translations - safe to ship offline
// with no ongoing licensing cost. BBE (Bible in Basic English) is public
// domain like WEB and KJV. NIV, NKJV and RSV (asked about alongside KJV)
// are all still under active copyright held by their respective publishers
// (Biblica/Zondervan, Thomas Nelson, and the National Council of Churches)
// - none are public domain, so none can be bundled this same way; adding
// one of those would mean either a paid license to redistribute the full
// text, or a live, rate-limited API call per chapter instead of a bundled
// require() below - a real product/cost decision, not a code change.
// NKJV, AMP and MSG are served by the public API.Bible proxy edge function
// (Starter plan: 3 licensed Bibles), never from a key in the client.
export type BibleTranslationId = "web" | "kjv" | "bbe" | "nkjv" | "amp" | "msg"

export const DEFAULT_BIBLE_TRANSLATION: BibleTranslationId = "web"

export const BIBLE_TRANSLATIONS: { id: BibleTranslationId; name: string; shortName: string }[] = [
  { id: "web", name: "World English Bible", shortName: "WEB" },
  { id: "kjv", name: "King James Version (1769)", shortName: "KJV" },
  { id: "bbe", name: "Bible in Basic English", shortName: "BBE" },
  { id: "nkjv", name: "New King James Version", shortName: "NKJV" },
  { id: "amp", name: "Amplified Bible", shortName: "AMP" },
  { id: "msg", name: "The Message", shortName: "MSG" },
]

export const API_BIBLE_TRANSLATIONS: BibleTranslationId[] = ["nkjv", "amp", "msg"]

export const isApiBibleTranslation = (
  translation: BibleTranslationId
): translation is (typeof API_BIBLE_TRANSLATIONS)[number] =>
  API_BIBLE_TRANSLATIONS.includes(translation as (typeof API_BIBLE_TRANSLATIONS)[number])

export const getBibleTranslationName = (translation: BibleTranslationId): string =>
  BIBLE_TRANSLATIONS.find((entry) => entry.id === translation)?.name ?? translation

/** Narrows an arbitrary string (e.g. off a signal payload) to a known
 * translation id, falling back to the default rather than trusting it
 * outright - it's read off the wire, not typed at that point. */
export const parseBibleTranslationId = (value: string | null | undefined): BibleTranslationId =>
  BIBLE_TRANSLATIONS.some((entry) => entry.id === value)
    ? (value as BibleTranslationId)
    : DEFAULT_BIBLE_TRANSLATION

type BundledBibleData = {
  translation: string
  translationName: string
  books: { id: string; chapters: string[][] }[]
}

type BundledTranslationId = Extract<BibleTranslationId, "web" | "kjv" | "bbe">

const BUNDLED_DATA_LOADERS: Record<BundledTranslationId, () => BundledBibleData> = {
  web: () => require("./data/web.json"),
  kjv: () => require("./data/kjv.json"),
  bbe: () => require("./data/bbe.json"),
}

const cache = new Map<BibleTranslationId, BundledBibleData>()

// Deferred require - each translation's multi-MB dataset is only parsed
// the first time one of its chapters is actually opened (and only for
// that translation), not at app startup or while just browsing the book
// list (lib/bible/books.ts is a tiny static array, safe to import
// anywhere).
const loadBundledData = (translation: BundledTranslationId): BundledBibleData => {
  const cached = cache.get(translation)
  if (cached) return cached

  const data = BUNDLED_DATA_LOADERS[translation]()
  cache.set(translation, data)
  return data
}

/** Returns the verse text array for a chapter (index 0 = verse 1), or [] if the book/chapter doesn't exist. */
export const getBibleChapterVerses = (
  bookId: string,
  chapter: number,
  translation: BibleTranslationId = DEFAULT_BIBLE_TRANSLATION
): string[] => {
  const book = getBibleBook(bookId)
  if (!book || chapter < 1 || chapter > book.chapterCount) return []
  if (isApiBibleTranslation(translation)) return []

  const data = loadBundledData(translation)
  const bookData = data.books.find((entry) => entry.id === bookId)
  return bookData?.chapters[chapter - 1] ?? []
}

// API.Bible book IDs, in the same order as BIBLE_BOOKS in ./books.
const API_BOOK_CODES = [
  "GEN","EXO","LEV","NUM","DEU","JOS","JDG","RUT","1SA","2SA","1KI","2KI","1CH","2CH","EZR","NEH","EST","JOB","PSA","PRO","ECC","SNG","ISA","JER","LAM","EZK","DAN","HOS","JOL","AMO","OBA","JON","MIC","NAM","HAB","ZEP","HAG","ZEC","MAL",
  "MAT","MRK","LUK","JHN","ACT","ROM","1CO","2CO","GAL","EPH","PHP","COL","1TH","2TH","1TI","2TI","TIT","PHM","HEB","JAS","1PE","2PE","1JN","2JN","3JN","JUD","REV",
]

export const getApiBibleBookCode = (bookId: string): string | null => {
  const index = BIBLE_BOOKS.findIndex((book) => book.id === bookId)
  return index >= 0 ? API_BOOK_CODES[index] : null
}

export type ApiBibleChapter = {
  verses: string[]
  reference: string
  copyright: string
}

// In-session cache so re-opening a chapter does not spend another API call.
// The edge function holds a separate 14-day cache; this one is memory-only.
const apiChapterCache = new Map<string, ApiBibleChapter>()

/** Turns the proxy's error text into a short, user-facing message. */
export const formatBibleError = (error: unknown): string => {
  const raw = error instanceof Error ? error.message : String(error ?? "")
  if (/not configured/i.test(raw)) return "Bible translations are temporarily unavailable. Please try again later."
  if (/too many requests/i.test(raw)) return "Too many requests. Please try again in a moment."
  if (/not available on this plan/i.test(raw)) return "This translation is not available."
  if (/service (error|unavailable)/i.test(raw)) return "The Bible service is unavailable right now. Please try again."
  if (/chapter not found/i.test(raw)) return "This chapter is not available in this translation."
  return raw || "This chapter could not be loaded."
}

/** Chapter verses for any translation. Bundled ones resolve synchronously;
 * API.Bible ones go through the server-side proxy so the key stays off-device. */
export const getBibleChapterVersesAsync = async (
  bookId: string,
  chapter: number,
  translation: BibleTranslationId = DEFAULT_BIBLE_TRANSLATION
): Promise<ApiBibleChapter> => {
  if (!isApiBibleTranslation(translation)) {
    return { verses: getBibleChapterVerses(bookId, chapter, translation), reference: "", copyright: "" }
  }

  const book = getApiBibleBookCode(bookId)
  if (!book || chapter < 1 || chapter > 150) throw new Error("This chapter is not available.")

  const key = `${translation}:${bookId}:${chapter}`
  const cached = apiChapterCache.get(key)
  if (cached) return cached

  const { data, error } = await supabase.functions.invoke("bible-chapter", {
    body: { translation, book, chapter },
  })
  if (error) {
    // FunctionsHttpError carries the raw Response in `context` at runtime,
    // though the invoke() return type does not expose it. Its `message` alone
    // only says "Edge Function returned a non-2xx status code".
    let detail = error.message
    try {
      const response = (error as Error & { context?: Response }).context
      const body = await response?.clone().json()
      if (body?.error) detail = String(body.error)
    } catch { /* keep the HTTP-level message */ }
    throw new Error(detail)
  }
  if (!data?.verses) throw new Error("This chapter could not be loaded.")
  const result = data as ApiBibleChapter
  apiChapterCache.set(key, result)
  return result
}

export const searchBibleBooks = (query: string): BibleBook[] => {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return BIBLE_BOOKS

  return BIBLE_BOOKS.filter((book) => book.name.toLowerCase().includes(normalized))
}

/** Reading text size bounds, shared by the reader and its reading sheet. */
export const BIBLE_FONT_SIZE_MIN = 14
export const BIBLE_FONT_SIZE_MAX = 24
export const BIBLE_FONT_SIZE_DEFAULT = 17
export const BIBLE_FONT_SIZE_STEP = 2

export const clampBibleFontSize = (size: number): number =>
  Math.min(BIBLE_FONT_SIZE_MAX, Math.max(BIBLE_FONT_SIZE_MIN, size))
