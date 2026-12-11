import { File, Paths } from 'expo-file-system'

/**
 * Where a member stopped in a book, stored on this device only.
 *
 * The reader asks for this before it opens a PDF, so it must be cheap: the
 * whole map is loaded once, kept in memory, and written back on a short debounce.
 */
export type ReadingPosition = {
    /** Zero-based PDF page index, matching `PdfView` page events. */
    page: number
    /** Page count observed on the last read, used to clamp stale positions. */
    pageCount?: number
    updatedAt: number
}

export type ReadingPositionMap = Record<string, ReadingPosition>

export const MAX_READING_POSITIONS = 50

const FILE_NAME = 'book-reading-positions.json'
const WRITE_DEBOUNCE_MS = 800

const positionFile = () => new File(Paths.document, FILE_NAME)

/**
 * Tolerant parse: a missing, corrupt, or unexpected file must never block a
 * reader from opening. Invalid entries are dropped individually.
 */
export const parseReadingPositions = (
    raw: string | null | undefined
): ReadingPositionMap => {
    if (!raw) return {}

    try {
        const value: unknown = JSON.parse(raw)
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return {}
        }

        const positions: ReadingPositionMap = {}
        for (const [bookId, entry] of Object.entries(
            value as Record<string, unknown>
        )) {
            if (!bookId || !entry || typeof entry !== 'object') continue

            const record = entry as Record<string, unknown>
            const page = Number(record.page)
            if (!Number.isFinite(page)) continue

            const updatedAt = Number(record.updatedAt)
            const pageCount = Number(record.pageCount)

            positions[bookId] = {
                page: Math.max(0, Math.floor(page)),
                ...(Number.isFinite(pageCount) && pageCount > 0
                    ? { pageCount: Math.floor(pageCount) }
                    : {}),
                updatedAt: Number.isFinite(updatedAt) ? updatedAt : 0,
            }
        }

        return positions
    } catch {
        return {}
    }
}

/** Keeps a page inside a document, even when a saved page outlives a re-upload. */
export const clampPage = (
    page: number,
    pageCount?: number | null
): number => {
    const safePage = Number.isFinite(page) ? Math.max(0, Math.floor(page)) : 0
    if (!pageCount || !Number.isFinite(pageCount) || pageCount <= 0) {
        return safePage
    }
    return Math.min(safePage, Math.max(0, Math.floor(pageCount) - 1))
}

/** Returns a new map with the entry updated and only the most recent kept. */
export const setReadingPosition = (
    map: ReadingPositionMap,
    bookId: string,
    position: ReadingPosition,
    limit = MAX_READING_POSITIONS
): ReadingPositionMap => {
    if (!bookId) return map

    const next: ReadingPositionMap = {
        ...map,
        [bookId]: {
            ...position,
            page: Math.max(0, Math.floor(position.page)),
        },
    }

    const entries = Object.entries(next)
    if (entries.length <= limit) return next

    entries.sort(([, a], [, b]) => b.updatedAt - a.updatedAt)
    return Object.fromEntries(entries.slice(0, limit))
}

/** Returns a new map without the book's entry. */
export const clearReadingPosition = (
    map: ReadingPositionMap,
    bookId: string
): ReadingPositionMap => {
    if (!(bookId in map)) return map
    const next = { ...map }
    delete next[bookId]
    return next
}

// --- Device storage -------------------------------------------------------

let cache: ReadingPositionMap | null = null
let loading: Promise<ReadingPositionMap> | null = null
let writeTimer: ReturnType<typeof setTimeout> | null = null

const writeNow = (): void => {
    if (!cache) return

    try {
        const file = positionFile()
        if (!file.exists) {
            try {
                file.create()
            } catch {
                // Another write created it first; writing still works.
            }
        }
        file.write(JSON.stringify(cache))
    } catch (error) {
        console.error('saveReadingPositions error:', error)
    }
}

const scheduleWrite = (): void => {
    if (writeTimer) clearTimeout(writeTimer)
    writeTimer = setTimeout(() => {
        writeTimer = null
        writeNow()
    }, WRITE_DEBOUNCE_MS)
}

export const loadReadingPositions = async (): Promise<ReadingPositionMap> => {
    if (cache) return cache

    if (!loading) {
        loading = (async () => {
            try {
                const file = positionFile()
                cache = file.exists
                    ? parseReadingPositions(await file.text())
                    : {}
            } catch (error) {
                console.error('loadReadingPositions error:', error)
                cache = {}
            }
            return cache
        })()
    }

    return loading
}

export const getReadingPosition = async (
    bookId: string
): Promise<ReadingPosition | null> => {
    const positions = await loadReadingPositions()
    return positions[bookId] ?? null
}

/** Updates memory now and writes soon; failures never block reading. */
export const saveReadingPosition = async (
    bookId: string,
    position: ReadingPosition
): Promise<void> => {
    if (!bookId) return

    const positions = await loadReadingPositions()
    cache = setReadingPosition(positions, bookId, position)
    scheduleWrite()
}

export const removeReadingPosition = async (bookId: string): Promise<void> => {
    if (!bookId) return

    const positions = await loadReadingPositions()
    cache = clearReadingPosition(positions, bookId)
    scheduleWrite()
}

/** Writes any pending change immediately, e.g. when the reader closes. */
export const flushReadingPositions = async (): Promise<void> => {
    if (writeTimer) {
        clearTimeout(writeTimer)
        writeTimer = null
    }
    if (!cache) return
    writeNow()
}
