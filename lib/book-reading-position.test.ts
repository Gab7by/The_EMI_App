import {
    clampPage,
    clearReadingPosition,
    MAX_READING_POSITIONS,
    parseReadingPositions,
    setReadingPosition,
    type ReadingPositionMap,
} from './book-reading-position'

describe('parseReadingPositions', () => {
    it('returns an empty map for missing or corrupt input', () => {
        expect(parseReadingPositions(null)).toEqual({})
        expect(parseReadingPositions('')).toEqual({})
        expect(parseReadingPositions('not json')).toEqual({})
        expect(parseReadingPositions('[]')).toEqual({})
        expect(parseReadingPositions('"text"')).toEqual({})
    })

    it('keeps valid entries and floors their page', () => {
        const parsed = parseReadingPositions(
            JSON.stringify({
                'book-1': { page: 11.9, pageCount: 200, updatedAt: 1000 },
            })
        )

        expect(parsed).toEqual({
            'book-1': { page: 11, pageCount: 200, updatedAt: 1000 },
        })
    })

    it('drops entries without a usable page but keeps their siblings', () => {
        const parsed = parseReadingPositions(
            JSON.stringify({
                bad: { page: 'nope', updatedAt: 1 },
                negative: { page: -4, updatedAt: 2 },
                good: { page: 3, updatedAt: 3 },
            })
        )

        expect(parsed).toEqual({
            negative: { page: 0, updatedAt: 2 },
            good: { page: 3, updatedAt: 3 },
        })
    })

    it('omits an invalid or zero page count', () => {
        const parsed = parseReadingPositions(
            JSON.stringify({
                a: { page: 2, pageCount: 0, updatedAt: 1 },
                b: { page: 2, pageCount: 'x', updatedAt: 1 },
            })
        )

        expect(parsed.a.pageCount).toBeUndefined()
        expect(parsed.b.pageCount).toBeUndefined()
    })
})

describe('clampPage', () => {
    it('never returns a negative or fractional page', () => {
        expect(clampPage(-3, 10)).toBe(0)
        expect(clampPage(4.8, 10)).toBe(4)
        expect(clampPage(Number.NaN, 10)).toBe(0)
    })

    it('clamps to the last page when the count is known', () => {
        expect(clampPage(99, 10)).toBe(9)
        expect(clampPage(9, 10)).toBe(9)
    })

    it('leaves the page alone when the count is unknown', () => {
        expect(clampPage(12, null)).toBe(12)
        expect(clampPage(12, 0)).toBe(12)
        expect(clampPage(12, Number.NaN)).toBe(12)
    })
})

describe('setReadingPosition', () => {
    const base: ReadingPositionMap = {
        a: { page: 1, updatedAt: 5 },
        b: { page: 2, updatedAt: 10 },
    }

    it('adds a new book without mutating the input', () => {
        const next = setReadingPosition(base, 'c', {
            page: 7,
            updatedAt: 20,
        })

        expect(next.c).toEqual({ page: 7, updatedAt: 20 })
        expect(base.c).toBeUndefined()
    })

    it('replaces an existing entry', () => {
        const next = setReadingPosition(base, 'a', {
            page: 8,
            pageCount: 100,
            updatedAt: 30,
        })

        expect(next.a).toEqual({ page: 8, pageCount: 100, updatedAt: 30 })
    })

    it('keeps only the most recent entries when over the limit', () => {
        const crowded: ReadingPositionMap = {}
        for (let index = 0; index < 5; index += 1) {
            crowded[`book-${index}`] = { page: index, updatedAt: index }
        }

        const next = setReadingPosition(
            crowded,
            'newest',
            { page: 1, updatedAt: 999 },
            3
        )

        expect(Object.keys(next).sort()).toEqual([
            'book-3',
            'book-4',
            'newest',
        ])
        expect(Object.keys(next)).toHaveLength(3)
    })

    it('uses the default limit', () => {
        const crowded: ReadingPositionMap = {}
        for (let index = 0; index < MAX_READING_POSITIONS; index += 1) {
            crowded[`book-${index}`] = { page: 0, updatedAt: index }
        }

        const next = setReadingPosition(
            crowded,
            'newest',
            { page: 0, updatedAt: MAX_READING_POSITIONS }
        )

        expect(Object.keys(next)).toHaveLength(MAX_READING_POSITIONS)
        expect(next.newest).toBeDefined()
        expect(next['book-0']).toBeUndefined()
    })
})

describe('clearReadingPosition', () => {
    it('removes only the requested book', () => {
        const map: ReadingPositionMap = {
            a: { page: 1, updatedAt: 1 },
            b: { page: 2, updatedAt: 2 },
        }

        expect(clearReadingPosition(map, 'a')).toEqual({
            b: { page: 2, updatedAt: 2 },
        })
    })

    it('returns the same map when the book is absent', () => {
        const map: ReadingPositionMap = { a: { page: 1, updatedAt: 1 } }
        expect(clearReadingPosition(map, 'missing')).toBe(map)
    })
})
