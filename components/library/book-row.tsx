import { PressableScale } from "@/components/ui/pressable-scale"
import { formatBytes } from "@/lib/books"
import { formatRecordingDate } from "@/lib/formatters"
import type { Book } from "@/types/book-types"
import { ChevronRight, FileText, Trash2 } from "lucide-react-native"
import { memo } from "react"
import { Text, View } from "react-native"

type BookRowProps = {
  book: Book
  onPress: (book: Book) => void
  /** Admin only; omit for members and guests. */
  onDelete?: (book: Book) => void
}

function BookRow({ book, onPress, onDelete }: BookRowProps) {
  return (
    <PressableScale
      onPress={() => onPress(book)}
      haptic="light"
      accessibilityRole="button"
      accessibilityLabel={`Open ${book.name}`}
      className="mb-2.5 flex-row items-center rounded-[18px] border border-white/[0.06] bg-[#122a16] px-3.5 py-3.5"
    >
      <View className="mr-3 h-12 w-12 items-center justify-center rounded-[14px] bg-[#D7FF00]/12">
        <FileText size={22} color="#D7FF00" />
      </View>

      <View className="min-w-0 flex-1">
        <Text className="text-[14px] font-semibold text-[#F2F5EE]" numberOfLines={2}>
          {book.name}
        </Text>
        <Text className="mt-1 text-[11px] text-[#8FA396]">
          {formatRecordingDate(book.created_at)} · {formatBytes(book.size_bytes)}
        </Text>
      </View>

      {onDelete ? (
        <PressableScale
          onPress={() => onDelete(book)}
          haptic="medium"
          accessibilityRole="button"
          accessibilityLabel={`Delete ${book.name}`}
          className="mr-1 h-9 w-9 items-center justify-center rounded-full bg-[#5A2020]"
          hitSlop={8}
        >
          <Trash2 size={15} color="#FFB4A9" />
        </PressableScale>
      ) : null}

      <ChevronRight size={18} color="#6B7A70" />
    </PressableScale>
  )
}

export default memo(BookRow)
