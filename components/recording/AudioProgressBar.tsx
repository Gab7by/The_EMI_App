import { formatDuration } from '@/lib/formatters'
import { hapticLight, hapticMedium, hapticSelection } from '@/lib/haptics'
import { clampScrubSeekTarget, formatPlaybackDuration, playbackProgress, seekTargetFromRatio } from '@/lib/recording-playback'
import { useEffect, useRef, useState } from 'react'
import { Animated, PanResponder, Text, View, type AccessibilityActionEvent, type TextStyle } from 'react-native'

interface AudioProgressBarProps {
    currentTime: number
    /** Trusted duration, or null when it is unknown/untrusted (e.g. Ogg on
     *  iOS with no database value). Null hides the thumb and disables seeking. */
    duration: number | null
    onSeek: (seconds: number) => void
    /** Identifies the current recording. When it changes, any scrub or pending
     *  position from the previous track is dropped instead of being carried
     *  into the new one while its status is still catching up. */
    sourceKey?: string
}

/** Haptic detents crossed while dragging. Ten is enough to make the drag feel
 *  like a real friction wheel without machine-gunning the vibrator on a
 *  three-hour sermon. */
const DETENTS = 10

/** How long the scrubbed position stays on screen after release while the
 *  player catches up (status ticks arrive roughly every 500ms). */
const PENDING_SEEK_HOLD_MS = 1200

/**
 * A tap-AND-drag scrubber. The previous version only supported tap-to-seek
 * (a Pressable's onPress fires once, on release, with no live feedback while
 * dragging) - which is most of what read as "seeking doesn't work properly"
 * on a component that visually looks like a draggable thumb.
 *
 * While actively dragging, the displayed position is fully decoupled from
 * the live `currentTime` prop (which keeps arriving from the player on its
 * own ~500ms cadence) - otherwise the thumb fights the user's finger,
 * snapping back toward the real playback position on every status update.
 * `onSeek` is only called once, on release.
 *
 * Feedback is deliberately layered so the gesture feels physical:
 * touch-down gives a light impact and grows the thumb, dragging ticks through
 * ten haptic detents, and release gives a medium impact as the seek commits.
 * The scrubbed position is also held for a moment after release, otherwise
 * the thumb visibly snaps back to the old time before the player reports the
 * new one.
 */
