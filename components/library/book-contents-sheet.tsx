import { PressableScale } from '@/components/ui/pressable-scale'
import { Sheet } from '@/components/ui/sheet'
import { Text, View } from 'react-native'

export type BookOutlineItem = {
    title: string
    /** Zero-based PDF page. */
    page: number
    /** Nesting depth, 0 at the top level. */
    level: number
}

type BookContentsSheetProps = {
    visible: boolean
    onClose: () => void
    outline: BookOutlineItem[]
    onSelect: (page: number) => void
}

/** Shows the PDF's own outline (bookmarks) when it has one. */
export const BookContentsSheet = ({
    visible,
    onClose,
    outline,
    onSelect,
}: BookContentsSheetProps) => (
    <Sheet visible={visible} onClose={onClose} title="Contents">
        {outline.length === 0 ? (
            <View className="items-center py-8">
                <Text className="text-center text-[12.5px] leading-5 text-[#8FA396]">
                    This book has no contents.
                </Text>
            </View>
        ) : (
            <View className="pb-1">
                {outline.map((item, index) => (
                    <PressableScale
                        key={`${item.page}-${item.title}-${index}`}
                        onPress={() => {
                            onSelect(item.page)
                            onClose()
                        }}
                        haptic="light"
                        accessibilityRole="button"
                        accessibilityLabel={`${item.title}, page ${item.page + 1}`}
                        className="mb-1 flex-row items-center rounded-[12px] px-2 py-2.5"
                    >
                        <View
                            className="min-w-0 flex-1"
                            style={{ paddingLeft: Math.min(item.level, 4) * 14 }}
                        >
                            <Text
                                className="text-[13.5px] text-[#F2F5EE]"
                                style={{
                                    fontWeight: item.level === 0 ? '600' : '400',
                                }}
                                numberOfLines={2}
                            >
                                {item.title}
                            </Text>
                        </View>
                        <Text className="ml-3 text-[11.5px] tabular-nums text-[#8FA396]">
                            {item.page + 1}
                        </Text>
                    </PressableScale>
                ))}
            </View>
        )}
    </Sheet>
)
