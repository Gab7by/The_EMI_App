import { getLibrarySection, type LibrarySection } from "@/lib/library-sections"
import { memo, type ReactNode } from "react"
import { Text, View } from "react-native"
import Animated, { FadeIn } from "react-native-reanimated"

type LibraryHeaderProps = {
  section: LibrarySection
  /** Optional contextual action on the right (kept narrow). */
  action?: ReactNode
}

/**
 * The top of the Library. The title is fixed; the subtitle morphs to describe
 * the active section, so the old hard-coded "Sermons, books, and teachings"
 * line (which stayed put on every tab) is gone.
 */
function LibraryHeader({ section, action }: LibraryHeaderProps) {
  const meta = getLibrarySection(section)

  return (
    <View className="flex-row items-start justify-between">
      <View className="flex-1 pr-3">
        <Text className="text-[24px] font-bold text-white">Library</Text>
        <Animated.Text
          key={meta.id}
          entering={FadeIn.duration(180)}
          className="mt-1 text-[12.5px] text-[#8FA396]"
        >
          {meta.subtitle}
        </Animated.Text>
      </View>
      {action ? <View className="pt-0.5">{action}</View> : null}
    </View>
  )
}

export default memo(LibraryHeader)
