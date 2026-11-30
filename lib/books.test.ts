const mockCreateSignedUrl = jest.fn()

jest.mock('@/lib/supabase', () => ({
    supabase: {
        storage: {
            from: () => ({ createSignedUrl: mockCreateSignedUrl }),
        },
        from: jest.fn(),
    },
}))

import { getBookSignedUrl, invalidateBookSignedUrl } from './books'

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
