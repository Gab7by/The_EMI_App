import { PressableScale } from '@/components/ui/pressable-scale'
import { Sheet } from '@/components/ui/sheet'
import { clampPage } from '@/lib/book-reading-position'
import { useEffect, useState } from 'react'
import { Text, TextInput, View } from 'react-native'

type BookJumpSheetProps = {
    visible: boolean
    onClose: () => void
    pageCount: number
    /** Zero-based current page. */
    currentPage: number
    onGoTo: (page: number) => void
    onStartOver: () => void
}

/** Compact page jump for long books. Values are clamped, never rejected. */
export const BookJumpSheet = ({
    visible,
    onClose,
    pageCount,
    currentPage,
    onGoTo,
    onStartOver,
}: BookJumpSheetProps) => {
    const [value, setValue] = useState('1')
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (!visible) return
        setValue(String(currentPage + 1))
        setError(null)
    }, [currentPage, visible])

    const go = () => {
        const parsed = Number.parseInt(value, 10)
        if (!Number.isFinite(parsed)) {
            setError('Enter a page number.')
            return
        }
        onGoTo(clampPage(parsed - 1, pageCount))
        onClose()
    }

    const nudge = (delta: number) => {
        const parsed = Number.parseInt(value, 10)
        const base = Number.isFinite(parsed) ? parsed : currentPage + 1
        setValue(String(Math.min(Math.max(base + delta, 1), Math.max(pageCount, 1))))
        setError(null)
    }

    return (
        <Sheet visible={visible} onClose={onClose} title="Go to page" scrollable={false}>
            <View className="flex-row items-center">
                <PressableScale
                    onPress={() => nudge(-10)}
                    haptic="light"
                    accessibilityRole="button"
                    accessibilityLabel="Back 10 pages"
                    className="h-11 w-14 items-center justify-center rounded-[14px] border border-white/10 bg-white/[0.06]"
                >
                    <Text className="text-[13px] font-semibold text-[#F4F5F0]">−10</Text>
                </PressableScale>

                <TextInput
                    value={value}
                    onChangeText={(next) => {
                        setValue(next.replace(/[^0-9]/g, ''))
                        setError(null)
                    }}
                    onSubmitEditing={go}
                    keyboardType="number-pad"
                    returnKeyType="go"
                    selectTextOnFocus
                    accessibilityLabel="Page number"
                    className="mx-2 h-11 flex-1 rounded-[14px] border border-white/10 bg-[#071009] px-3 text-center text-[15px] font-semibold text-[#F4F5F0]"
                    placeholderTextColor="#6B7A70"
                    placeholder="Page"
                />

                <PressableScale
                    onPress={() => nudge(10)}
                    haptic="light"
                    accessibilityRole="button"
                    accessibilityLabel="Forward 10 pages"
                    className="h-11 w-14 items-center justify-center rounded-[14px] border border-white/10 bg-white/[0.06]"
                >
                    <Text className="text-[13px] font-semibold text-[#F4F5F0]">+10</Text>
                </PressableScale>
            </View>

            <Text className="mt-2.5 text-[11.5px] text-[#8FA396]">
                Page 1–{Math.max(pageCount, 1)}
                {error ? ` · ${error}` : ''}
            </Text>

            <PressableScale
                onPress={go}
                haptic="medium"
                accessibilityRole="button"
                accessibilityLabel="Go to page"
                className="mt-4 items-center rounded-full bg-[#D7FF00] px-4 py-3"
            >
                <Text className="text-[13px] font-semibold text-[#143703]">Go</Text>
            </PressableScale>

            <PressableScale
                onPress={() => {
                    onStartOver()
                    onClose()
                }}
                haptic="light"
                accessibilityRole="button"
                accessibilityLabel="Start from the beginning"
                className="mt-2 items-center rounded-full px-4 py-2.5"
            >
                <Text className="text-[12px] font-medium text-[#8FA396]">
                    Start from the beginning
                </Text>
            </PressableScale>
        </Sheet>
    )
}
