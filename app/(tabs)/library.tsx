import BookRow from '@/components/library/book-row'
import LibraryHeader from '@/components/library/library-header'
import { LibrarySectionRail } from '@/components/library/library-section-rail'
import { UploadBookSheet } from '@/components/library/upload-book-sheet'
import MiniPlayerBar from '@/components/recording/MiniPlayerBar'
import RecordingItem from '@/components/recording/RecordingItem'
import RecordingPlayerScreen from '@/components/recording/RecordingPlayerScreen'
import { PressableScale } from '@/components/ui/pressable-scale'
import { Skeleton } from '@/components/ui/skeleton'
import { BibleReader } from '@/components/podcast/bibleReader'
import { getTabBarBottomOffset, TAB_BAR_HEIGHT } from '@/constants/tabs'
import { useRecordingPlayer } from '@/hooks/useRecordingPlayer'
import { DEFAULT_BIBLE_TRANSLATION, type BibleTranslationId } from '@/lib/bible'
import { getBookSignedUrl, getBooks, invalidateBookSignedUrl } from '@/lib/books'
import { useJoinMenorah } from '@/lib/join-menorah'
import {
    DEFAULT_LIBRARY_SECTION,
    sectionToRestoreAfterBibleClose,
    type LibrarySection,
} from '@/lib/library-sections'
import { playbackProgress, resolveTrustedDuration } from '@/lib/recording-playback'
import { deleteRecording, getRecordings, toggleRecordingPublish } from '@/lib/recording'
import { useAuthStore } from '@/store/authStore'
import type { Book } from '@/types/book-types'
import type { Recording } from '@/types/podcast-types'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { AlertCircle, BookOpen, Plus, Upload } from 'lucide-react-native'
import { PdfCache, PdfView } from 'react-native-pdf-jsi'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Modal, Platform, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

const USER_PAGE_SIZE = 15
const ADMIN_PAGE_SIZE = 20

/**
 * Book storage paths are timestamped and immutable, so one path is one PDF
 * revision and a safe native cache key. The stored copy is reused for a week
 * before it is revalidated, so reopening a book does not download it again
 * even though each signed URL is different.
 */
const BOOK_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const bookPdfSource = (uri: string, book: Book) => ({
    uri,
    cache: 'persistent' as const,
    cacheKey: book.storage_path,
    maxAgeMs: BOOK_CACHE_MAX_AGE_MS,
})

/** Three muted rows that match the real book card, so loading does not flash
 * a single spinner in the middle of an otherwise full screen. */
const BookListSkeleton = () => (
    <View>
        {[0, 1, 2].map((key) => (
            <View
                key={key}
                className="mb-2.5 flex-row items-center rounded-[18px] border border-white/[0.06] bg-[#122a16] px-3.5 py-3.5"
            >
                <Skeleton className="mr-3 h-12 w-12 rounded-[14px]" />
                <View className="flex-1">
                    <Skeleton className="h-3.5 w-3/4 rounded-full" />
                    <Skeleton className="mt-2 h-2.5 w-1/3 rounded-full" />
                </View>
            </View>
        ))}
    </View>
)

