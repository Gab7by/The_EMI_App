import { PressableScale } from "@/components/ui/pressable-scale"
import { Fonts } from "@/constants/theme"
import { hapticMedium } from "@/lib/haptics"
import {
  BIBLE_FONT_SIZE_DEFAULT,
  BIBLE_TRANSLATIONS,
  clampBibleFontSize,
  formatBibleError,
  getBibleBook,
  getBibleChapterVerses,
  getBibleChapterVersesAsync,
  isApiBibleTranslation,
  searchBibleBooks,
  type BibleBook,
  type BibleTranslationId,
} from "@/lib/bible"
import { FlashList } from "@shopify/flash-list"
import { BookOpen, ChevronLeft, ChevronRight, Search, Share2, Type, X } from "lucide-react-native"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Linking, Modal, ScrollView, Text, TextInput, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { BibleReadingSheet } from "./bibleReadingSheet"

type BibleReaderView = "home" | "chapters" | "reader"

export type BibleReaderProps = {
  visible: boolean;
  onClose: () => void;
  /** Currently open book/chapter - lifted to the screen so an incoming host signal can drive it. */
  bookId: string | null;
  chapter: number | null;
  onNavigate: (bookId: string, chapter: number) => void;
  /** Also lifted, same reason - a host's shared reading can carry a
   * translation choice too, not just book/chapter. */
  translation: BibleTranslationId;
  onTranslationChange: (translation: BibleTranslationId) => void;
  /** Only hosts get the "share with everyone" control. */
  isHost: boolean;
  onShare?: (bookId: string, chapter: number, translation: BibleTranslationId) => void;
};

export const BibleReader = ({
  visible,
  onClose,
  bookId,
  chapter,
  onNavigate,
  translation,
  onTranslationChange,
  isHost,
  onShare,
}: BibleReaderProps) => {
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<BibleReaderView>(bookId && chapter ? "reader" : "home");
  const [pickerBookId, setPickerBookId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [fontSize, setFontSize] = useState(BIBLE_FONT_SIZE_DEFAULT);

  const book = bookId ? getBibleBook(bookId) : undefined;

  // bookId/chapter can change from outside (a host's BIBLE_NAVIGATE signal
  // updates them on the parent screen) after this component has already
  // mounted with the picker showing - a plain useState initializer only
  // reads them once at mount, so without this the reader would silently
  // stay on the book list instead of jumping to what the host shared.
  const lastAppliedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!bookId || !chapter) return;
    const key = `${bookId}:${chapter}`;
    if (lastAppliedRef.current === key) return;
    lastAppliedRef.current = key;
    setView("reader");
  }, [bookId, chapter]);

  // The Library mounts this only while its Bible section is active, so a
  // fresh open starts at the home step. The live-podcast screen keeps it
  // mounted, so on a fresh open with no shared passage, fall back to home
  // instead of leaving a stale chapter on screen.
  const wasVisible = useRef(visible);
  useEffect(() => {
    if (visible && !wasVisible.current) {
      setSearch("");
      setView(bookId && chapter ? "reader" : "home");
    }
    wasVisible.current = visible;
  }, [visible, bookId, chapter]);

  const openHome = useCallback(() => {
    setSearch("");
    setView("home");
  }, []);

  const openChapterGrid = useCallback((selectedBookId: string) => {
    setPickerBookId(selectedBookId);
    setView("chapters");
  }, []);

  const handleSelectChapter = useCallback(
    (selectedBookId: string, selectedChapter: number) => {
      onNavigate(selectedBookId, selectedChapter);
      setView("reader");
    },
    [onNavigate]
  );

  const handleClose = useCallback(() => {
    setView(bookId && chapter ? "reader" : "home");
    onClose();
  }, [bookId, chapter, onClose]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose} statusBarTranslucent>
      <View className="flex-1 bg-menorah-bg" style={{ paddingTop: insets.top }}>
        {view === "home" && (
          <BibleHomeStep
            search={search}
            onSearchChange={setSearch}
            translation={translation}
            onTranslationChange={onTranslationChange}
            onSelectBook={openChapterGrid}
            onClose={handleClose}
          />
        )}

        {view === "chapters" && pickerBookId && (
          <ChapterGridStep
            book={getBibleBook(pickerBookId)}
            onSelectChapter={(selectedChapter) => handleSelectChapter(pickerBookId, selectedChapter)}
            onBack={openHome}
            onClose={handleClose}
          />
        )}

        {view === "reader" && book && chapter && (
          <ChapterReaderStep
            book={book}
            chapter={chapter}
            translation={translation}
            onTranslationChange={onTranslationChange}
            fontSize={fontSize}
            onFontSizeChange={(size) => setFontSize(clampBibleFontSize(size))}
            isHost={isHost}
            onShare={onShare ? () => onShare(book.id, chapter, translation) : undefined}
            onBrowse={openHome}
            onBrowseChapters={() => openChapterGrid(book.id)}
            onPrevChapter={
              chapter > 1 ? () => handleSelectChapter(book.id, chapter - 1) : undefined
            }
            onNextChapter={
              chapter < book.chapterCount ? () => handleSelectChapter(book.id, chapter + 1) : undefined
            }
            onClose={handleClose}
          />
        )}
      </View>
    </Modal>
  );
};

