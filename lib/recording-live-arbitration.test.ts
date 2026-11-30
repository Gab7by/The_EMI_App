import {
    isLiveAudioActive,
    isLivePodcastRoute,
    shouldBlockResume,
    shouldHandOffAudioToLive,
} from './recording-live-arbitration'

describe('isLivePodcastRoute', () => {
    it('matches the member and host live screens', () => {
        expect(isLivePodcastRoute('/live-podcast-member')).toBe(true)
        expect(isLivePodcastRoute('/live-podcast-admin')).toBe(true)
    })

    it('matches group-prefixed and trailing-slash forms', () => {
        expect(isLivePodcastRoute('/(podcast)/live-podcast-member')).toBe(true)
        expect(isLivePodcastRoute('/live-podcast-admin/')).toBe(true)
        expect(isLivePodcastRoute('/live-podcast-member/?id=1')).toBe(true)
    })

    it('matches nested paths under a live screen', () => {
        expect(isLivePodcastRoute('/live-podcast-member/extra')).toBe(true)
    })

    it('does not match the podcast list or lookalike routes', () => {
        expect(isLivePodcastRoute('/podcast')).toBe(false)
        expect(isLivePodcastRoute('/live-podcast')).toBe(false)
        expect(isLivePodcastRoute('/live-podcast-membership')).toBe(false)
        expect(isLivePodcastRoute('/library')).toBe(false)
    })

    it('handles missing pathnames', () => {
        expect(isLivePodcastRoute(null)).toBe(false)
        expect(isLivePodcastRoute(undefined)).toBe(false)
        expect(isLivePodcastRoute('')).toBe(false)
    })
})

describe('isLiveAudioActive', () => {
    it('is true when either signal is true', () => {
        expect(isLiveAudioActive({ liveRoute: true, liveRoomActive: false })).toBe(true)
        expect(isLiveAudioActive({ liveRoute: false, liveRoomActive: true })).toBe(true)
        expect(isLiveAudioActive({ liveRoute: true, liveRoomActive: true })).toBe(true)
    })

    it('is false when neither signal is true', () => {
        expect(isLiveAudioActive({ liveRoute: false, liveRoomActive: false })).toBe(false)
    })
})

describe('live priority policy', () => {
    it('hands off and blocks resume in exactly the same states', () => {
        const states = [
            { liveRoute: true, liveRoomActive: false },
            { liveRoute: false, liveRoomActive: true },
            { liveRoute: true, liveRoomActive: true },
            { liveRoute: false, liveRoomActive: false },
        ]

        for (const state of states) {
            expect(shouldHandOffAudioToLive(state)).toBe(isLiveAudioActive(state))
            expect(shouldBlockResume(state)).toBe(isLiveAudioActive(state))
        }
    })
})
