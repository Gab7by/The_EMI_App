import { formatDuration } from '@/lib/formatters'
import { hapticLight } from '@/lib/haptics'
import { clampSeekTarget, formatPlaybackDuration, playbackProgress, seekTargetFromRatio } from '@/lib/recording-playback'
import { useEffect, useRef, useState } from 'react'
import { Animated, PanResponder, Text, View, type AccessibilityActionEvent } from 'react-native'

interface AudioProgressBarProps {
    currentTime: number
    /** Trusted duration, or null when it is unknown/untrusted (e.g. Ogg on
     *  iOS with no database value). Null hides the thumb and disables seeking. */
    duration: number | null
    onSeek: (seconds: number) => void
}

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
 */
export default function AudioProgressBar({
    currentTime,
    duration,
    onSeek,
}: AudioProgressBarProps) {
    const [isScrubbing, setIsScrubbing] = useState(false)
    const [scrubProgress, setScrubProgress] = useState(0)

    const trackWidthRef = useRef(0)
    const startProgressRef = useRef(0)
    const scrubProgressRef = useRef(0)
    const durationRef = useRef(duration)
    const onSeekRef = useRef(onSeek)
    const thumbScale = useRef(new Animated.Value(1)).current

    useEffect(() => { durationRef.current = duration }, [duration])
    useEffect(() => { onSeekRef.current = onSeek }, [onSeek])

    const liveProgress = playbackProgress(currentTime, duration)

    // PanResponder.create() below only ever runs once (useRef), so every
    // handler it's given closes over whatever values existed on that first
    // render. `liveProgress` is kept fresh here for the rare case where a
    // touch arrives before the first onLayout (no track width yet).
    const liveProgressRef = useRef(liveProgress)
    useEffect(() => { liveProgressRef.current = liveProgress }, [liveProgress])

    const displayedProgress = isScrubbing ? scrubProgress : liveProgress
    const displayedTime = isScrubbing ? scrubProgress * (duration ?? 0) : currentTime

    const panResponder = useRef(
        PanResponder.create({
            onStartShouldSetPanResponder: () => durationRef.current !== null,
            onMoveShouldSetPanResponder: (_evt, gestureState) =>
                durationRef.current !== null && Math.abs(gestureState.dx) > 2,
            onPanResponderGrant: (evt) => {
                if (durationRef.current === null) return
                hapticLight()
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
                setScrubProgress(startProgress)
                setIsScrubbing(true)
                Animated.spring(thumbScale, { toValue: 1.5, useNativeDriver: true, friction: 6 }).start()
            },
            onPanResponderMove: (_evt, gestureState) => {
                if (trackWidthRef.current === 0) return
                const next = clamp01(startProgressRef.current + gestureState.dx / trackWidthRef.current)
                scrubProgressRef.current = next
                setScrubProgress(next)
            },
            onPanResponderRelease: () => finishScrub(),
            onPanResponderTerminate: () => finishScrub(),
        })
    ).current

    const finishScrub = () => {
        Animated.spring(thumbScale, { toValue: 1, useNativeDriver: true, friction: 6 }).start()
        setIsScrubbing(false)
        // The tested helper clamps the ratio to 0..1 and returns null when the
        // duration is unknown, so no caller can release an out-of-range seek.
        const target = seekTargetFromRatio(scrubProgressRef.current, durationRef.current)
        if (target !== null) {
            onSeekRef.current(target)
        }
    }

    const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
        const { actionName } = event.nativeEvent
        const delta = actionName === 'increment' ? 15 : actionName === 'decrement' ? -15 : 0
        if (delta === 0) return
        const target = clampSeekTarget(currentTime + delta, duration)
        if (target === null) return
        hapticLight()
        onSeekRef.current(target)
    }

    return (
        <View>
            <View
                {...panResponder.panHandlers}
                className="justify-center py-4"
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
                            now: Math.min(Math.round(duration), Math.max(0, Math.round(currentTime))),
                            text: `${formatDuration(currentTime)} of ${formatDuration(duration)}`,
                        }
                        : { text: `${formatDuration(currentTime)} elapsed, duration unknown` }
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
                <View className="h-[3px] w-full overflow-hidden rounded-full bg-white/15">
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
                        className="absolute h-5 w-5 items-center justify-center rounded-full"
                        style={{
                            left: `${displayedProgress * 100}%`,
                            marginLeft: -10,
                            transform: [{ scale: thumbScale }],
                        }}
                    >
                        <View
                            className="h-3 w-3 rounded-full bg-[#D7FF00]"
                            style={{
                                shadowColor: '#D7FF00',
                                shadowOpacity: isScrubbing ? 0.8 : 0,
                                shadowRadius: 6,
                                shadowOffset: { width: 0, height: 0 },
                            }}
                        />
                    </Animated.View>
                ) : null}
            </View>

            {/* Time display - while scrubbing, the left label previews where
                release would land, so dragging gives real-time feedback. */}
            <View className="flex-row justify-between">
                <Text className={`text-[11px] ${isScrubbing ? 'font-semibold text-[#D7FF00]' : 'text-[#B7C0BC]'}`}>
                    {formatDuration(displayedTime)}
                </Text>
                <Text className="text-[11px] text-[#B7C0BC]">
                    {formatPlaybackDuration(duration)}
                </Text>
            </View>
        </View>
    )
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
