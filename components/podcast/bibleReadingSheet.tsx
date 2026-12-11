import { PressableScale } from "@/components/ui/pressable-scale"
import { Sheet } from "@/components/ui/sheet"
import {
  BIBLE_FONT_SIZE_MAX,
  BIBLE_FONT_SIZE_MIN,
  BIBLE_FONT_SIZE_STEP,
  BIBLE_TRANSLATIONS,
  clampBibleFontSize,
  type BibleTranslationId,
} from "@/lib/bible"
import { Check, Minus, Plus, Type } from "lucide-react-native"
import { Text, View } from "react-native"

type BibleReadingSheetProps = {
  visible: boolean
  onClose: () => void
  translation: BibleTranslationId
  onTranslationChange: (translation: BibleTranslationId) => void
  fontSize: number
  onFontSizeChange: (size: number) => void
}

/**
 * Translation + text-size controls for the reader. These used to be two
 * stacked rows above the verses, which pushed verse 1 down the screen. They
 * now live behind the floating reading pill so the text starts right under the
 * compact header.
 */
export const BibleReadingSheet = ({
  visible,
  onClose,
  translation,
  onTranslationChange,
  fontSize,
  onFontSizeChange,
}: BibleReadingSheetProps) => {
  const decrease = () => onFontSizeChange(clampBibleFontSize(fontSize - BIBLE_FONT_SIZE_STEP))
  const increase = () => onFontSizeChange(clampBibleFontSize(fontSize + BIBLE_FONT_SIZE_STEP))

  return (
    <Sheet visible={visible} onClose={onClose} title="Reading options" maxHeightRatio={0.8}>
      <Text className="text-[10px] font-semibold uppercase tracking-[1px] text-[#8FA396]">
        Translation
      </Text>

      <View className="mt-2.5 flex-row flex-wrap gap-2">
        {BIBLE_TRANSLATIONS.map((entry) => {
          const isActive = entry.id === translation
          return (
            <PressableScale
              key={entry.id}
              onPress={() => {
                if (isActive) return
                onTranslationChange(entry.id)
              }}
              haptic="selection"
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Read in ${entry.name}`}
              className={`flex-row items-center rounded-full border px-3.5 py-2.5 ${
                isActive
                  ? "border-[#D7FF00] bg-[#D7FF00]"
                  : "border-white/10 bg-white/[0.06]"
              }`}
            >
              {isActive ? <Check size={13} color="#143703" strokeWidth={3} /> : null}
              <Text
                className={`text-[12px] font-semibold ${
                  isActive ? "ml-1.5 text-[#143703]" : "text-[#E6EDE4]"
                }`}
              >
                {entry.name}
              </Text>
            </PressableScale>
          )
        })}
      </View>

      <View className="mt-6 flex-row items-center justify-between">
        <Text className="text-[10px] font-semibold uppercase tracking-[1px] text-[#8FA396]">
          Text size
        </Text>
        <Text className="text-[11px] text-[#8FA396]">{fontSize} pt</Text>
      </View>

      <View className="mt-2.5 flex-row items-center rounded-[16px] border border-white/10 bg-white/[0.05] px-3 py-3">
        <PressableScale
          onPress={decrease}
          disabled={fontSize <= BIBLE_FONT_SIZE_MIN}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Decrease text size"
          className={`h-10 w-10 items-center justify-center rounded-full ${
            fontSize <= BIBLE_FONT_SIZE_MIN ? "bg-white/[0.04]" : "bg-white/10"
          }`}
        >
          <Minus
            size={16}
            color={fontSize <= BIBLE_FONT_SIZE_MIN ? "#5F6F64" : "#F4F5F0"}
          />
        </PressableScale>

        <View className="flex-1 items-center justify-center">
          <View className="flex-row items-center">
            <Type size={15} color="#D7FF00" />
            <Text
              className="ml-2 text-[#F4F5F0]"
              style={{ fontSize: Math.min(fontSize, 22) }}
            >
              Aa
            </Text>
          </View>
          <Text className="mt-1 text-[10px] text-[#8FA396]">Scripture text size</Text>
        </View>

        <PressableScale
          onPress={increase}
          disabled={fontSize >= BIBLE_FONT_SIZE_MAX}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Increase text size"
          className={`h-10 w-10 items-center justify-center rounded-full ${
            fontSize >= BIBLE_FONT_SIZE_MAX ? "bg-white/[0.04]" : "bg-white/10"
          }`}
        >
          <Plus
            size={16}
            color={fontSize >= BIBLE_FONT_SIZE_MAX ? "#5F6F64" : "#F4F5F0"}
          />
        </PressableScale>
      </View>

      <PressableScale
        onPress={onClose}
        haptic="medium"
        accessibilityRole="button"
        accessibilityLabel="Done"
        className="mt-6 items-center rounded-[14px] bg-[#D7FF00] px-4 py-3.5"
      >
        <Text className="text-[13.5px] font-semibold text-[#143703]">Done</Text>
      </PressableScale>
    </Sheet>
  )
}