// ─────────────────────────────────────────────────────────────────────
// Step 1: Bible home - translation, search, and the book list
// ─────────────────────────────────────────────────────────────────────
const BibleHomeStep = ({
  search,
  onSearchChange,
  translation,
  onTranslationChange,
  onSelectBook,
  onClose,
}: {
  search: string;
  onSearchChange: (value: string) => void;
  translation: BibleTranslationId;
  onTranslationChange: (translation: BibleTranslationId) => void;
  onSelectBook: (bookId: string) => void;
  onClose: () => void;
}) => {
  const results = useMemo(() => searchBibleBooks(search), [search]);
  const oldTestament = useMemo(() => results.filter((b) => b.testament === "OT"), [results]);
  const newTestament = useMemo(() => results.filter((b) => b.testament === "NT"), [results]);

  type Row = { type: "header"; label: string } | { type: "book"; book: BibleBook };
  const rows: Row[] = useMemo(
    () => [
      ...(oldTestament.length ? [{ type: "header" as const, label: "Old Testament" }, ...oldTestament.map((book) => ({ type: "book" as const, book }))] : []),
      ...(newTestament.length ? [{ type: "header" as const, label: "New Testament" }, ...newTestament.map((book) => ({ type: "book" as const, book }))] : []),
    ],
    [oldTestament, newTestament]
  );

  return (
    <View className="flex-1">
      <View className="flex-row items-center justify-between px-5 pt-3">
        <View>
          <Text className="text-[20px] font-bold text-[#F4F5F0]">Bible</Text>
          <Text className="mt-0.5 text-[11.5px] text-[#8FA396]">
            Choose a translation, then a book
          </Text>
        </View>
        <PressableScale
          onPress={onClose}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Close Bible"
          hitSlop={12}
          className="h-9 w-9 items-center justify-center rounded-full bg-white/10"
        >
          <X size={18} color="#F4F5F0" />
        </PressableScale>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mt-4 flex-grow-0"
        contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
      >
        {BIBLE_TRANSLATIONS.map((entry) => {
          const isActive = entry.id === translation;
          return (
            <PressableScale
              key={entry.id}
              onPress={() => {
                if (isActive) return;
                onTranslationChange(entry.id);
              }}
              haptic="selection"
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Read in ${entry.name}`}
              className={`rounded-full border px-3.5 py-2 ${
                isActive
                  ? "border-[#D7FF00] bg-[#D7FF00]"
                  : "border-white/10 bg-white/[0.06]"
              }`}
            >
              <Text
                className={`text-[11.5px] font-semibold ${
                  isActive ? "text-[#143703]" : "text-[#DCE5DA]"
                }`}
              >
                {entry.name}
              </Text>
            </PressableScale>
          );
        })}
      </ScrollView>

      <View className="mx-5 mt-3 flex-row items-center rounded-[14px] border border-white/10 bg-white/5 px-3 py-2.5">
        <Search size={16} color="#95A89C" />
        <TextInput
          value={search}
          onChangeText={onSearchChange}
          placeholder="Search books"
          placeholderTextColor="#95A89C"
          className="ml-2 flex-1 text-[14px] text-[#F4F5F0]"
          autoCorrect={false}
          accessibilityLabel="Search Bible books"
        />
      </View>

      <FlashList
        data={rows}
        keyExtractor={(item, index) => (item.type === "header" ? `h-${item.label}` : item.book.id) + index}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 }}
        renderItem={({ item }) =>
          item.type === "header" ? (
            <Text className="mb-2 mt-3 text-[11px] font-semibold uppercase tracking-[1px] text-[#D7FF00]">
              {item.label}
            </Text>
          ) : (
            <PressableScale
              onPress={() => onSelectBook(item.book.id)}
              haptic="light"
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.book.name}`}
              className="mb-2 flex-row items-center justify-between rounded-[14px] bg-white/5 px-4 py-3.5"
            >
              <Text className="text-[15px] text-[#F4F5F0]">{item.book.name}</Text>
              <View className="flex-row items-center gap-2">
                <Text className="text-[10.5px] text-[#8FA396]">
                  {item.book.chapterCount} {item.book.chapterCount === 1 ? "chapter" : "chapters"}
                </Text>
                <ChevronRight size={18} color="#95A89C" />
              </View>
            </PressableScale>
          )
        }
      />
    </View>
  );
};

// ─────────────────────────────────────────────────────────────────────
// Step 2: pick a chapter
// ─────────────────────────────────────────────────────────────────────
const ChapterGridStep = ({
  book,
  onSelectChapter,
  onBack,
  onClose,
}: {
  book: BibleBook | undefined;
  onSelectChapter: (chapter: number) => void;
  onBack: () => void;
  onClose: () => void;
}) => {
  const chapters = useMemo(() => Array.from({ length: book?.chapterCount ?? 0 }, (_, i) => i + 1), [book]);

  return (
    <View className="flex-1">
      <View className="flex-row items-center justify-between px-5 pt-3">
        <PressableScale
          onPress={onBack}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Back to books"
          hitSlop={12}
          className="h-9 w-9 items-center justify-center rounded-full bg-white/10"
        >
          <ChevronLeft size={20} color="#F4F5F0" />
        </PressableScale>
        <Text className="text-[16px] font-semibold text-[#F4F5F0]">{book?.name}</Text>
        <PressableScale
          onPress={onClose}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Close Bible"
          hitSlop={12}
          className="h-9 w-9 items-center justify-center rounded-full bg-white/10"
        >
          <X size={18} color="#F4F5F0" />
        </PressableScale>
      </View>

      <FlashList
        data={chapters}
        numColumns={5}
        keyExtractor={(item) => String(item)}
        contentContainerStyle={{ padding: 20 }}
        renderItem={({ item }) => (
          <PressableScale
            onPress={() => onSelectChapter(item)}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`Open chapter ${item}`}
            className="m-1.5 aspect-square flex-1 items-center justify-center rounded-[12px] bg-white/5"
          >
            <Text className="text-[15px] font-medium text-[#F4F5F0]">{item}</Text>
          </PressableScale>
        )}
      />
    </View>
  );
};

