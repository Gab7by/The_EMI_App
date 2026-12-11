import { PressableScale } from "@/components/ui/pressable-scale"
import {
  LIBRARY_SECTIONS,
  type LibrarySection,
} from "@/lib/library-sections"
import { AudioLines, BookMarked, BookOpen } from "lucide-react-native"
import { useEffect, useState } from "react"
import { Text, View, type LayoutChangeEvent } from "react-native"
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated"

const SECTION_ICONS = {
  sermons: AudioLines,
  books: BookOpen,
  bible: BookMarked,
} as const

type LibrarySectionRailProps = {
  value: LibrarySection
  onChange: (section: LibrarySection) => void
}

/**
 * Full-width three-segment rail with a lime thumb that slides to the active
 * section. Replaces the old pill row that hard-coded "Sermons", rendered
 * inactive labels black-on-dark, and clipped on narrow screens.
 */
export const LibrarySectionRail = ({ value, onChange }: LibrarySectionRailProps) => {
  const [width, setWidth] = useState(0)
  const index = Math.max(
    0,
    LIBRARY_SECTIONS.findIndex((section) => section.id === value)
  )
  const position = useSharedValue(index)

  useEffect(() => {
    position.value = withTiming(index, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    })
  }, [index, position])

  const segmentWidth =
    width > 0 ? (width - 8) / LIBRARY_SECTIONS.length : 0

  const thumbStyle = useAnimatedStyle(
    () => ({
      transform: [{ translateX: position.value * segmentWidth }],
    }),
    [segmentWidth]
  )

  const handleLayout = (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width)
  }

  return (
    <View
      onLayout={handleLayout}
      accessibilityRole="tablist"
      className="mt-4 flex-row items-center rounded-[18px] border border-white/10 bg-white/[0.05] p-1"
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              left: 4,
              top: 4,
              bottom: 4,
              width: segmentWidth,
              borderRadius: 14,
              backgroundColor: "#D7FF00",
            },
            thumbStyle,
          ]}
        />
      ) : null}

      {LIBRARY_SECTIONS.map((section) => {
        const isActive = section.id === value
        const Icon = SECTION_ICONS[section.id]

        return (
          <PressableScale
            key={section.id}
            onPress={() => onChange(section.id)}
            haptic="selection"
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={`Show ${section.label}`}
            className="flex-1 flex-row items-center justify-center gap-1.5 rounded-[14px] py-2.5"
          >
            <Icon
              size={15}
              strokeWidth={2.4}
              color={isActive ? "#143703" : "#9AAFA0"}
            />
            <Text
              className={`text-[12.5px] font-semibold ${
                isActive ? "text-[#143703]" : "text-[#9AAFA0]"
              }`}
            >
              {section.label}
            </Text>
          </PressableScale>
        )
      })}
    </View>
  )
}
