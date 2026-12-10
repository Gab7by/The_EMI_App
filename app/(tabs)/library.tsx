import BookRow from '@/components/library/book-row'
import { BookReader } from '@/components/library/book-reader'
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
import { deleteBook, getBooks } from '@/lib/books'
import { removeReadingPosition } from '@/lib/book-reading-position'
import { useJoinMenorah } from '@/lib/join-menorah'
import {
    DEFAULT_LIBRARY_SECTION,
    sectionToRestoreAfterBibleClose,
    type LibrarySection,
} from '@/lib/library-sections'
import { playbackProgress, resolveTrustedDuration } from '@/lib/recording-playback'
import { canUseSermonPlayer } from '@/lib/recording-access'
import { deleteRecording, getRecordings, searchRecordings, toggleRecordingPublish } from '@/lib/recording'
import { useAuthStore } from '@/store/authStore'
import { arrangeRecordingParts } from '@/lib/recording-parts'
import type { Book } from '@/types/book-types'
import type { Recording } from '@/types/podcast-types'
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { AlertCircle, BookOpen, Plus, Upload } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Platform, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

const USER_PAGE_SIZE = 15
const ADMIN_PAGE_SIZE = 20

/** Stable empty array so an empty search result does not recompute the list. */
const EMPTY_RECORDINGS: Recording[] = []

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

    const [section, setSection] = useState<LibrarySection>(DEFAULT_LIBRARY_SECTION)
    const [previousSection, setPreviousSection] = useState<LibrarySection>(DEFAULT_LIBRARY_SECTION)
    const [searchQuery, setSearchQuery] = useState('')
    const [debouncedSearch, setDebouncedSearch] = useState('')
    const searchPageSize = isAdmin ? ADMIN_PAGE_SIZE : USER_PAGE_SIZE

    const [bibleBookId, setBibleBookId] = useState<string | null>(null)
    const [bibleChapter, setBibleChapter] = useState<number | null>(null)
    const [bibleTranslation, setBibleTranslation] = useState<BibleTranslationId>(DEFAULT_BIBLE_TRANSLATION)

    const [playerVisible, setPlayerVisible] = useState(false)
    const [visibleCount, setVisibleCount] = useState(isAdmin ? ADMIN_PAGE_SIZE : USER_PAGE_SIZE)
    const [isLoadingMore, setIsLoadingMore] = useState(false)

    const [showUploadSheet, setShowUploadSheet] = useState(false)
    const [openBookId, setOpenBookId] = useState<string | null>(null)

    const isGuest = useAuthStore((state) => state.authStatus === 'guest')
    const canPlaySermons = useAuthStore((state) =>
        canUseSermonPlayer(state.authStatus)
    )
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

    // Server-side search: debounce typing so the database is not queried on
    // every keystroke. The RPC pages by *session* (not row) and returns every
    // part of each match, so parts stay together and search can walk past the
    // loaded browse page without splitting a rotated sermon.
    useEffect(() => {
        const term = searchQuery.trim()
        if (!term) {
            setDebouncedSearch('')
            return
        }
        const timer = setTimeout(() => setDebouncedSearch(term), 350)
        return () => clearTimeout(timer)
    }, [searchQuery])

    const isSearching = debouncedSearch.length > 0
    const searchResultsQuery = useInfiniteQuery({
        queryKey: ['recordings', 'search', debouncedSearch],
        queryFn: ({ pageParam }) => searchRecordings(debouncedSearch, searchPageSize, pageParam),
        initialPageParam: 0,
        getNextPageParam: (lastPage, allPages) => {
            if (lastPage.length === 0) return undefined
            // The RPC offset counts matching sessions, and every session's
            // parts come back together, so the distinct sessions loaded so far
            // is exactly the offset of the next window.
            return new Set(allPages.flat().map((recording) => recording.podcast_id)).size
        },
        enabled: isSearching,
        staleTime: 60 * 1000,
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
        currentRecording,
    } = useRecordingPlayer()

    // `currentRecording` comes from the root provider, which owns the single
    // sermon player. It tracks taps, Next/Previous, and auto-advance, and is
    // cleared on Stop; this screen only decides whether the full player or the
    // mini bar is visible.

    // Search results come from the database and are already scoped by RLS;
    // browsing still uses the paged list. Both go through the part arranger so
    // a multi-part session stays adjacent and labelled either way.
    const searchResults = useMemo(
        () => searchResultsQuery.data?.pages.flat() ?? EMPTY_RECORDINGS,
        [searchResultsQuery.data]
    )
    const activeRecordings = isSearching ? searchResults : recordings
    const filteredRecordings = useMemo(
        () =>
            arrangeRecordingParts(activeRecordings).map((part) => ({
                ...part.recording,
                display_part: part.partNumber,
                part_count: part.partCount,
            })),
        [activeRecordings]
    )

    const listLoading = isSearching ? searchResultsQuery.isLoading : isLoading
    const listError = isSearching ? searchResultsQuery.isError : isRecordingsError
    const retryList = () => {
        if (isSearching) void searchResultsQuery.refetch()
        else void refetch()
    }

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
        // Guests browse the library but cannot play a sermon; offer the join
        // prompt instead of opening a player that will refuse to load.
        if (!canPlaySermons) {
            joinListener()
            return
        }

        setPlayerVisible(true)
        setRecordings(filteredRecordings)
        await loadRecording(recording, index)
    }, [canPlaySermons, filteredRecordings, joinListener, loadRecording, setRecordings])

    const handleToggle = useCallback(() => {
        togglePlayPause()
    }, [togglePlayPause])

    const handleStop = useCallback(() => {
        stop()
        setPlayerVisible(false)
    }, [stop])

    const handleClosePlayer = useCallback(() => {
        setPlayerVisible(false)
    }, [])

    const handleExpandPlayer = useCallback(() => {
        setPlayerVisible(true)
    }, [])

    const handleOpenBook = useCallback((book: Book) => {
        if (isGuest) {
            joinListener()
            return
        }
        setOpenBookId(book.id)
    }, [isGuest, joinListener])

    const handleCloseBook = useCallback(() => {
        setOpenBookId(null)
    }, [])

    const handleBookUploaded = useCallback((book: Book) => {
        queryClient.setQueryData<Book[]>(['books'], (old = []) => [
            book,
            ...old.filter((item) => item.id !== book.id),
        ])
        queryClient.invalidateQueries({ queryKey: ['books'] })
    }, [queryClient])

    const handleDeleteBook = useCallback((book: Book) => {
        Alert.alert(
            'Delete book?',
            `This removes “${book.name}” and its PDF for everyone. This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        if (!(await deleteBook(book))) {
                            Alert.alert(
                                'Could not delete book',
                                'Check the admin delete policy and try again.'
                            )
                            return
                        }

                        if (openBookId === book.id) setOpenBookId(null)
                        void removeReadingPosition(book.id)
                        queryClient.setQueryData<Book[]>(['books'], (old = []) =>
                            old.filter((item) => item.id !== book.id)
                        )
                        queryClient.invalidateQueries({ queryKey: ['books'] })
                    },
                },
            ]
        )
    }, [openBookId, queryClient])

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

    const fetchNextSearchPage = searchResultsQuery.fetchNextPage

    const handleLoadMore = useCallback(async () => {
        if (isLoadingMore) return
        setIsLoadingMore(true)
        try {
            const pageSize = isAdmin ? ADMIN_PAGE_SIZE : USER_PAGE_SIZE

            if (isSearching) {
                // Infinite-query paging: the next window starts at the number
                // of matching sessions already loaded, so a session is never
                // split or duplicated.
                await fetchNextSearchPage()
                return
            }

            const nextCount = visibleCount + pageSize
            const more = await getRecordings(isAdmin, pageSize, visibleCount)
            if (more.length > 0) {
                setVisibleCount(nextCount)
                queryClient.setQueryData(
                    ['recordings', isAdmin ? 'admin' : 'member'],
                    (old: Recording[] = []) => [...old, ...more]
                )
            }
        } catch (error) {
            console.error('[handleLoadMore] Failed to load more recordings:', error)
        } finally {
            setIsLoadingMore(false)
        }
    }, [
        isAdmin,
        isSearching,
        fetchNextSearchPage,
        isLoadingMore,
        queryClient,
        visibleCount,
    ])

    const hasMore = isSearching
        ? searchResultsQuery.hasNextPage
        : filteredRecordings.length >= visibleCount
    // While a new row is loading, the native player status still belongs to the
    // previous recording (Android keeps reporting its position/duration until
    // replace() lands). Treating that as the new track's status is what
    // produced "555 of 120" and a thumb that jumped on switch. The duration
    // itself may still come from the new recording's database row; only the
    // native fallback is withheld.
    const isSwitching = loadingId !== null
    // The database value wins; otherwise Android's player duration is trusted
    // (ExoPlayer parses Ogg correctly) and iOS only for Apple-native formats.
    // Unknown resolves to null, which the player renders as —:— and disables
    // scrubbing. The list rows still read duration_seconds directly.
    const trustedDuration = resolveTrustedDuration(
        currentRecording,
        isSwitching ? null : duration,
        Platform.OS
    )
    const playbackTime = isSwitching ? 0 : currentTime
    const activeProgress = playbackProgress(playbackTime, trustedDuration)
    // Identity, not queue index: the provider's queue is frozen at tap time,
    // so comparing indices against the current (possibly filtered) list
    // highlighted a different row after a search/refetch.
    const playingId = currentRecording?.id ?? null
    const showMiniPlayer = canPlaySermons && !!currentRecording && !playerVisible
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
                                    {!listLoading && !listError ? (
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
                                    {searchQuery.trim() &&
                                    (searchResultsQuery.isFetching ||
                                        searchQuery.trim() !== debouncedSearch) ? (
                                        <ActivityIndicator
                                            size="small"
                                            color="#8FA396"
                                            style={{ marginRight: 6 }}
                                        />
                                    ) : null}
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

                                {listLoading ? (
                                    <View className="flex-1 items-center justify-center gap-3">
                                        <ActivityIndicator size="small" color="#D7FF00" />
                                        <Text className="text-[13px] text-[#8FA396]">Loading recordings...</Text>
                                    </View>
                                ) : listError ? (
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
                                            onPress={retryList}
                                            haptic="medium"
                                            accessibilityRole="button"
                                            accessibilityLabel="Retry loading sermons"
                                            className="mt-5 rounded-full bg-[#D7FF00] px-5 py-2.5"
                                        >
                                            <Text className="text-[12.5px] font-semibold text-[#143703]">Try again</Text>
                                        </PressableScale>
                                    </View>
                                ) : filteredRecordings.length === 0 ? (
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
                                                refreshing={isSearching ? searchResultsQuery.isFetching : isRefetching}
                                                onRefresh={retryList}
                                                tintColor="#D7FF00"
                                            />
                                        }
                                    >
                                        {filteredRecordings.map((recording, index) => (
                                            <RecordingItem
                                                key={recording.id}
                                                recording={recording}
                                                index={index}
                                                isActive={playingId === recording.id}
                                                isPlaying={playingId === recording.id && isPlaying}
                                                isLoading={loadingId === recording.id}
                                                isAdmin={isAdmin}
                                                progress={playingId === recording.id ? activeProgress : undefined}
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
                                            <BookRow key={book.id} book={book} onPress={handleOpenBook} onDelete={isAdmin ? handleDeleteBook : undefined} />
                                        ))}
                                    </ScrollView>
                                )}
                            </>
                        ) : null}
                    </View>
                </View>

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

                {openBook ? (
                    <BookReader
                        key={openBook.id}
                        book={openBook}
                        onClose={handleCloseBook}
                    />
                ) : null}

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

                {canPlaySermons && currentRecording && (
                    <RecordingPlayerScreen
                        visible={playerVisible}
                        recording={currentRecording}
                        recordings={playerQueue}
                        currentIndex={currentIndex ?? 0}
                        isPlaying={isPlaying}
                        currentTime={playbackTime}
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
