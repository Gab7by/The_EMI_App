import {
    RecordingPlayerContext,
    type RecordingPlayerContextValue,
} from '@/hooks/useRecordingPlayer'
import { getRecordingSignedUrl } from '@/lib/recording'
import { cacheRecordingInBackground, getLocalPlaybackUri } from '@/lib/recording-downloads'
import { canUseSermonPlayer, shouldTearDownSession } from '@/lib/recording-access'
import { recordingDisplayTitle } from '@/lib/recording-parts'
import {
    isLivePodcastRoute,
    shouldBlockResume,
    shouldHandOffAudioToLive,
    type LiveAudioState,
} from '@/lib/recording-live-arbitration'
import { useAuthStore } from '@/store/authStore'
import { useLiveKitStore } from '@/store/livekit-store'
import type { AuthStatus } from '@/types/auth-types'
import type { Recording } from '@/types/podcast-types'
import { usePathname } from 'expo-router'
import {
    setAudioModeAsync,
    setIsAudioActiveAsync,
    useAudioPlayer,
    useAudioPlayerStatus,
    type AudioMetadata,
} from 'expo-audio'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'

const LOCK_SCREEN_OPTIONS = {
    showSeekForward: true,
    showSeekBackward: true,
}

const toLockScreenMetadata = (recording: Recording): AudioMetadata => ({
    title: recordingDisplayTitle(
        recording.podcast_title || 'Sermon recording',
        recording.display_part,
        recording.part_count
    ),
    artist: 'The Menorah',
    albumTitle: recording.playlist ?? undefined,
    artworkUrl: recording.coverImageUrl ?? undefined,
})

/**
 * Owns the one sermon player for the whole app.
 *
 * It lives at the root so playback survives a Library tab change or remount,
 * and so it can hand audio over to a live podcast without the Library screen
 * having to be mounted. The live hand-off only *reads* live state; it never
 * changes LiveKit or live-podcast behavior.
 */