export default function AudioProgressBar({
    currentTime,
    duration,
    onSeek,
    sourceKey,
}: AudioProgressBarProps) {
    const [isScrubbing, setIsScrubbing] = useState(false)
    const [scrubProgress, setScrubProgress] = useState(0)
    // The position shown after a release, until the player reports where it
    // actually landed. Ratios (0..1), like every other position here.
    const [pendingProgress, setPendingProgress] = useState<number | null>(null)

    const trackWidthRef = useRef(0)
    const startProgressRef = useRef(0)
    const scrubProgressRef = useRef(0)
    const durationRef = useRef(duration)
    const onSeekRef = useRef(onSeek)
    const lastDetentRef = useRef(0)
    const pendingUntilRef = useRef(0)
    const thumbScale = useRef(new Animated.Value(1)).current
    const sourceKeyRef = useRef(sourceKey)

    useEffect(() => { durationRef.current = duration }, [duration])
    useEffect(() => { onSeekRef.current = onSeek }, [onSeek])

    // A track change must not carry a held scrub position into the next
    // recording - the thumb would show the old track's position under the new
    // track's title until the player reports its first status tick.
    useEffect(() => {
        if (sourceKeyRef.current === sourceKey) return
        sourceKeyRef.current = sourceKey
        setIsScrubbing(false)
        setScrubProgress(0)
        setPendingProgress(null)
        scrubProgressRef.current = 0
        startProgressRef.current = 0
        lastDetentRef.current = 0
        pendingUntilRef.current = 0
    }, [sourceKey])

    const liveProgress = playbackProgress(currentTime, duration)

    // PanResponder.create() below only ever runs once (useRef), so every
    // handler it's given closes over whatever values existed on that first
    // render. `liveProgress` is kept fresh here for the rare case where a
    // touch arrives before the first onLayout (no track width yet).
    const liveProgressRef = useRef(liveProgress)
    useEffect(() => { liveProgressRef.current = liveProgress }, [liveProgress])

    // The player needs a status tick or two to report the post-seek position.
    // Hold the scrubbed position until it converges (or the hold window
    // expires, if the platform lands somewhere slightly different - which
    // iOS does for Ogg).
    useEffect(() => {
        if (pendingProgress === null) return
        const settled = Math.abs(liveProgress - pendingProgress) <= 0.02
        if (settled || Date.now() >= pendingUntilRef.current) setPendingProgress(null)
    }, [liveProgress, pendingProgress])

    // A different recording (different trusted duration) invalidates any hold.
    useEffect(() => { setPendingProgress(null) }, [duration])

    const isHoldingPosition = pendingProgress !== null
    const displayedProgress = isScrubbing ? scrubProgress : pendingProgress ?? liveProgress
    const rawDisplayedTime = isScrubbing || isHoldingPosition
        ? displayedProgress * (duration ?? 0)
        : currentTime
    // The native position can briefly exceed the trusted duration while a new
    // track is loading (Android reports the previous file's time until the
    // replace lands), which used to render as "9:15 of 2:00" on the player.
    const displayedTime = duration !== null
        ? Math.min(Math.max(rawDisplayedTime, 0), duration)
        : Math.max(rawDisplayedTime, 0)

    /** Sends one seek and shows where it landed until the player catches up. */
    const commitSeek = (target: number) => {
        onSeekRef.current(target)
        // Read the duration at seek time, not the one captured on the first
        // render: the PanResponder is created once, so a closure over `duration`
        // would keep using the previous track's length after a switch.
        const seekDuration = durationRef.current
        if (seekDuration !== null && seekDuration > 0) {
            setPendingProgress(target / seekDuration)
            pendingUntilRef.current = Date.now() + PENDING_SEEK_HOLD_MS
        }
    }

    const finishScrub = (announce: boolean) => {
        Animated.spring(thumbScale, { toValue: 1, useNativeDriver: true, friction: 6 }).start()
        setIsScrubbing(false)
        // The tested helpers clamp the ratio to 0..1 and return null when the
        // duration is unknown, so no caller can release an out-of-range seek.
        // The end guard keeps a release on the last pixel short of the
        // duration, which iOS would otherwise report as "finished".
        const target = clampScrubSeekTarget(
            seekTargetFromRatio(scrubProgressRef.current, durationRef.current),
            durationRef.current
        )
        if (target === null) return
        commitSeek(target)
        if (announce) hapticMedium()
    }

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => durationRef.current !== null,
            onMoveShouldSetPanResponder: (_evt, gestureState) =>
                durationRef.current !== null && Math.abs(gestureState.dx) > 2,
            // Once the bar has the gesture, keep it: letting a parent steal it
            // mid-drag would leave the thumb stranded away from the finger.
            onPanResponderTerminationRequest: () => false,
            onPanResponderGrant: (evt) => {
                if (durationRef.current === null) return
                hapticLight()
                setPendingProgress(null)
                // Absolute positioning: touching the bar means "go to this
                // point", not "start where playback already is". The thumb
                // moves under the finger immediately, and a tap (no movement)
                // seeks to the touched point on release.
                const width = trackWidthRef.current
                const startProgress = width > 0
                    ? clamp01(evt.nativeEvent.locationX / width)
                    : liveProgressRef.current
                startProgressRef.current = startProgress
                scrubProgressRef.current = startProgress
                // Seed the detent so touching down does not immediately tick.
                lastDetentRef.current = Math.round(startProgress * DETENTS)
                setScrubProgress(startProgress)
                setIsScrubbing(true)
                Animated.spring(thumbScale, { toValue: 1.5, useNativeDriver: true, friction: 6 }).start()
            },
            onPanResponderMove: (_evt, gestureState) => {
                const width = trackWidthRef.current
                if (width === 0) return
                const next = clamp01(startProgressRef.current + gestureState.dx / width)
                scrubProgressRef.current = next
                setScrubProgress(next)

                const detent = Math.round(next * DETENTS)
                if (detent !== lastDetentRef.current) {
                    lastDetentRef.current = detent
                    hapticSelection()
                }
            },
            onPanResponderRelease: () => finishScrub(true),
            onPanResponderTerminate: () => finishScrub(false),
        })
    ).current

    const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
        const { actionName } = event.nativeEvent
        const delta = actionName === 'increment' ? 15 : actionName === 'decrement' ? -15 : 0
        if (delta === 0) return
        // Step from the displayed time, not the raw prop, so repeated presses
        // accumulate even before the player reports the previous one. The end
        // guard keeps a forward step from landing exactly on the duration.
        const target = clampScrubSeekTarget(displayedTime + delta, duration)
        if (target === null) return
        hapticLight()
        commitSeek(target)
    }

    return (
        <View>
            <View
                {...panResponder.panHandlers}
                className="justify-center py-5"
                onLayout={(e) => { trackWidthRef.current = e.nativeEvent.layout.width }}
                accessible
                accessibilityRole="adjustable"
                accessibilityLabel="Playback position"
                accessibilityState={{ disabled: duration === null }}
                accessibilityValue={
                    duration !== null
                        ? {
                            min: 0,
                            max: Math.round(duration),
                            now: Math.min(Math.round(duration), Math.max(0, Math.round(displayedTime))),
                            text: `${formatDuration(displayedTime)} of ${formatDuration(duration)}`,
                        }
                        : { text: `${formatDuration(displayedTime)} elapsed, duration unknown` }
                }
                accessibilityActions={
                    duration !== null
                        ? [
                            { name: 'increment', label: 'Forward 15 seconds' },
                            { name: 'decrement', label: 'Rewind 15 seconds' },
                        ]
                        : undefined
                }
                onAccessibilityAction={handleAccessibilityAction}
            >
                {/* Track brightens while held, so the bar itself reads as
                    "picked up" rather than just moving a dot on a line. */}
                <View className={`h-1 w-full overflow-hidden rounded-full ${isScrubbing ? 'bg-white/25' : 'bg-white/15'}`}>
                    <View
                        className="h-full rounded-full bg-[#D7FF00]"
                        style={{ width: `${displayedProgress * 100}%` }}
                    />
                </View>

                {/* Thumb - a larger invisible touch target around a small visible dot,
                    so scrubbing is comfortable without the track itself looking heavy.
                    Hidden entirely while the duration is unknown. */}
                {duration !== null ? (
                    <Animated.View
                        pointerEvents="none"
                        className="absolute h-6 w-6 items-center justify-center rounded-full"
                        style={{
                            left: `${displayedProgress * 100}%`,
                            marginLeft: -12,
                            transform: [{ scale: thumbScale }],
                        }}
                    >
                        {isScrubbing ? (
                            <View
                                className="absolute h-6 w-6 rounded-full"
                                style={{ backgroundColor: 'rgba(215, 255, 0, 0.18)' }}
                            />
                        ) : null}
                        <View
                            className="h-3.5 w-3.5 rounded-full bg-[#D7FF00]"
                            style={{
                                shadowColor: '#D7FF00',
                                shadowOpacity: isScrubbing ? 0.9 : 0,
                                shadowRadius: 8,
                                shadowOffset: { width: 0, height: 0 },
                            }}
                        />
                    </Animated.View>
                ) : null}
            </View>

            {/* Time display - while scrubbing, the left label previews where
                release would land, so dragging gives real-time feedback. */}
            <View className="flex-row justify-between">
                <Text
                    className={`text-[11px] ${isScrubbing ? 'font-semibold text-[#D7FF00]' : 'text-[#B7C0BC]'}`}
                    style={TABULAR_NUMS}
                >
                    {formatDuration(displayedTime)}
                </Text>
                <Text className="text-[11px] text-[#B7C0BC]" style={TABULAR_NUMS}>
                    {formatPlaybackDuration(duration)}
                </Text>
            </View>
        </View>
    )
}

// Fixed-width digits stop the elapsed label from jittering as the numbers
// change under a moving finger.
const TABULAR_NUMS: TextStyle = { fontVariant: ['tabular-nums'] }

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
