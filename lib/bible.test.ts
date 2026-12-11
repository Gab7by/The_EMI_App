import { clampBibleFontSize, formatBibleError, BIBLE_FONT_SIZE_MAX, BIBLE_FONT_SIZE_MIN } from './bible'

describe('formatBibleError', () => {
    it('explains an unconfigured proxy', () => {
        expect(formatBibleError(new Error('Bible API key not configured'))).toMatch(/temporarily unavailable/i)
    })

    it('explains rate limiting', () => {
        expect(formatBibleError(new Error('Too many requests'))).toMatch(/try again in a moment/i)
    })

    it('explains a translation that is not on the plan', () => {
        expect(formatBibleError(new Error('This Bible is not available on this plan'))).toMatch(
            /not available/i
        )
    })

    it('explains a service outage', () => {
        expect(formatBibleError(new Error('service unavailable'))).toMatch(/unavailable right now/i)
    })

    it('explains a missing chapter', () => {
        expect(formatBibleError(new Error('Chapter not found'))).toMatch(/not available in this translation/i)
    })

    it('falls back to the raw message, then a generic one', () => {
        expect(formatBibleError(new Error('Custom failure'))).toBe('Custom failure')
        expect(formatBibleError(null)).toBe('This chapter could not be loaded.')
    })
})

describe('clampBibleFontSize', () => {
    it('keeps sizes inside the reader bounds', () => {
        expect(clampBibleFontSize(BIBLE_FONT_SIZE_MIN - 10)).toBe(BIBLE_FONT_SIZE_MIN)
        expect(clampBibleFontSize(BIBLE_FONT_SIZE_MAX + 10)).toBe(BIBLE_FONT_SIZE_MAX)
        expect(clampBibleFontSize(17)).toBe(17)
    })
})