export function RecordingPlayerProvider({ children }: { children: ReactNode }) {
    const [currentUrl, setCurrentUrl] = useState<string | null>(null)
    const [loadingId, setLoadingId] = useState<string | null>(null)
    const [recordings, setRecordings] = useState<Recording[]>([])
    const [currentIndex, setCurrentIndex] = useState<number | null>(null)
    const [activeRecording, setActiveRecording] = useState<Recording | null>(null)

    // The source must stay referentially `null` for the lifetime of this
    // provider. Passing the current URL in would make useAudioPlayer rebuild
    // the native player on every track change, in addition to the explicit
    // replace() below - see the original hook for the full failure history.
    const player = useAudioPlayer(null)
    const status = useAudioPlayerStatus(player)

    const hasConfiguredAudioModeRef = useRef(false)
    const handedOffToLiveRef = useRef(false)
    const lockScreenActiveRef = useRef(false)
    const activeRecordingRef = useRef<Recording | null>(null)
    // Every load takes a token. A load whose token is no longer current has
    // been superseded by a newer selection or by Stop, so it must not touch the
    // player or the UI when it finally resolves.
    const loadTokenRef = useRef(0)

    const authStatus = useAuthStore((state) => state.authStatus)
    const previousAuthStatusRef = useRef<AuthStatus | null>(null)

    useEffect(() => {
        activeRecordingRef.current = activeRecording
    }, [activeRecording])

    const pathname = usePathname()
    const pathnameRef = useRef(pathname)

    useEffect(() => {
        pathnameRef.current = pathname
    }, [pathname])

    const liveRoomActive = useLiveKitStore(
        (state) => state.room !== null && state.connectionState !== 'disconnected'
    )
    const liveState = useMemo<LiveAudioState>(
        () => ({
            liveRoute: isLivePodcastRoute(pathname),
            liveRoomActive,
        }),
        [liveRoomActive, pathname]
    )
    const handOffToLive = shouldHandOffAudioToLive(liveState)

    /**
     * Synchronous live check for callbacks. The route ref and the store are
     * both current at the moment a row is tapped, unlike a value captured in a
     * previous render.
     */
    const getLiveStateNow = useCallback((): LiveAudioState => {
        const store = useLiveKitStore.getState()

        return {
            liveRoute: isLivePodcastRoute(pathnameRef.current),
            liveRoomActive: store.room !== null && store.connectionState !== 'disconnected',
        }
    }, [])

    const ensureAudioReadyForPlayback = useCallback(async (): Promise<boolean> => {
        if (shouldBlockResume(getLiveStateNow())) {
            return false
        }

        if (!hasConfiguredAudioModeRef.current || handedOffToLiveRef.current) {
            try {
                // Android releases audio focus when expo-audio is disabled, so
                // turning it back on is what lets a resumed sermon take focus
                // again. iOS must never be deactivated here: the native call
                // also deactivates the shared AVAudioSession that LiveKit uses.
                if (handedOffToLiveRef.current && Platform.OS === 'android') {
                    await setIsAudioActiveAsync(true)
                }

                await setAudioModeAsync({
                    playsInSilentMode: true,
                    shouldPlayInBackground: true,
                })
            } catch (error) {
                console.error('Failed to configure sermon audio playback:', error)
                return false
            }

            hasConfiguredAudioModeRef.current = true
            handedOffToLiveRef.current = false
        }

        return true
    }, [getLiveStateNow])

    const loadRecording = useCallback(async (recording: Recording, index: number) => {
        // Playback is a member action: a guest may browse the library, but a
        // device-global download must not become a guest playback path.
        if (!canUseSermonPlayer(useAuthStore.getState().authStatus)) {
            return false
        }

        if (!(await ensureAudioReadyForPlayback())) {
            return false
        }

        const loadToken = ++loadTokenRef.current
        const isStale = () => loadTokenRef.current !== loadToken

        const previousActiveRecording = activeRecordingRef.current

        // Switch the UI immediately, before the signed URL resolves, so the
        // tapped row is the one shown while it loads.
        setActiveRecording(recording)
        setLoadingId(recording.id)

        // A local copy (an explicit download, or a cache left over from a
        // previous play) skips the network entirely - no signed-url round
        // trip, no streaming buffer, works offline.
        const localUri = await getLocalPlaybackUri(recording)
        if (isStale()) return false

        let playbackUrl = localUri
        if (!playbackUrl) {
            const signedUrl = await getRecordingSignedUrl(recording.file_path)
            // Tapping another row, or Stop, while the URL is in flight makes
            // this result stale. Before this token existed, a slow response for
            // the previous recording replaced the audio the user had just
            // chosen (the seek bar then mixed one track's status with the
            // other's metadata).
            if (isStale()) return false

            if (!signedUrl) {
                setLoadingId(null)
                setActiveRecording(previousActiveRecording)
                return false
            }
            playbackUrl = signedUrl
            // Not blocking playback on this - silently warm the cache in the
            // background so the next play of this recording is local too.
            cacheRecordingInBackground(recording, signedUrl)
        }

        if (isStale()) return false

        setCurrentUrl(playbackUrl)
        setCurrentIndex(index)
        setLoadingId(null)

        player.replace({ uri: playbackUrl })
        player.play()
        // Next/Previous and auto-advance keep the same media session; only the
        // "now playing" metadata changes, so the notification does not flicker.
        if (lockScreenActiveRef.current) {
            player.updateLockScreenMetadata(toLockScreenMetadata(recording))
        } else {
            player.setActiveForLockScreen(
                true,
                toLockScreenMetadata(recording),
                LOCK_SCREEN_OPTIONS
            )
            lockScreenActiveRef.current = true
        }
        return true
    }, [ensureAudioReadyForPlayback, player])

    const resumePlayback = useCallback(async () => {
        // Belt and braces for a lock-screen/media-session action arriving after
        // sign-out; the teardown effect clears the controls, but nothing
        // user-scoped may start playing for a guest.
        if (!canUseSermonPlayer(useAuthStore.getState().authStatus)) {
            return
        }

        if (!(await ensureAudioReadyForPlayback())) {
            return
        }

        const recording = currentIndex !== null ? recordings[currentIndex] ?? null : null

        // Live clears the media session; an explicit resume re-registers it
        // before playback so the notification and lock screen come back.
        if (recording) {
            player.setActiveForLockScreen(
                true,
                toLockScreenMetadata(recording),
                LOCK_SCREEN_OPTIONS
            )
            lockScreenActiveRef.current = true
        }

        player.play()
    }, [currentIndex, ensureAudioReadyForPlayback, player, recordings])

    const togglePlayPause = useCallback(() => {
        if (status.playing) {
            player.pause()
            return
        }

        void resumePlayback()
    }, [player, resumePlayback, status.playing])

    const seekTo = useCallback((seconds: number) => {
        // Defence in depth: callers already clamp to the trusted duration, but
        // a non-finite or negative value must never reach the native player.
        // On iOS a huge target clamps to the end and fires didJustFinish, which
        // auto-advances; garbage must stop here regardless of the caller.
        if (!Number.isFinite(seconds) || seconds < 0) return

        // expo-audio's iOS backend defaults toleranceBefore/After to
        // CMTime.positiveInfinity when they're omitted, which tells AVPlayer
        // "snap to whatever sync sample is cheapest to reach" - on audio with
        // sparse sync points that can land many seconds away from the
        // requested time. A tight (but non-zero, for performance) tolerance
        // keeps the seek within ~100ms of the requested position.
        void player.seekTo(seconds, 100, 100).catch((error) => {
            // A seek that lands while replace() is still in flight rejects;
            // swallowing it here keeps that expected race out of the console
            // as an unhandled rejection.
            console.error('Failed to seek sermon playback:', error)
        })
    }, [player])

    const setPlaybackRate = useCallback((rate: number) => {
        player.setPlaybackRate(rate)
    }, [player])

    const stop = useCallback(() => {
        // Invalidate any load still resolving for the previous selection, then
        // drop the queue so Next/Previous cannot resume it after Stop.
        loadTokenRef.current += 1
        player.pause()
        void player.seekTo(0).catch(() => {
            // The source may already be cleared; a failed rewind is irrelevant.
        })
        player.clearLockScreenControls()
        lockScreenActiveRef.current = false
        setCurrentUrl(null)
        setCurrentIndex(null)
        setActiveRecording(null)
        setLoadingId(null)
        setRecordings([])
    }, [player])

    // Sign-out, expired session, forced clear, account deletion: the sermon
    // (and any in-flight load) belongs to the session that just ended, so the
    // next person on this device must not inherit it.
    useEffect(() => {
        const previous = previousAuthStatusRef.current
        previousAuthStatusRef.current = authStatus

        if (shouldTearDownSession(previous, authStatus)) stop()
    }, [authStatus, stop])

    const playNext = useCallback(async () => {
        if (currentIndex === null || recordings.length === 0) return

        const nextIndex = currentIndex + 1
        if (nextIndex >= recordings.length) return

        await loadRecording(recordings[nextIndex], nextIndex)
    }, [currentIndex, loadRecording, recordings])

    const playPrevious = useCallback(async () => {
        if (currentIndex === null || recordings.length === 0) return

        const prevIndex = currentIndex - 1
        if (prevIndex < 0) return

        await loadRecording(recordings[prevIndex], prevIndex)
    }, [currentIndex, loadRecording, recordings])

    // Auto-advance when the current recording finishes, matching a podcast
    // queue. `didJustFinish` stays true across several status ticks until the
    // next load resets it, so a ref guards against a single completion being
    // handled repeatedly.
    const hasHandledFinishRef = useRef(false)
    useEffect(() => {
        if (status.didJustFinish) {
            if (!hasHandledFinishRef.current) {
                hasHandledFinishRef.current = true
                playNext()
            }
        } else {
            hasHandledFinishRef.current = false
        }
    }, [status.didJustFinish, playNext])

    // Live priority: pause, clear the media session, and (Android only) release
    // expo-audio's audio focus before LiveKit connects. Never auto-resume - the
    // user resumes explicitly after leaving live.
    useEffect(() => {
        if (!handOffToLive) return

        player.pause()
        player.clearLockScreenControls()
        lockScreenActiveRef.current = false
        handedOffToLiveRef.current = true

        if (Platform.OS === 'android') {
            void setIsAudioActiveAsync(false).catch((error) => {
                console.error('Failed to hand audio over to the live podcast:', error)
            })
        }
    }, [handOffToLive, player])

    const currentRecording = useMemo(() => {
        if (!activeRecording) return null

        if (loadingId) {
            return recordings.find((item) => item.id === loadingId) ?? activeRecording
        }

        return currentIndex !== null
            ? recordings[currentIndex] ?? activeRecording
            : activeRecording
    }, [activeRecording, currentIndex, loadingId, recordings])

    const value = useMemo<RecordingPlayerContextValue>(() => ({
        loadRecording,
        togglePlayPause,
        seekTo,
        stop,
        setPlaybackRate,
        playNext,
        playPrevious,
        isPlaying: status.playing,
        currentTime: status.currentTime ?? 0,
        duration: status.duration ?? 0,
        isLoaded: status.isLoaded,
        loadingId,
        currentUrl,
        playbackRate: status.playbackRate ?? 1,
        currentIndex,
        recordings,
        setRecordings,
        currentRecording,
    }), [
        currentIndex,
        currentRecording,
        currentUrl,
        loadRecording,
        loadingId,
        playNext,
        playPrevious,
        recordings,
        seekTo,
        setPlaybackRate,
        status,
        stop,
        togglePlayPause,
    ])

    return (
        <RecordingPlayerContext.Provider value={value}>
            {children}
        </RecordingPlayerContext.Provider>
    )
}
