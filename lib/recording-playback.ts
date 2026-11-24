// The single source of truth for "how long is this recording?" and "where is
// it safe to seek?".
//
// iOS plays recordings through AVPlayer, and AVFoundation mis-computes the
// duration/timeline of Ogg/Opus (Apple WebKit bug 293310 - it estimates from
// byte size/bitrate and ignores granule positions). Android's Media3/ExoPlayer
// parses the same files correctly. The rule below therefore never trusts the
// native player's duration for Ogg: the database value wins, the player value
// is only considered for formats AVFoundation times correctly, and otherwise
// the duration is explicitly unknown.
//
// Keeping these decisions here (instead of inline in the player screen) means
// the UI cannot accidentally mix the two sources - which is what produced two
// different totals on the same iOS screen - and the rules are unit-tested.

import { formatDuration } from './formatters'

export const UNKNOWN_DURATION_LABEL = '—:—'

// Formats AVFoundation (and therefore expo-audio on iOS) reports reliably.
// Ogg/Opus is deliberately absent: it is the one format we cannot trust.
const APPLE_NATIVE_AUDIO_EXTENSIONS = new Set([
    '.m4a',
    '.mp3',
    '.aac',
    '.wav',
    '.mp4',
])

export type PlaybackDurationSource = {
    file_path: string
    duration_seconds: number | null
}

export const isUsableDuration = (
    value: number | null | undefined
): value is number =>
    typeof value === 'number' && Number.isFinite(value) && value > 0

/**
 * True when the path points at a container/codec pair iOS times correctly.
 * Queries/fragments (signed URLs) are ignored so `.../x.m4a?token=...` works.
 */
export const isAppleNativeAudioPath = (
    filePath: string | null | undefined
): boolean => {
    if (!filePath) return false

    const pathOnly = filePath.split('?')[0].split('#')[0]
    const match = pathOnly.match(/\.([a-zA-Z0-9]+)$/)
    if (!match) return false

    return APPLE_NATIVE_AUDIO_EXTENSIONS.has(`.${match[1].toLowerCase()}`)
}

/**
 * The only duration the UI may display or seek against.
 *
 * 1. The database value is authoritative on both platforms.
 * 2. Otherwise the native player value is accepted only for Apple-native
 *    formats. For Ogg it is rejected outright, so the UI shows "unknown"
 *    instead of a garbage total.
 * 3. No usable value means `null` - callers must render `—:—` and disable
 *    scrubbing.
 */
export const resolveTrustedDuration = (
    recording: PlaybackDurationSource | null | undefined,
    playerDuration: number | null | undefined
): number | null => {
    if (!recording) return null

    if (isUsableDuration(recording.duration_seconds)) {
        return recording.duration_seconds
    }

    if (
        isAppleNativeAudioPath(recording.file_path) &&
        isUsableDuration(playerDuration)
    ) {
        return playerDuration
    }

    return null
}

/**
 * Keeps a seek inside the recording. Returns `null` when there is no trusted
 * duration (unknown length) or the request is not a finite number - callers
 * must not seek in that case.
 */
export const clampSeekTarget = (
    seconds: number | null | undefined,
    duration: number | null | undefined
): number | null => {
    if (!isUsableDuration(duration)) return null
    if (seconds == null || !Number.isFinite(seconds)) return null

    return Math.min(Math.max(0, seconds), duration)
}

/** 0..1 progress, or 0 when the duration is not trusted. */
export const playbackProgress = (
    currentTime: number | null | undefined,
    duration: number | null | undefined
): number => {
    if (!isUsableDuration(duration)) return 0
    if (currentTime == null || !Number.isFinite(currentTime)) return 0

    return clamp01(currentTime / duration)
}

/**
 * Converts a 0..1 position on the scrubber (tap or drag) into a seek target.
 * Returns `null` when the duration is not trusted.
 */
export const seekTargetFromRatio = (
    ratio: number | null | undefined,
    duration: number | null | undefined
): number | null => {
    if (!isUsableDuration(duration)) return null
    if (ratio == null || !Number.isFinite(ratio)) return null

    return clamp01(ratio) * duration
}

/** `mm:ss` for a trusted duration, `—:—` when it is unknown. */
export const formatPlaybackDuration = (
    seconds: number | null | undefined
): string => {
    if (!isUsableDuration(seconds)) return UNKNOWN_DURATION_LABEL
    return formatDuration(seconds)
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
