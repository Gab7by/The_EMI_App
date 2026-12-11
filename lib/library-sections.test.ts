import {
    DEFAULT_LIBRARY_SECTION,
    getLibrarySection,
    LIBRARY_SECTIONS,
    sectionToRestoreAfterBibleClose,
    type LibrarySection,
} from './library-sections'

describe('LIBRARY_SECTIONS', () => {
    it('is ordered Sermons → Books → Bible', () => {
        expect(LIBRARY_SECTIONS.map((section) => section.id)).toEqual([
            'sermons',
            'books',
            'bible',
        ])
    })

    it('has a distinct label and subtitle for every section', () => {
        expect(new Set(LIBRARY_SECTIONS.map((section) => section.label)).size).toBe(3)
        expect(new Set(LIBRARY_SECTIONS.map((section) => section.subtitle)).size).toBe(3)
    })

    it('defaults to Sermons', () => {
        expect(DEFAULT_LIBRARY_SECTION).toBe('sermons')
    })
})

describe('getLibrarySection', () => {
    it('returns the matching metadata', () => {
        expect(getLibrarySection('books')).toMatchObject({ id: 'books', label: 'Books' })
    })

    it('falls back to the first section for an unknown id', () => {
        expect(getLibrarySection('nope' as LibrarySection).id).toBe('sermons')
    })
})

describe('sectionToRestoreAfterBibleClose', () => {
    it('returns the section the user came from', () => {
        expect(sectionToRestoreAfterBibleClose('sermons')).toBe('sermons')
        expect(sectionToRestoreAfterBibleClose('books')).toBe('books')
    })

    it('never returns Bible itself', () => {
        expect(sectionToRestoreAfterBibleClose('bible')).toBe('sermons')
    })
})
