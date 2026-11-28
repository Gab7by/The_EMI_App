import { forwardRef, useState } from "react"
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type View,
  type ViewStyle,
} from "react-native"
import { hapticLight, hapticMedium, hapticSelection } from "@/lib/haptics"

type HapticKind = "light" | "medium" | "selection" | false

export type PressableScaleProps = Omit<PressableProps, "style"> & {
  /** Haptic fired on a successful press. Defaults to a light impact. */
  haptic?: HapticKind
  /** Scale while pressed. Set to 1 to disable the scale. */
  pressedScale?: number
  /** Opacity while pressed. */
  pressedOpacity?: number
  style?: StyleProp<ViewStyle>
}

const fireHaptic = (kind: HapticKind) => {
  if (kind === "selection") hapticSelection()
  else if (kind === "medium") hapticMedium()
  else if (kind === "light") hapticLight()
}

/**
 * A Pressable with a consistent pressed state and optional haptic.
 *
 * The pressed style is appended as an array rather than returned from
 * Pressable's `style` callback: NativeWind merges `className` into an array
 * style correctly, but a callback style gets replaced by the generated class
 * object (which would also drop any inline style). State is local, so only
 * this component re-renders on press - not the memoized row around it.
 */
export const PressableScale = forwardRef<View, PressableScaleProps>(
  (
    {
      haptic = "light",
      pressedScale = 0.98,
      pressedOpacity = 0.9,
      style,
      onPress,
      onPressIn,
      onPressOut,
      disabled,
      android_ripple,
      ...rest
    },
    ref
  ) => {
    const [pressed, setPressed] = useState(false)

    return (
      <Pressable
        ref={ref}
        disabled={disabled}
        android_ripple={
          android_ripple ?? { color: "rgba(215,255,0,0.10)", borderless: false }
        }
        onPressIn={(event) => {
          if (!disabled) setPressed(true)
          onPressIn?.(event)
        }}
        onPressOut={(event) => {
          setPressed(false)
          onPressOut?.(event)
        }}
        onPress={(event) => {
          if (!disabled && haptic) fireHaptic(haptic)
          onPress?.(event)
        }}
        style={[
          style,
          pressed && !disabled
            ? { opacity: pressedOpacity, transform: [{ scale: pressedScale }] }
            : null,
        ]}
        {...rest}
      />
    )
  }
)

PressableScale.displayName = "PressableScale"