export default function LibraryScreen() {
    const profile = useAuthStore((state) => state.profile)
    const isAdmin = profile?.role === 'admin'
    const insets = useSafeAreaInsets()
    const queryClient = useQueryClient()

    const [showDisclaimer, setShowDisclaimer] = useState(!isAdmin)
    const [section, setSection] = useState<LibrarySection>(DEFAULT_LIBRARY_SECTION)
    const [previousSection, setPreviousSection] = useState<LibrarySection>(DEFAULT_LIBRARY_SECTION)
    const [searchQuery, setSearchQuery] = useState('')

    const [bibleBookId, setBibleBookId] = useState<string | null>(null)
    const [bibleChapter, setBibleChapter] = useState<number | null>(null)
    const [bibleTranslation, setBibleTranslation] = useState<BibleTranslationId>(DEFAULT_BIBLE_TRANSLATION)

    const [playerVisible, setPlayerVisible] = useState(false)
    const [activeRecording, setActiveRecording] = useState<Recording | null>(null)
    const [visibleCount, setVisibleCount] = useState(isAdmin ? ADMIN_PAGE_SIZE : USER_PAGE_SIZE)
    const [isLoadingMore, setIsLoadingMore] = useState(false)

    const [showUploadSheet, setShowUploadSheet] = useState(false)
    const [openBookId, setOpenBookId] = useState<string | null>(null)
    const [pdfUrl, setPdfUrl] = useState<string | null>(null)
    const [pdfError, setPdfError] = useState<string | null>(null)

    const isGuest = useAuthStore((state) => state.authStatus === 'guest')
    const joinListener = useJoinMenorah()

    const booksQuery = useQuery({
        queryKey: ['books'],
        queryFn: getBooks,
        staleTime: 5 * 60 * 1000,
    })
    const books = booksQuery.data ?? []
    const openBook = books.find((book) => book.id === openBookId) ?? null

    const {
        data: recordings = [],
        isLoading,
        isError: isRecordingsError,
        refetch,
        isRefetching,
    } = useQuery({
        queryKey: ['recordings', isAdmin ? 'admin' : 'member'],
        queryFn: () => getRecordings(isAdmin, visibleCount, 0),
        staleTime: 5 * 60 * 1000,
    })

    const {
        loadRecording,
        togglePlayPause,
        seekTo,
        stop,
        setPlaybackRate,
        playNext,
        playPrevious,
        isPlaying,
        currentTime,
        duration,
        isLoaded,
        loadingId,
        playbackRate,
        currentIndex,
        setRecordings,
        recordings: playerQueue,
    } = useRecordingPlayer()

    // The player can change what is playing on its own (Next/Previous, and
    // auto-advance when a recording ends), while `activeRecording` is only set
    // when a row is tapped. Deriving the displayed recording from the player's
    // own queue keeps the title, artwork, date and duration in sync with what
    // is actually audible.
    //
    // `loadingId` is set synchronously when a load starts, so tapping another
    // row shows it immediately rather than showing the previous one until the
    // new source resolves. `activeRecording` remains the "player is open" flag:
    // once it is cleared (Stop) nothing is rendered, even if the hook still
    // holds a queue and an index.
    const loadingRecording = loadingId
        ? playerQueue.find((item) => item.id === loadingId) ?? null
        : null
    const queueRecording = currentIndex !== null ? playerQueue[currentIndex] ?? null : null
    const currentRecording = activeRecording
        ? loadingRecording ?? queueRecording ?? activeRecording
        : null

    const filteredRecordings = useMemo(() => {
        const query = searchQuery.trim().toLowerCase()
        return recordings.filter((recording) => {
            const matchesSearch = !query || [recording.podcast_title, recording.playlist]
                .filter(Boolean)
                .some((value) => value!.toLowerCase().includes(query))
            return matchesSearch
        })
    }, [recordings, searchQuery])

    const handleSectionChange = useCallback((next: LibrarySection) => {
        if (next === section) return

        if (next === 'bible') {
            // Bible always opens at its home, never the last chapter the user
            // happened to leave open.
            setPreviousSection(section === 'bible' ? DEFAULT_LIBRARY_SECTION : section)
            setBibleBookId(null)
            setBibleChapter(null)
        }

        setSection(next)
    }, [section])

    const handleCloseBible = useCallback(() => {
        setSection(sectionToRestoreAfterBibleClose(previousSection))
        setBibleBookId(null)
        setBibleChapter(null)
    }, [previousSection])

    const handlePlay = useCallback(async (recording: Recording, index: number) => {
        setActiveRecording(recording)
        setPlayerVisible(true)
        setRecordings(filteredRecordings)
        await loadRecording(recording, index)
    }, [filteredRecordings, loadRecording, setRecordings])

    const handleToggle = useCallback(() => {
        togglePlayPause()
    }, [togglePlayPause])

    const handleStop = useCallback(() => {
        stop()
        setPlayerVisible(false)
        setActiveRecording(null)
    }, [stop])

    const handleClosePlayer = useCallback(() => {
        setPlayerVisible(false)
    }, [])

    const handleExpandPlayer = useCallback(() => {
        setPlayerVisible(true)
    }, [])

    const loadPdf = useCallback(async (book: Book) => {
        setPdfUrl(null)
        setPdfError(null)
        try {
            const url = await getBookSignedUrl(book.storage_path)
            setPdfUrl(url)
        } catch {
            setPdfError('Check your connection and try again.')
        }
    }, [])

    const handleOpenBook = useCallback((book: Book) => {
        if (isGuest) {
            joinListener()
            return
        }
        setOpenBookId(book.id)
        void loadPdf(book)
    }, [isGuest, joinListener, loadPdf])

    const handleRetryBook = useCallback(() => {
        if (!openBook) return

        // A failed open can leave a partial stored copy behind. Drop it (and
        // the cached link) so the retry really starts over instead of failing
        // the same way again.
        invalidateBookSignedUrl(openBook.storage_path)

        if (!pdfUrl) {
            void loadPdf(openBook)
            return
        }

        const source = bookPdfSource(pdfUrl, openBook)
        void PdfCache.getEntry(source)
            .then((entry) => (entry ? PdfCache.remove(entry.key) : undefined))
            .catch(() => undefined)
            .finally(() => void loadPdf(openBook))
    }, [loadPdf, openBook, pdfUrl])

    const handleCloseBook = useCallback(() => {
        setOpenBookId(null)
        setPdfUrl(null)
        setPdfError(null)
    }, [])

    const handleBookUploaded = useCallback((book: Book) => {
        queryClient.setQueryData<Book[]>(['books'], (old = []) => [
            book,
            ...old.filter((item) => item.id !== book.id),
        ])
        queryClient.invalidateQueries({ queryKey: ['books'] })
    }, [queryClient])

    const handlePublishToggle = useCallback(async (recording: Recording) => {
        const success = await toggleRecordingPublish(recording.id, recording.publish)
        if (success) {
            queryClient.invalidateQueries({ queryKey: ['recordings'] })
        }
    }, [queryClient])

    const handleDelete = useCallback((recording: Recording) => {
        Alert.alert('Delete sermon?', 'This removes the recording from the library. This cannot be undone.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: async () => {
                if (await deleteRecording(recording)) {
                    // Compare against what is actually playing, not just the
                    // last-tapped row: auto-advance moves playback on.
                    if (currentRecording?.id === recording.id) handleStop()
                    queryClient.invalidateQueries({ queryKey: ['recordings'] })
                } else {
                    Alert.alert('Could not delete sermon', 'Check your Supabase delete policy and try again.')
                }
            } },
        ])
    }, [currentRecording?.id, handleStop, queryClient])

    const handleAcceptDisclaimer = useCallback(() => {
        setShowDisclaimer(false)
    }, [])

    const handleLoadMore = useCallback(async () => {
        if (isLoadingMore) return
        setIsLoadingMore(true)
        try {
            const pageSize = isAdmin ? ADMIN_PAGE_SIZE : USER_PAGE_SIZE
            const nextCount = visibleCount + pageSize
            const more = await getRecordings(isAdmin, pageSize, visibleCount)
            if (more.length > 0) {
                setVisibleCount(nextCount)
                queryClient.setQueryData(
                    ['recordings', isAdmin ? 'admin' : 'member'],
                    (old: Recording[] = []) => [...old, ...more]
                )
            }
        } finally {
            setIsLoadingMore(false)
        }
    }, [isAdmin, isLoadingMore, queryClient, visibleCount])

    const visibleRecordings = showDisclaimer ? [] : filteredRecordings
    const hasMore = visibleRecordings.length >= visibleCount
    // The database value wins; otherwise Android's player duration is trusted
    // (ExoPlayer parses Ogg correctly) and iOS only for Apple-native formats.
    // Unknown resolves to null, which the player renders as —:— and disables
    // scrubbing. The list rows still read duration_seconds directly.
    const trustedDuration = resolveTrustedDuration(currentRecording, duration, Platform.OS)
    const activeProgress = playbackProgress(currentTime, trustedDuration)
    const showMiniPlayer = !!currentRecording && !playerVisible
    const miniPlayerBottom = getTabBarBottomOffset(insets.bottom) + TAB_BAR_HEIGHT + 10

    return (
        <LinearGradient
            colors={["#0d1f12", "#143703", "#0d1f12"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{ flex: 1 }}
        >
            <SafeAreaView className="flex-1">
                <View className="flex-1 px-4 pt-3">
                    <LibraryHeader section={section} />
                    <LibrarySectionRail value={section} onChange={handleSectionChange} />

                    <View className="mt-4 flex-1">
                        {section === 'sermons' ? (
                            <>
                                <View className="mb-3 flex-row items-center justify-between">
                                    <Text className="text-[15px] font-bold text-[#D7FF00]">Sermons</Text>
                                    {!isLoading && !isRecordingsError ? (
                                        <Text className="text-[11px] text-[#8FA396]">
                                            {filteredRecordings.length}{' '}
                                            {filteredRecordings.length === 1 ? 'recording' : 'recordings'}
                                        </Text>
                                    ) : null}
                                </View>

                                <View className="mb-4 flex-row items-center rounded-[16px] border border-white/10 bg-white/[0.06] px-3.5">
                                    <MaterialCommunityIcons name="magnify" size={19} color="#8FA396" />
                                    <TextInput
                                        value={searchQuery}
                                        onChangeText={setSearchQuery}
                                        placeholder="Search sermons or playlists"
                                        placeholderTextColor="#6B7A70"
                                        className="h-11 flex-1 px-3 text-[13.5px] text-white"
                                        returnKeyType="search"
                                        accessibilityLabel="Search sermons"
                                    />
                                    {searchQuery ? (
                                        <PressableScale
                                            onPress={() => setSearchQuery('')}
                                            hitSlop={8}
                                            haptic={false}
                                            accessibilityRole="button"
                                            accessibilityLabel="Clear search"
                                        >
                                            <MaterialCommunityIcons name="close-circle" size={18} color="#8FA396" />
                                        </PressableScale>
                                    ) : null}
                                </View>

                                {isLoading ? (
                                    <View className="flex-1 items-center justify-center gap-3">
                                        <ActivityIndicator size="small" color="#D7FF00" />
                                        <Text className="text-[13px] text-[#8FA396]">Loading recordings...</Text>
                                    </View>
                                ) : isRecordingsError ? (
                                    <View className="flex-1 items-center justify-center px-8 pb-10">
                                        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-[#F3523C]/12">
                                            <AlertCircle size={28} color="#FF8A7A" />
                                        </View>
                                        <Text className="text-center text-[14px] font-semibold text-[#F2F5EE]">
                                            Could not load sermons
                                        </Text>
                                        <Text className="mt-1.5 text-center text-[12.5px] leading-5 text-[#8FA396]">
                                            Check your connection and try again.
                                        </Text>
                                        <PressableScale
                                            onPress={() => refetch()}
                                            haptic="medium"
                                            accessibilityRole="button"
                                            accessibilityLabel="Retry loading sermons"
                                            className="mt-5 rounded-full bg-[#D7FF00] px-5 py-2.5"
                                        >
                                            <Text className="text-[12.5px] font-semibold text-[#143703]">Try again</Text>
                                        </PressableScale>
                                    </View>
                                ) : visibleRecordings.length === 0 ? (
                                    <View className="flex-1 items-center justify-center px-8 pb-10">
                                        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-white/[0.06]">
                                            <MaterialCommunityIcons name="waveform" size={28} color="#8FA396" />
                                        </View>
                                        <Text className="text-center text-[14px] font-semibold text-[#F2F5EE]">
                                            {searchQuery ? 'No matching recordings' : 'No recordings yet'}
                                        </Text>
                                        <Text className="mt-1.5 text-center text-[12.5px] text-[#8FA396]">
                                            {searchQuery
                                                ? 'Try a different title or playlist name.'
                                                : 'Sessions will appear here after they are recorded.'}
                                        </Text>
                                    </View>
                                ) : (
                                    <ScrollView
                                        showsVerticalScrollIndicator={false}
                                        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
                                        refreshControl={
                                            <RefreshControl
                                                refreshing={isRefetching}
                                                onRefresh={refetch}
                                                tintColor="#D7FF00"
                                            />
                                        }
                                    >
                                        {visibleRecordings.map((recording, index) => (
                                            <RecordingItem
                                                key={recording.id}
                                                recording={recording}
                                                index={index}
                                                isActive={currentIndex === index}
                                                isPlaying={currentIndex === index && isPlaying}
                                                isLoading={loadingId === recording.id}
                                                isAdmin={isAdmin}
                                                progress={currentIndex === index ? activeProgress : undefined}
                                                onPlay={handlePlay}
                                                onToggle={handleToggle}
                                                onPublishToggle={isAdmin ? handlePublishToggle : undefined}
                                                onDelete={isAdmin ? handleDelete : undefined}
                                            />
                                        ))}

                                        {hasMore && (
                                            <PressableScale
                                                onPress={handleLoadMore}
                                                disabled={isLoadingMore}
                                                haptic="light"
                                                accessibilityRole="button"
                                                accessibilityLabel="Load more sermons"
                                                className="mt-2 items-center rounded-[16px] bg-white/5 px-4 py-3.5"
                                            >
                                                {isLoadingMore ? (
                                                    <ActivityIndicator size="small" color="#D7FF00" />
                                                ) : (
                                                    <View className="flex-row items-center gap-2">
                                                        <MaterialCommunityIcons
                                                            name="chevron-down"
                                                            size={18}
                                                            color="#D7FF00"
                                                        />
                                                        <Text className="text-[12px] font-semibold text-[#D7FF00]">
                                                            Load more sermons
                                                        </Text>
                                                    </View>
                                                )}
                                            </PressableScale>
                                        )}
                                    </ScrollView>
                                )}
                            </>
                        ) : section === 'books' ? (
                            <>
                                <View className="mb-3 flex-row items-center justify-between">
                                    <View>
                                        <Text className="text-[15px] font-bold text-[#D7FF00]">Books</Text>
                                        <Text className="mt-0.5 text-[11px] text-[#8FA396]">
                                            {booksQuery.isLoading
                                                ? 'Loading…'
                                                : booksQuery.isError
                                                    ? 'Unavailable'
                                                    : `${books.length} ${books.length === 1 ? 'book' : 'books'}`}
                                        </Text>
                                    </View>
                                    {isAdmin ? (
                                        <PressableScale
                                            onPress={() => setShowUploadSheet(true)}
                                            haptic="medium"
                                            accessibilityRole="button"
                                            accessibilityLabel="Upload a book"
                                            className="flex-row items-center rounded-full bg-[#D7FF00] px-3.5 py-2"
                                        >
                                            <Plus size={15} color="#143703" strokeWidth={2.6} />
                                            <Text className="ml-1 text-[12px] font-semibold text-[#143703]">
                                                Upload
                                            </Text>
                                        </PressableScale>
                                    ) : null}
                                </View>

                                {booksQuery.isLoading ? (
                                    <BookListSkeleton />
                                ) : booksQuery.isError ? (
                                    <View className="flex-1 items-center justify-center px-8 pb-10">
                                        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-[#F3523C]/12">
                                            <AlertCircle size={28} color="#FF8A7A" />
                                        </View>
                                        <Text className="text-center text-[14px] font-semibold text-[#F2F5EE]">
                                            Could not load books
                                        </Text>
                                        <Text className="mt-1.5 text-center text-[12.5px] leading-5 text-[#8FA396]">
                                            Check your connection and try again.
                                        </Text>
                                        <PressableScale
                                            onPress={() => booksQuery.refetch()}
                                            haptic="medium"
                                            accessibilityRole="button"
                                            accessibilityLabel="Retry loading books"
                                            className="mt-5 rounded-full bg-[#D7FF00] px-5 py-2.5"
                                        >
                                            <Text className="text-[12.5px] font-semibold text-[#143703]">Try again</Text>
                                        </PressableScale>
                                    </View>
                                ) : books.length === 0 ? (
                                    <View className="flex-1 items-center justify-center px-8 pb-10">
                                        <View className="mb-5 h-20 w-20 items-center justify-center rounded-[26px] bg-[#D7FF00]/12">
                                            <BookOpen size={34} color="#D7FF00" />
                                        </View>
                                        <Text className="text-center text-[16px] font-semibold text-[#F2F5EE]">
                                            {isAdmin ? 'No books yet' : 'The library is being prepared'}
                                        </Text>
                                        <Text className="mt-2 text-center text-[12.5px] leading-5 text-[#8FA396]">
                                            {isAdmin
                                                ? 'Upload your first PDF and it will appear here for everyone.'
                                                : 'Books uploaded by the ministry will appear here.'}
                                        </Text>
                                        {isAdmin ? (
                                            <PressableScale
                                                onPress={() => setShowUploadSheet(true)}
                                                haptic="medium"
                                                accessibilityRole="button"
                                                accessibilityLabel="Upload your first book"
                                                className="mt-5 flex-row items-center rounded-full bg-[#D7FF00] px-5 py-3"
                                            >
                                                <Upload size={16} color="#143703" />
                                                <Text className="ml-2 text-[13px] font-semibold text-[#143703]">
                                                    Upload your first book
                                                </Text>
                                            </PressableScale>
                                        ) : null}
                                    </View>
                                ) : (
                                    <ScrollView
                                        showsVerticalScrollIndicator={false}
                                        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
                                        refreshControl={
                                            <RefreshControl
                                                refreshing={booksQuery.isRefetching}
                                                onRefresh={() => booksQuery.refetch()}
                                                tintColor="#D7FF00"
                                            />
                                        }
                                    >
                                        {books.map((book) => (
                                            <BookRow key={book.id} book={book} onPress={handleOpenBook} />
                                        ))}
                                    </ScrollView>
                                )}
                            </>
                        ) : null}
                    </View>
                </View>

                {/* Disclaimer Modal for members */}
                <Modal
                    visible={showDisclaimer}
                    transparent
                    animationType="fade"
                    onRequestClose={handleAcceptDisclaimer}
                    statusBarTranslucent
                >
                    <View className="flex-1 items-center justify-center px-6">
                        <View className="w-full max-w-[340px] rounded-[24px] border border-[#D7FF00]/20 bg-[#0E2B08] px-6 py-8">
                            <View className="h-[64px] w-[64px] items-center justify-center rounded-full bg-[#D7FF00]/15 mx-auto mb-5">
                                <MaterialCommunityIcons
                                    name="information-outline"
                                    size={32}
                                    color="#D7FF00"
                                />
                            </View>

                            <Text className="text-[18px] font-bold text-[#F4F5F0] text-center mb-3">
                                Feature In Progress
                            </Text>

                            <Text className="text-[13px] leading-6 text-[#B7C0BC] text-center mb-6">
                                The recordings feature is still under development. Some recordings may not play correctly or may have limited functionality. If you would like to test it out, feel free to proceed.
                            </Text>

                            <PressableScale
                                onPress={handleAcceptDisclaimer}
                                haptic="medium"
                                accessibilityRole="button"
                                accessibilityLabel="Continue to test recordings"
                                className="items-center rounded-[16px] bg-[#D7FF00] px-4 py-3.5"
                            >
                                <Text className="text-[14px] font-semibold text-[#143703]">
                                    Continue to Test
                                </Text>
                            </PressableScale>
                        </View>
                    </View>
                </Modal>

                {section === 'bible' ? (
                    <BibleReader
                        visible
                        onClose={handleCloseBible}
                        bookId={bibleBookId}
                        chapter={bibleChapter}
                        onNavigate={(nextBookId, nextChapter) => {
                            setBibleBookId(nextBookId)
                            setBibleChapter(nextChapter)
                        }}
                        translation={bibleTranslation}
                        onTranslationChange={setBibleTranslation}
                        isHost={false}
                    />
                ) : null}

                {openBook && (
                    <Modal visible onRequestClose={handleCloseBook} animationType="slide" statusBarTranslucent>
                        <View className="flex-1 bg-menorah-bg" style={{ paddingTop: insets.top }}>
                            <View className="flex-row items-center justify-between px-4 py-3">
                                <Text className="mr-3 flex-1 text-[15px] font-semibold text-white" numberOfLines={1}>
                                    {openBook.name}
                                </Text>
                                <PressableScale
                                    onPress={handleCloseBook}
                                    haptic="light"
                                    accessibilityRole="button"
                                    accessibilityLabel="Close book"
                                    className="h-9 w-9 items-center justify-center rounded-full bg-white/10"
                                >
                                    <MaterialCommunityIcons name="close" size={20} color="#D7FF00" />
                                </PressableScale>
                            </View>

                            <View className="flex-1 px-3 pb-4">
                                {pdfError ? (
                                    <View className="flex-1 items-center justify-center px-6">
                                        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-[#F3523C]/12">
                                            <AlertCircle size={28} color="#FF8A7A" />
                                        </View>
                                        <Text className="text-center text-[14px] font-semibold text-[#F2F5EE]">
                                            Could not open this book
                                        </Text>
                                        <Text className="mt-2 text-center text-[12.5px] leading-5 text-[#8FA396]">
                                            {pdfError}
                                        </Text>
                                        <PressableScale
                                            onPress={handleRetryBook}
                                            haptic="medium"
                                            accessibilityRole="button"
                                            accessibilityLabel="Retry opening the book"
                                            className="mt-5 rounded-full bg-[#D7FF00] px-5 py-2.5"
                                        >
                                            <Text className="text-[12.5px] font-semibold text-[#143703]">Try again</Text>
                                        </PressableScale>
                                    </View>
                                ) : pdfUrl ? (
                                    <PdfView
                                        source={bookPdfSource(pdfUrl, openBook)}
                                        style={{ flex: 1, width: '100%' }}
                                        onError={() => setPdfError('The PDF could not be rendered.')}
                                    />
                                ) : (
                                    <View className="flex-1 items-center justify-center">
                                        <ActivityIndicator size="large" color="#D7FF00" />
                                        <Text className="mt-3 text-[12.5px] text-[#8FA396]">Preparing book…</Text>
                                    </View>
                                )}
                            </View>
                        </View>
                    </Modal>
                )}

                <UploadBookSheet
                    visible={showUploadSheet}
                    onClose={() => setShowUploadSheet(false)}
                    onUploaded={handleBookUploaded}
                />

                {showMiniPlayer && currentRecording ? (
                    <MiniPlayerBar
                        recording={currentRecording}
                        isPlaying={isPlaying}
                        progress={activeProgress}
                        bottom={miniPlayerBottom}
                        onExpand={handleExpandPlayer}
                        onToggle={handleToggle}
                        onStop={handleStop}
                    />
                ) : null}

                {currentRecording && (
                    <RecordingPlayerScreen
                        visible={playerVisible}
                        recording={currentRecording}
                        recordings={playerQueue}
                        currentIndex={currentIndex ?? 0}
                        isPlaying={isPlaying}
                        currentTime={currentTime}
                        duration={trustedDuration}
                        isLoaded={isLoaded}
                        playbackRate={playbackRate}
                        onClose={handleClosePlayer}
                        onToggle={handleToggle}
                        onSeek={seekTo}
                        onSetPlaybackRate={setPlaybackRate}
                        onNext={playNext}
                        onPrevious={playPrevious}
                        onStop={handleStop}
                    />
                )}
            </SafeAreaView>
        </LinearGradient>
    )
}
