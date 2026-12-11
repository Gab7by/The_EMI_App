import {
    bookNameFromFile,
    mapBookUploadError,
    MAX_BOOK_BYTES,
    validateBookFile,
} from './book-upload'

describe('validateBookFile', () => {
    it('accepts a PDF identified by mime type', () => {
        expect(validateBookFile({ name: 'book', size: 1024, mimeType: 'application/pdf' })).toEqual({
            ok: true,
        })
    })

    it('accepts a PDF identified by extension when the mime type is missing', () => {
        expect(validateBookFile({ name: 'Grace.PDF', size: 1024, mimeType: null })).toEqual({
            ok: true,
        })
    })

    it('rejects a non-PDF', () => {
        const result = validateBookFile({ name: 'notes.txt', size: 1024, mimeType: 'text/plain' })
        expect(result).toMatchObject({ ok: false, code: 'wrong_type' })
    })

    it('rejects an empty or unreadable size', () => {
        expect(validateBookFile({ name: 'book.pdf', size: 0, mimeType: 'application/pdf' })).toMatchObject({
            ok: false,
            code: 'empty',
        })
        expect(
            validateBookFile({ name: 'book.pdf', size: Number.NaN, mimeType: 'application/pdf' })
        ).toMatchObject({ ok: false, code: 'empty' })
    })

    it('accepts exactly the 50 MB limit and rejects one byte more', () => {
        expect(
            validateBookFile({ name: 'book.pdf', size: MAX_BOOK_BYTES, mimeType: 'application/pdf' })
        ).toEqual({ ok: true })
        expect(
            validateBookFile({ name: 'book.pdf', size: MAX_BOOK_BYTES + 1, mimeType: 'application/pdf' })
        ).toMatchObject({ ok: false, code: 'too_large' })
    })
})

describe('mapBookUploadError', () => {
    it('maps a missing bucket', () => {
        expect(mapBookUploadError('Bucket not found')).toMatchObject({ code: 'missing_bucket' })
    })

    it('maps an RLS/permission failure', () => {
        expect(mapBookUploadError('new row violates row-level security policy')).toMatchObject({
            code: 'not_admin',
        })
        expect(mapBookUploadError('permission denied for table books')).toMatchObject({
            code: 'not_admin',
        })
    })

    it('maps an oversized payload', () => {
        expect(mapBookUploadError('The object exceeded the maximum allowed size')).toMatchObject({
            code: 'too_large',
        })
    })

    it('maps a rejected content type', () => {
        expect(mapBookUploadError('invalid mime type')).toMatchObject({ code: 'wrong_type' })
    })

    it('maps a network failure', () => {
        expect(mapBookUploadError('TypeError: Failed to fetch')).toMatchObject({ code: 'network' })
    })

    it('falls back to a readable generic message and never leaks the raw string', () => {
        const result = mapBookUploadError('some internal postgres detail')
        expect(result.code).toBe('unknown')
        expect(result.message).not.toContain('postgres')
    })
})

describe('bookNameFromFile', () => {
    it('drops the extension and tidies separators', () => {
        expect(bookNameFromFile('Growing_in-Grace.PDF')).toBe('Growing in Grace')
    })

    it('trims surrounding whitespace', () => {
        expect(bookNameFromFile('  Faith  .pdf')).toBe('Faith')
    })
})
