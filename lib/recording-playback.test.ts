import {
    clampScrubSeekTarget,
    clampSeekTarget,
    formatPlaybackDuration,
    isAppleNativeAudioPath,
    isUsableDuration,
    playbackProgress,
    resolveTrustedDuration,
    SCRUB_END_GUARD_SECONDS,
    seekTargetFromRatio,
    UNKNOWN_DURATION_LABEL,
} from './recording-playback'

const recording = (
    overrides: Partial<{ file_path: string; duration_seconds: number | null }> = {}
) => ({
    file_path: 'podcast/1794511810282.ogg',
    duration_seconds: null as number | null,
    ...overrides,
})

describe('isAppleNativeAudioPath', () => {
    it('accepts formats AVFoundation times correctly', () => {
        expect(isAppleNativeAudioPath('a.m4a')).toBe(true)
        expect(isAppleNativeAudioPath('a.mp3')).toBe(true)
        expect(isAppleNativeAudioPath('a.aac')).toBe(true)
        expect(isAppleNativeAudioPath('a.wav')).toBe(true)
        expect(isAppleNativeAudioPath('a.mp4')).toBe(true)
    })

    it('is case-insensitive and ignores signed-url queries/fragments', () => {
        expect(isAppleNativeAudioPath('podcast/123.M4A')).toBe(true)
        expect(isAppleNativeAudioPath('https://x/y.m4a?token=abc#t=1')).toBe(true)
    })

    it('rejects Ogg/Opus and paths without a known audio extension', () => {
        expect(isAppleNativeAudioPath('podcast/123.ogg')).toBe(false)
        expect(isAppleNativeAudioPath('podcast/123.opus')).toBe(false)
        expect(isAppleNativeAudioPath('podcast/no-extension')).toBe(false)
        expect(isAppleNativeAudioPath('')).toBe(false)
        expect(isAppleNativeAudioPath(null)).toBe(false)
        expect(isAppleNativeAudioPath(undefined)).toBe(false)
    })
})

describe('isUsableDuration', () => {
    it('accepts finite positive numbers', () => {
        expect(isUsableDuration(1)).toBe(true)
        expect(isUsableDuration(0.5)).toBe(true)
        expect(isUsableDuration(4594)).toBe(true)
    })

    it('rejects zero, negative, non-finite, and missing values', () => {
        expect(isUsableDuration(0)).toBe(false)
        expect(isUsableDuration(-1)).toBe(false)
        expect(isUsableDuration(NaN)).toBe(false)
        expect(isUsableDuration(Infinity)).toBe(false)
        expect(isUsableDuration(-Infinity)).toBe(false)
        expect(isUsableDuration(null)).toBe(false)
        expect(isUsableDuration(undefined)).toBe(false)
    })
})

describe('resolveTrustedDuration', () => {
    it('uses the database duration first on every platform', () => {
        expect(resolveTrustedDuration(recording({ duration_seconds: 4594 }), 97663, 'ios')).toBe(4594)
        expect(resolveTrustedDuration(recording({ duration_seconds: 4594 }), 97663, 'android')).toBe(4594)
        expect(resolveTrustedDuration(recording({ duration_seconds: 4594 }), null, 'android')).toBe(4594)
    })

    it('rejects the player duration for Ogg on iOS', () => {
        expect(resolveTrustedDuration(recording(), 97663.11, 'ios')).toBeNull()
        expect(resolveTrustedDuration(recording(), 26897, 'ios')).toBeNull()
    })

    it('accepts the player duration for Ogg on Android, where ExoPlayer parses it correctly', () => {
        expect(resolveTrustedDuration(recording(), 4594, 'android')).toBe(4594)
        expect(resolveTrustedDuration(recording(), 300.5, 'android')).toBe(300.5)
    })

    it('falls back to the player duration for Apple-native files on iOS', () => {
        expect(resolveTrustedDuration(recording({ file_path: 'a.m4a' }), 4594, 'ios')).toBe(4594)
        expect(resolveTrustedDuration(recording({ file_path: 'a.mp3' }), 300.5, 'ios')).toBe(300.5)
    })

    it('treats unknown platforms conservatively (like iOS)', () => {
        expect(resolveTrustedDuration(recording(), 4594, 'web')).toBeNull()
        expect(resolveTrustedDuration(recording(), 4594)).toBeNull()
        expect(resolveTrustedDuration(recording({ file_path: 'a.m4a' }), 4594, 'web')).toBe(4594)
    })

    it('ignores unusable player values on every platform', () => {
        expect(resolveTrustedDuration(recording({ file_path: 'a.m4a' }), 0, 'ios')).toBeNull()
        expect(resolveTrustedDuration(recording({ file_path: 'a.m4a' }), NaN, 'ios')).toBeNull()
        expect(resolveTrustedDuration(recording({ file_path: 'a.m4a' }), Infinity, 'ios')).toBeNull()
        expect(resolveTrustedDuration(recording({ file_path: 'a.m4a' }), null, 'ios')).toBeNull()
        expect(resolveTrustedDuration(recording(), 0, 'android')).toBeNull()
        expect(resolveTrustedDuration(recording(), NaN, 'android')).toBeNull()
    })

    it('treats a zero/NaN database value as missing', () => {
        expect(resolveTrustedDuration(recording({ file_path: 'a.m4a', duration_seconds: 0 }), 120, 'ios')).toBe(120)
        expect(resolveTrustedDuration(recording({ file_path: 'a.m4a', duration_seconds: NaN }), 120, 'ios')).toBe(120)
        expect(resolveTrustedDuration(recording({ duration_seconds: 0 }), 120, 'android')).toBe(120)
    })

    it('returns null without a recording', () => {
        expect(resolveTrustedDuration(null, 4594, 'android')).toBeNull()
        expect(resolveTrustedDuration(undefined, 4594, 'ios')).toBeNull()
    })
})

