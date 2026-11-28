import { X } from "lucide-react-native"
import { type ReactNode } from "react"
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native"
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"

export type SheetProps = {
  visible: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  /** Fraction of the screen height the sheet may use. Defaults to 0.85. */
  maxHeightRatio?: number
  /** Hide the scroll view when the content manages its own scrolling. */
  scrollable?: boolean
}

/**
 * Bottom sheet used by Library surfaces.
 *
 * Mirrors `PodcastBottomSheet` (same backdrop, rounded top, nested
 * SafeAreaProvider so the real bottom inset is measured inside the Modal), but
 * lives in `components/ui` so the Library does not import the podcast module.
 *
 * Closing works three ways: backdrop tap, the X button, and Android's hardware
 * back (`onRequestClose`). That fixes the old upload modal, which only
 * responded to the hardware back button.
 */
export const Sheet = ({
  visible,
  onClose,
  title,
  children,
  maxHeightRatio = 0.85,
  scrollable = true,
}: SheetProps) => (
  <Modal
    visible={visible}
    transparent
    animationType="fade"
    onRequestClose={onClose}
    statusBarTranslucent
  >
    <SafeAreaProvider>
      <SheetContent
        onClose={onClose}
        title={title}
        maxHeightRatio={maxHeightRatio}
        scrollable={scrollable}
      >
        {children}
      </SheetContent>
    </SafeAreaProvider>
  </Modal>
)

const SheetContent = ({
  onClose,
  title,
  children,
  maxHeightRatio,
  scrollable,
}: Pick<SheetProps, "onClose" | "title" | "children" | "maxHeightRatio" | "scrollable">) => {
  const { height } = useWindowDimensions()
  const insets = useSafeAreaInsets()

  return (
    <View className="flex-1 justify-end">
      <Pressable
        onPress={onClose}
        className="absolute inset-0 bg-black/45"
        accessibilityRole="button"
        accessibilityLabel="Close"
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ width: "100%" }}
      >
        <View
          className="rounded-t-[28px] border-t border-white/10 bg-[#0B1F0E] px-5 pt-2.5"
          style={{
            maxHeight: height * (maxHeightRatio ?? 0.85),
            paddingBottom: Math.max(insets.bottom, 16) + 12,
          }}
        >
          <View className="mb-2 items-center">
            <View className="h-1 w-10 rounded-full bg-white/20" />
          </View>

          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-[16px] font-bold text-[#F4F5F0]">
              {title ?? ""}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close"
              className="h-9 w-9 items-center justify-center rounded-full bg-white/10"
            >
              <X size={17} color="#F4F5F0" />
            </Pressable>
          </View>

          {scrollable ? (
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexShrink: 1 }}
              contentContainerStyle={{ paddingBottom: 4 }}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}
