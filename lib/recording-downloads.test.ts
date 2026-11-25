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

jest.mock('expo-media-library', () => ({
    requestPermissionsAsync: jest.fn(),
    saveToLibraryAsync: jest.fn(),
}))

jest.mock('./recording', () => ({
    getRecordingSignedUrl: jest.fn(),
}))

import { exportNameFor, isCompleteDownload, parseContentLength } from './recording-downloads'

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

describe('exportNameFor', () => {
    it('uses the sermon title with the recording extension', () => {
        expect(exportNameFor({ podcast_title: 'The Good Shepherd', file_path: 'abc/1.ogg' })).toBe(
            'The Good Shepherd.ogg'
        )
    })

    it('falls back to a neutral name when the title is missing or blank', () => {
        expect(exportNameFor({ podcast_title: undefined, file_path: 'abc/1.ogg' })).toBe('sermon-recording.ogg')
        expect(exportNameFor({ podcast_title: '', file_path: 'abc/1.ogg' })).toBe('sermon-recording.ogg')
        expect(exportNameFor({ podcast_title: '   ', file_path: 'abc/1.ogg' })).toBe('sermon-recording.ogg')
    })

    it('strips characters a file name cannot safely carry', () => {
        expect(exportNameFor({ podcast_title: 'Faith/ Hope: Part 2?', file_path: 'abc/1.ogg' })).toBe(
            'Faith Hope Part 2.ogg'
        )
        expect(exportNameFor({ podcast_title: 'Grace\u2014and Truth', file_path: 'abc/1.ogg' })).toBe(
            'Graceand Truth.ogg'
        )
    })

    it('caps the name length so long titles stay usable', () => {
        const name = exportNameFor({ podcast_title: 'a'.repeat(200), file_path: 'abc/1.ogg' })

        expect(name).toBe(`${'a'.repeat(80)}.ogg`)
        expect(name.length).toBeLessThanOrEqual(84)
    })

    it('keeps the extension for formats other than ogg', () => {
        expect(exportNameFor({ podcast_title: 'Welcome', file_path: 'abc/1.m4a' })).toBe('Welcome.m4a')
        expect(exportNameFor({ podcast_title: 'Welcome', file_path: 'abc/1.mp3' })).toBe('Welcome.mp3')
    })

    it('defaults to .m4a when the path has no extension', () => {
        expect(exportNameFor({ podcast_title: 'Welcome', file_path: 'abc/1' })).toBe('Welcome.m4a')
    })

    it('preserves dots inside a title', () => {
        expect(exportNameFor({ podcast_title: 'Part 1. The Beginning', file_path: 'abc/1.ogg' })).toBe(
            'Part 1. The Beginning.ogg'
        )
    })
})