describe('clampSeekTarget', () => {
    it('leaves an in-range target unchanged', () => {
        expect(clampSeekTarget(120, 4594)).toBe(120)
        expect(clampSeekTarget(0, 4594)).toBe(0)
        expect(clampSeekTarget(4594, 4594)).toBe(4594)
    })

    it('clamps below zero and above the trusted duration', () => {
        expect(clampSeekTarget(-30, 4594)).toBe(0)
        expect(clampSeekTarget(999999, 4594)).toBe(4594)
    })

    it('refuses to seek without a trusted duration', () => {
        expect(clampSeekTarget(120, null)).toBeNull()
        expect(clampSeekTarget(120, 0)).toBeNull()
        expect(clampSeekTarget(120, NaN)).toBeNull()
    })

    it('refuses non-finite or missing targets', () => {
        expect(clampSeekTarget(NaN, 4594)).toBeNull()
        expect(clampSeekTarget(Infinity, 4594)).toBeNull()
        expect(clampSeekTarget(-Infinity, 4594)).toBeNull()
        expect(clampSeekTarget(null, 4594)).toBeNull()
        expect(clampSeekTarget(undefined, 4594)).toBeNull()
    })
})

describe('playbackProgress', () => {
    it('returns the fraction played', () => {
        expect(playbackProgress(0, 100)).toBe(0)
        expect(playbackProgress(25, 100)).toBe(0.25)
        expect(playbackProgress(50, 100)).toBe(0.5)
    })

    it('clamps out-of-range values into 0..1', () => {
        expect(playbackProgress(150, 100)).toBe(1)
        expect(playbackProgress(-10, 100)).toBe(0)
    })

    it('returns 0 when the duration or time is not usable', () => {
        expect(playbackProgress(50, null)).toBe(0)
        expect(playbackProgress(50, 0)).toBe(0)
        expect(playbackProgress(50, NaN)).toBe(0)
        expect(playbackProgress(NaN, 100)).toBe(0)
        expect(playbackProgress(null, 100)).toBe(0)
        expect(playbackProgress(undefined, 100)).toBe(0)
    })
})

describe('seekTargetFromRatio', () => {
    it('maps a ratio to a position inside the recording', () => {
        expect(seekTargetFromRatio(0, 100)).toBe(0)
        expect(seekTargetFromRatio(0.25, 100)).toBe(25)
        expect(seekTargetFromRatio(0.5, 100)).toBe(50)
        expect(seekTargetFromRatio(1, 100)).toBe(100)
    })

    it('clamps ratios outside 0..1', () => {
        expect(seekTargetFromRatio(-0.5, 100)).toBe(0)
        expect(seekTargetFromRatio(2, 100)).toBe(100)
    })

    it('returns null without a trusted duration or a finite ratio', () => {
        expect(seekTargetFromRatio(0.5, null)).toBeNull()
        expect(seekTargetFromRatio(0.5, 0)).toBeNull()
        expect(seekTargetFromRatio(NaN, 100)).toBeNull()
        expect(seekTargetFromRatio(null, 100)).toBeNull()
        expect(seekTargetFromRatio(undefined, 100)).toBeNull()
    })
})

describe('clampScrubSeekTarget', () => {
    it('leaves ordinary positions untouched', () => {
        expect(clampScrubSeekTarget(0, 100)).toBe(0)
        expect(clampScrubSeekTarget(42.5, 100)).toBe(42.5)
        expect(clampScrubSeekTarget(100 - SCRUB_END_GUARD_SECONDS, 100)).toBe(99.75)
    })

    it('stops a released drag short of the duration', () => {
        // A release on the last pixel used to seek to exactly 100, which iOS
        // reports as didJustFinish and the player turned into auto-advance.
        expect(clampScrubSeekTarget(100, 100)).toBe(99.75)
        expect(clampScrubSeekTarget(150, 100)).toBe(99.75)
    })

    it('does not apply the guard to recordings shorter than the guard', () => {
        expect(clampScrubSeekTarget(0.2, 0.2)).toBe(0.2)
    })

    it('returns null without a trusted duration or a finite position', () => {
        expect(clampScrubSeekTarget(10, null)).toBeNull()
        expect(clampScrubSeekTarget(10, 0)).toBeNull()
        expect(clampScrubSeekTarget(NaN, 100)).toBeNull()
        expect(clampScrubSeekTarget(null, 100)).toBeNull()
    })

    it('clamps negative positions to the start', () => {
        expect(clampScrubSeekTarget(-15, 100)).toBe(0)
    })
})

describe('formatPlaybackDuration', () => {
    it('formats a trusted duration as minutes:seconds', () => {
        expect(formatPlaybackDuration(4594)).toBe('76:34')
        expect(formatPlaybackDuration(65)).toBe('1:05')
    })

    it('shows the unknown label instead of a fabricated total', () => {
        expect(formatPlaybackDuration(0)).toBe(UNKNOWN_DURATION_LABEL)
        expect(formatPlaybackDuration(-1)).toBe(UNKNOWN_DURATION_LABEL)
        expect(formatPlaybackDuration(NaN)).toBe(UNKNOWN_DURATION_LABEL)
        expect(formatPlaybackDuration(Infinity)).toBe(UNKNOWN_DURATION_LABEL)
        expect(formatPlaybackDuration(null)).toBe(UNKNOWN_DURATION_LABEL)
        expect(formatPlaybackDuration(undefined)).toBe(UNKNOWN_DURATION_LABEL)
    })
})
