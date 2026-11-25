// The download-integrity rules are the only part of recording-downloads.ts
// that can be tested without a device: they decide whether a file that
// finished downloading is allowed to replace the real one. Everything else
// in that module touches the native file system, so those modules are
// stubbed here.
jest.mock('expo-file-system/legacy', () => ({
    cacheDirectory: 'file:///cache/',
    documentDirectory: 'file:///documents/',
}))

jest.mock('expo-sharing', () => ({}))

jest.mock('./recording', () => ({
    getRecordingSignedUrl: jest.fn(),
}))

import { isCompleteDownload, parseContentLength } from './recording-downloads'

describe('parseContentLength', () => {
    it('reads the header regardless of casing', () => {
        expect(parseContentLength({ 'content-length': '1024' })).toBe(1024)
        expect(parseContentLength({ 'Content-Length': '1024' })).toBe(1024)
        expect(parseContentLength({ 'CONTENT-LENGTH': '1024' })).toBe(1024)
    })

    it('treats a missing or empty header as unknown', () => {
        expect(parseContentLength(undefined)).toBeNull()
        expect(parseContentLength(null)).toBeNull()
        expect(parseContentLength({})).toBeNull()
        expect(parseContentLength({ 'transfer-encoding': 'chunked' })).toBeNull()
    })

    it('treats unusable values as unknown', () => {
        expect(parseContentLength({ 'content-length': '' })).toBeNull()
        expect(parseContentLength({ 'content-length': 'abc' })).toBeNull()
        expect(parseContentLength({ 'content-length': '0' })).toBeNull()
        expect(parseContentLength({ 'content-length': '-5' })).toBeNull()
    })
})

describe('isCompleteDownload', () => {
    it('accepts a file that reached the announced size', () => {
        expect(isCompleteDownload(1024, 1024)).toBe(true)
    })

    it('rejects a truncated file', () => {
        expect(isCompleteDownload(1023, 1024)).toBe(false)
        expect(isCompleteDownload(1, 50 * 1024 * 1024)).toBe(false)
    })

    it('accepts an empty-file-free download when the size is unknown', () => {
        expect(isCompleteDownload(4096, null)).toBe(true)
        expect(isCompleteDownload(4096, undefined)).toBe(true)
        expect(isCompleteDownload(4096, 0)).toBe(true)
        expect(isCompleteDownload(4096, Number.NaN)).toBe(true)
    })

    it('rejects nothing on disk', () => {
        expect(isCompleteDownload(0, 1024)).toBe(false)
        expect(isCompleteDownload(0, null)).toBe(false)
        expect(isCompleteDownload(null, 1024)).toBe(false)
        expect(isCompleteDownload(undefined, null)).toBe(false)
        expect(isCompleteDownload(Number.NaN, 1024)).toBe(false)
    })

    it('tolerates a file larger than announced rather than failing it', () => {
        expect(isCompleteDownload(2048, 1024)).toBe(true)
    })
})