// ─────────────────────────────────────────────────────────────────────
// Step 3: read the chapter
// ─────────────────────────────────────────────────────────────────────
const ChapterReaderStep = ({
  book,
  chapter,
  translation,
  onTranslationChange,
  fontSize,
  onFontSizeChange,
  isHost,
  onShare,
  onBrowse,
  onBrowseChapters,
  onPrevChapter,
  onNextChapter,
  onClose,
}: {
  book: BibleBook;
  chapter: number;
  translation: BibleTranslationId;
  onTranslationChange: (translation: BibleTranslationId) => void;
  fontSize: number;
  onFontSizeChange: (size: number) => void;
  isHost: boolean;
  onShare?: () => void;
  onBrowse: () => void;
  onBrowseChapters: () => void;
  onPrevChapter?: () => void;
  onNextChapter?: () => void;
  onClose: () => void;
}) => {
  const usesApiBible = isApiBibleTranslation(translation);
  const bundledVerses = useMemo(
    () => (usesApiBible ? [] : getBibleChapterVerses(book.id, chapter, translation)),
    [book.id, chapter, translation, usesApiBible]
  );
  const [apiChapter, setApiChapter] = useState<{
    loading: boolean;
    verses: string[];
    copyright: string;
    reference: string;
    error: string | null;
  }>({ loading: false, verses: [], copyright: "", reference: "", error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [readingSheetVisible, setReadingSheetVisible] = useState(false);
  const [shared, setShared] = useState(false);

  useEffect(() => {
    if (!usesApiBible) return;
    let cancelled = false;
    setApiChapter({ loading: true, verses: [], copyright: "", reference: "", error: null });
    getBibleChapterVersesAsync(book.id, chapter, translation)
      .then((result) => {
        if (!cancelled) {
          setApiChapter({
            loading: false,
            verses: result.verses,
            copyright: result.copyright,
            reference: result.reference,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setApiChapter({
            loading: false,
            verses: [],
            copyright: "",
            reference: "",
            error: formatBibleError(err),
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [book.id, chapter, translation, usesApiBible, reloadKey]);

  const verses = usesApiBible ? apiChapter.verses : bundledVerses;
  const shortName =
    BIBLE_TRANSLATIONS.find((entry) => entry.id === translation)?.shortName ?? translation;

  const handleShare = useCallback(() => {
    if (!onShare) return;
    hapticMedium();
    onShare();
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  }, [onShare]);

  const verseNumberSize = Math.max(10, Math.round(fontSize * 0.6));

  return (
    <View className="flex-1">
      {/* Compact header - one line, so verse 1 starts near the top. */}
      <View className="flex-row items-center justify-between px-4 pt-2">
        <PressableScale
          onPress={onBrowse}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Back to Bible home"
          hitSlop={12}
          className="h-9 w-9 items-center justify-center rounded-full bg-white/10"
        >
          <ChevronLeft size={20} color="#F4F5F0" />
        </PressableScale>
        <Text className="flex-1 text-center text-[16px] font-semibold text-[#F4F5F0]">
          {book.name} {chapter}
        </Text>
        <PressableScale
          onPress={onClose}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Close Bible"
          hitSlop={12}
          className="h-9 w-9 items-center justify-center rounded-full bg-white/10"
        >
          <X size={18} color="#F4F5F0" />
        </PressableScale>
      </View>

      <View className="flex-1">
        <FlashList
          data={verses}
          keyExtractor={(_, index) => String(index)}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 96 }}
          renderItem={({ item, index }) => (
            <View className="mb-3.5 flex-row">
              <Text
                className="font-bold text-[#D7FF00]"
                style={{
                  fontSize: verseNumberSize,
                  lineHeight: Math.round(fontSize * 0.95),
                  marginTop: 1,
                  marginRight: 6,
                  minWidth: 18,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {index + 1}
              </Text>
              <Text
                className="flex-1 text-[#F1F5EF]"
                style={{
                  fontFamily: Fonts?.serif,
                  fontSize,
                  lineHeight: fontSize * 1.6,
                }}
              >
                {item}
              </Text>
            </View>
          )}
          ListEmptyComponent={
            usesApiBible && (apiChapter.error || apiChapter.loading) ? (
              <View className="mx-6 mt-10 items-center">
                <Text className="text-center text-[13px] text-[#95A89C]">
                  {apiChapter.loading ? "Loading chapter…" : apiChapter.error}
                </Text>
                {!apiChapter.loading ? (
                  <PressableScale
                    onPress={() => setReloadKey((value) => value + 1)}
                    haptic="medium"
                    accessibilityRole="button"
                    accessibilityLabel="Retry loading the chapter"
                    className="mt-4 rounded-full bg-white/10 px-4 py-2"
                  >
                    <Text className="text-[12px] font-semibold text-[#D7FF00]">Try again</Text>
                  </PressableScale>
                ) : null}
              </View>
            ) : (
              <Text className="mt-10 text-center text-[13px] text-[#95A89C]">
                This chapter could not be loaded.
              </Text>
            )
          }
        />

        {/* Floating over the text, never over the footer. */}
        <View
          pointerEvents="box-none"
          className="absolute bottom-3 left-4 right-4 flex-row items-end justify-between"
        >
          {isHost && onShare ? (
            <PressableScale
              onPress={handleShare}
              haptic={false}
              accessibilityRole="button"
              accessibilityLabel="Share this reading with everyone"
              className="flex-row items-center rounded-full bg-[#D7FF00] px-3.5 py-2.5"
            >
              <Share2 size={14} color="#143703" />
              <Text className="ml-1.5 text-[11.5px] font-semibold text-[#143703]">
                {shared ? "Shared" : "Share"}
              </Text>
            </PressableScale>
          ) : (
            <View />
          )}

          <PressableScale
            onPress={() => setReadingSheetVisible(true)}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`Reading options, ${shortName}`}
            className="flex-row items-center rounded-full bg-[#D7FF00] px-3.5 py-2.5"
          >
            <Type size={14} color="#143703" />
            <Text className="ml-1.5 text-[11.5px] font-semibold text-[#143703]">
              {shortName}
            </Text>
          </PressableScale>
        </View>
      </View>

      {usesApiBible ? (
        <View className="px-5 pb-1">
          {apiChapter.copyright ? (
            <Text className="text-[10px] leading-4 text-[#95A89C]">
              {apiChapter.copyright}
            </Text>
          ) : null}
          <Text
            className="text-[10px] leading-4 text-[#95A89C] underline"
            onPress={() => void Linking.openURL("https://api.bible")}
          >
            Scripture provided by API.Bible (api.bible)
          </Text>
        </View>
      ) : null}

      <View className="flex-row items-center justify-between border-t border-white/10 px-4 py-2.5">
        <PressableScale
          onPress={onPrevChapter}
          disabled={!onPrevChapter}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Previous chapter"
          className="flex-row items-center rounded-full bg-white/10 px-3.5 py-2"
          style={{ opacity: onPrevChapter ? 1 : 0.35 }}
        >
          <ChevronLeft size={16} color="#F4F5F0" />
          <Text className="ml-1 text-[12px] text-[#F4F5F0]">Prev</Text>
        </PressableScale>

        <PressableScale
          onPress={onBrowseChapters}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Choose another chapter"
          className="flex-row items-center rounded-full px-3 py-2"
        >
          <BookOpen size={14} color="#D7FF00" />
          <Text className="ml-1.5 text-[12px] font-semibold text-[#D7FF00]">Chapters</Text>
        </PressableScale>

        <PressableScale
          onPress={onNextChapter}
          disabled={!onNextChapter}
          haptic="light"
          accessibilityRole="button"
          accessibilityLabel="Next chapter"
          className="flex-row items-center rounded-full bg-white/10 px-3.5 py-2"
          style={{ opacity: onNextChapter ? 1 : 0.35 }}
        >
          <Text className="mr-1 text-[12px] text-[#F4F5F0]">Next</Text>
          <ChevronRight size={16} color="#F4F5F0" />
        </PressableScale>
      </View>

      <BibleReadingSheet
        visible={readingSheetVisible}
        onClose={() => setReadingSheetVisible(false)}
        translation={translation}
        onTranslationChange={onTranslationChange}
        fontSize={fontSize}
        onFontSizeChange={onFontSizeChange}
      />
    </View>
  );
};
