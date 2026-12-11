const mockCreateSignedUrl = jest.fn()
const mockRemove = jest.fn()
const mockDeleteEq = jest.fn()
const mockDelete = jest.fn(() => ({ eq: mockDeleteEq }))

jest.mock('@/lib/supabase', () => ({
    supabase: {
        storage: {
            from: () => ({
                createSignedUrl: mockCreateSignedUrl,
                remove: mockRemove,
            }),
        },
        from: () => ({ delete: mockDelete }),
    },
}))

import { deleteBook, getBookSignedUrl, invalidateBookSignedUrl } from './books'
import type { Book } from '@/types/book-types'

const signedUrlResult = (url: string) => ({
    data: { signedUrl: url },
    error: null,
})

describe('getBookSignedUrl', () => {
    beforeEach(() => {
        mockCreateSignedUrl.mockReset()
        invalidateBookSignedUrl('books/one.pdf')
        invalidateBookSignedUrl('books/two.pdf')
    })

    it('reuses a signed URL instead of asking the server on every open', async () => {
        mockCreateSignedUrl.mockResolvedValue(signedUrlResult('https://signed/one'))

        await expect(getBookSignedUrl('books/one.pdf')).resolves.toBe('https://signed/one')
        await expect(getBookSignedUrl('books/one.pdf')).resolves.toBe('https://signed/one')

        expect(mockCreateSignedUrl).toHaveBeenCalledTimes(1)
    })

    it('caches each book separately', async () => {
        mockCreateSignedUrl
            .mockResolvedValueOnce(signedUrlResult('https://signed/one'))
            .mockResolvedValueOnce(signedUrlResult('https://signed/two'))

        await getBookSignedUrl('books/one.pdf')
        await getBookSignedUrl('books/two.pdf')
        await getBookSignedUrl('books/one.pdf')

        expect(mockCreateSignedUrl).toHaveBeenCalledTimes(2)
    })

    it('creates a fresh URL once the cached one has expired', async () => {
        const now = jest.spyOn(Date, 'now')
        now.mockReturnValue(1_000)

        mockCreateSignedUrl
            .mockResolvedValueOnce(signedUrlResult('https://signed/one'))
            .mockResolvedValueOnce(signedUrlResult('https://signed/one-refreshed'))

        await getBookSignedUrl('books/one.pdf')

        // Still inside the 9-minute reuse window.
        now.mockReturnValue(1_000 + 8 * 60 * 1000)
        await expect(getBookSignedUrl('books/one.pdf')).resolves.toBe('https://signed/one')
        expect(mockCreateSignedUrl).toHaveBeenCalledTimes(1)

        // Past it, so the link is renewed.
        now.mockReturnValue(1_000 + 9 * 60 * 1000)
        await expect(getBookSignedUrl('books/one.pdf')).resolves.toBe('https://signed/one-refreshed')
        expect(mockCreateSignedUrl).toHaveBeenCalledTimes(2)

        now.mockRestore()
    })

    it('drops the cached URL when invalidated', async () => {
        mockCreateSignedUrl
            .mockResolvedValueOnce(signedUrlResult('https://signed/one'))
            .mockResolvedValueOnce(signedUrlResult('https://signed/one-refreshed'))

        await getBookSignedUrl('books/one.pdf')
        invalidateBookSignedUrl('books/one.pdf')
        await expect(getBookSignedUrl('books/one.pdf')).resolves.toBe('https://signed/one-refreshed')

        expect(mockCreateSignedUrl).toHaveBeenCalledTimes(2)
    })

    it('throws on failure and does not cache the failure', async () => {
        mockCreateSignedUrl
            .mockResolvedValueOnce({ data: null, error: { message: 'network down' } })
            .mockResolvedValueOnce(signedUrlResult('https://signed/one'))

        await expect(getBookSignedUrl('books/one.pdf')).rejects.toThrow('network down')
        await expect(getBookSignedUrl('books/one.pdf')).resolves.toBe('https://signed/one')
    })
})

describe('deleteBook', () => {
    const book: Book = {
        id: 'book-1',
        name: 'The Book',
        category: null,
        storage_path: '1700000000000_the-book.pdf',
        size_bytes: 1024,
        created_at: '2026-11-30T00:00:00Z',
    }

    beforeEach(() => {
        mockDelete.mockClear()
        mockDeleteEq.mockReset()
        mockRemove.mockReset()
    })

    it('deletes the row, then the stored PDF', async () => {
        mockDeleteEq.mockResolvedValue({ error: null })
        mockRemove.mockResolvedValue({ error: null })

        await expect(deleteBook(book)).resolves.toBe(true)

        expect(mockDelete).toHaveBeenCalled()
        expect(mockDeleteEq).toHaveBeenCalledWith('id', book.id)
        expect(mockRemove).toHaveBeenCalledWith([book.storage_path])
    })

    it('keeps the file when the row delete fails', async () => {
        mockDeleteEq.mockResolvedValue({ error: { message: 'permission denied' } })

        await expect(deleteBook(book)).resolves.toBe(false)
        expect(mockRemove).not.toHaveBeenCalled()
    })

    it('still succeeds when only the storage cleanup fails', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
        mockDeleteEq.mockResolvedValue({ error: null })
        mockRemove.mockResolvedValue({ error: { message: 'no delete policy' } })

        await expect(deleteBook(book)).resolves.toBe(true)
        expect(warn).toHaveBeenCalled()

        warn.mockRestore()
    })
})
