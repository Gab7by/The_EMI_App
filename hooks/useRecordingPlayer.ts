import { createContext, useContext } from 'react'
import type { Recording } from '@/types/podcast-types'

export type RecordingPlayerContextValue = {
    loadRecording: (recording: Recording, index: number) => Promise<boolean>
    togglePlayPause: () => void
    seekTo: (seconds: number) => void
    stop: () => void
    setPlaybackRate: (rate: number) => void
    playNext: () => void
    playPrevious: () => void
    isPlaying: boolean
    currentTime: number
    duration: number
    isLoaded: boolean
    loadingId: string | null
    currentUrl: string | null
    playbackRate: number
    currentIndex: number | null
    recordings: Recording[]
    setRecordings: (recordings: Recording[]) => void
    /** The row that should be shown as playing, including while a new row is
     * still resolving. Null after Stop. */
    currentRecording: Recording | null
}

export const RecordingPlayerContext = createContext<RecordingPlayerContextValue | null>(null)

/**
 * The app owns exactly one sermon player, mounted by
 * `RecordingPlayerProvider` at the root. This hook is the consumer side.
 */
export const useRecordingPlayer = (): RecordingPlayerContextValue => {
    const value = useContext(RecordingPlayerContext)

    if (!value) {
        throw new Error('useRecordingPlayer must be used within RecordingPlayerProvider')
    }

    return value
}
