import { PressableScale } from "@/components/ui/pressable-scale"
import { Sheet } from "@/components/ui/sheet"
import { bookNameFromFile, validateBookFile } from "@/lib/book-upload"
import { formatBytes, uploadBook, type BookPick } from "@/lib/books"
import type { Book } from "@/types/book-types"
import { getDocumentAsync } from "expo-document-picker"
import { AlertCircle, FileText, Plus, Upload } from "lucide-react-native"
import { useCallback, useEffect, useState } from "react"
import { ActivityIndicator, Text, TextInput, View } from "react-native"
import { hapticError, hapticSuccess } from "@/lib/haptics"

type UploadBookSheetProps = {
  visible: boolean
  onClose: () => void
  onUploaded: (book: Book) => void
}

export const UploadBookSheet = ({
  visible,
  onClose,
  onUploaded,
}: UploadBookSheetProps) => {
  const [pick, setPick] = useState<BookPick | null>(null)
  const [name, setName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)

  const reset = useCallback(() => {
    setPick(null)
    setName("")
    setError(null)
    setIsUploading(false)
  }, [])

  // A fresh sheet every time it opens - no stale file or name from last time.
  useEffect(() => {
    if (!visible) reset()
  }, [visible, reset])

  const handleClose = useCallback(() => {
    if (isUploading) return
    onClose()
  }, [isUploading, onClose])

  const handlePick = useCallback(async () => {
    if (isUploading) return

    const result = await getDocumentAsync({
      type: "application/pdf",
      copyToCacheDirectory: true,
    })

    if (result.canceled || !result.assets?.length) return

    const asset = result.assets[0]
    const next: BookPick = {
      uri: asset.uri,
      name: asset.name,
      size: asset.size ?? 0,
      mimeType: asset.mimeType ?? "application/pdf",
    }

    const validation = validateBookFile(next)
    if (!validation.ok) {
      setPick(null)
      setError(validation.message)
      hapticError()
      return
    }

    setPick(next)
    setName((current) =>
      current.trim() ? current : bookNameFromFile(asset.name)
    )
    setError(null)
  }, [isUploading])

  // A chosen PDF is enough to enable Upload. The name field is pre-filled from
  // the filename; if it is empty (cleared, or the picker gave no useful name)
  // the derived name stands in. Previously the button stayed in its dark
  // disabled state when the field was empty even though a file was selected, so
  // it never felt tappable.
  const derivedName = pick ? bookNameFromFile(pick.name) : ""
  const effectiveName = name.trim() || derivedName

  const handleUpload = useCallback(async () => {
    if (!pick || isUploading) return

    setIsUploading(true)
    setError(null)

    const result = await uploadBook({ name: effectiveName, file: pick })

    setIsUploading(false)

    if (!result.ok) {
      setError(result.message)
      hapticError()
      return
    }

    hapticSuccess()
    onUploaded(result.book)
    onClose()
  }, [effectiveName, isUploading, onClose, onUploaded, pick])

  // A chosen PDF is enough to enable Upload: the derived name above stands in
  // when the field is empty.
  const canUpload = !!pick && !!effectiveName && !isUploading

  return (
    <Sheet
      visible={visible}
      onClose={handleClose}
      title="Upload book"
      maxHeightRatio={0.9}
    >
      <Text className="text-[12.5px] leading-5 text-[#8FA396]">
        Add a PDF to the Library. Books are visible to everyone; only admins can
        upload.
      </Text>

      {pick ? (
        <View className="mt-4 flex-row items-center rounded-[16px] border border-white/10 bg-[#143703] px-3.5 py-3">
          <View className="h-10 w-10 items-center justify-center rounded-[12px] bg-[#D7FF00]/15">
            <FileText size={20} color="#D7FF00" />
          </View>
          <View className="ml-3 min-w-0 flex-1">
            <Text
              className="text-[13px] font-semibold text-[#F2F5EE]"
              numberOfLines={1}
            >
              {pick.name}
            </Text>
            <Text className="mt-0.5 text-[11px] text-[#8FA396]">
              {formatBytes(pick.size)} · PDF
            </Text>
          </View>
          <PressableScale
            onPress={handlePick}
            disabled={isUploading}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel="Replace the chosen PDF"
            className="rounded-full bg-white/10 px-3 py-1.5"
          >
            <Text className="text-[11.5px] font-semibold text-[#F2F5EE]">
              Replace
            </Text>
          </PressableScale>
        </View>
      ) : (
        <PressableScale
          onPress={handlePick}
          disabled={isUploading}
          haptic="medium"
          accessibilityRole="button"
          accessibilityLabel="Choose a PDF"
          className="mt-4 flex-row items-center rounded-[16px] border border-dashed border-[#D7FF00]/45 bg-[#143703] px-3.5 py-3.5"
        >
          <View className="h-11 w-11 items-center justify-center rounded-full bg-[#D7FF00]">
            <Plus size={20} color="#143703" strokeWidth={2.6} />
          </View>
          <View className="ml-3 flex-1">
            <Text className="text-[13.5px] font-semibold text-[#F2F5EE]">
              Choose a PDF
            </Text>
            <Text className="mt-0.5 text-[11px] text-[#8FA396]">
              Tap to browse your files · up to 50 MB
            </Text>
          </View>
        </PressableScale>
      )}

      <View className="mt-5">
        <Text className="text-[10px] font-semibold uppercase tracking-[1px] text-[#8FA396]">
          Book name
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          editable={!isUploading}
          placeholder="e.g. Growing in Grace"
          placeholderTextColor="#6B7A70"
          returnKeyType="done"
          className="mt-2 h-12 rounded-[14px] border border-white/10 bg-white/[0.06] px-3.5 text-[14px] text-white"
          accessibilityLabel="Book name"
        />
      </View>

      {error ? (
        <View className="mt-3 flex-row items-center rounded-[14px] bg-[#F3523C]/12 px-3 py-2.5">
          <AlertCircle size={16} color="#FF8A7A" />
          <Text className="ml-2 flex-1 text-[12px] leading-4 text-[#FF8A7A]">
            {error}
          </Text>
        </View>
      ) : null}

      <View className="mt-6 flex-row gap-3">
        <PressableScale
          onPress={handleClose}
          disabled={isUploading}
          haptic={false}
          accessibilityRole="button"
          accessibilityLabel="Cancel upload"
          className={`flex-1 items-center rounded-[14px] px-4 py-3.5 ${
            isUploading ? "bg-white/[0.04]" : "bg-white/10"
          }`}
        >
          <Text
            className={`text-[13.5px] font-semibold ${
              isUploading ? "text-[#6B7A70]" : "text-[#F2F5EE]"
            }`}
          >
            Cancel
          </Text>
        </PressableScale>

        <PressableScale
          onPress={handleUpload}
          disabled={!canUpload}
          haptic="medium"
          accessibilityRole="button"
          accessibilityLabel="Upload book"
          className={`flex-1 flex-row items-center justify-center rounded-[14px] border px-4 py-3.5 ${
            canUpload
              ? "border-[#F2FFA6] bg-[#E4FF57]"
              : "border-white/[0.08] bg-[#1B3B2A]"
          }`}
          style={canUpload ? { elevation: 4 } : undefined}
        >
          {isUploading ? (
            <>
              <ActivityIndicator size="small" color="#143703" />
              <Text className="ml-2 text-[13.5px] font-bold text-[#143703]">
                Uploading…
              </Text>
            </>
          ) : (
            <>
              <Upload size={16} color={canUpload ? "#143703" : "#7E8F85"} />
              <Text
                className={`ml-2 text-[13.5px] font-bold ${
                  canUpload ? "text-[#143703]" : "text-[#7E8F85]"
                }`}
              >
                Upload
              </Text>
            </>
          )}
        </PressableScale>
      </View>
    </Sheet>
  )
}
