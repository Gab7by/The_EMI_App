import MiniPlayerBar from '@/components/recording/MiniPlayerBar'
import RecordingItem from '@/components/recording/RecordingItem'
import RecordingPlayerScreen from '@/components/recording/RecordingPlayerScreen'
import { getBooks, getBookSignedUrl, formatBytes, uploadBook } from '@/lib/books'
import { formatRecordingDate } from '@/lib/formatters'
import { useJoinMenorah } from '@/lib/join-menorah'
import type { Book } from '@/types/book-types'
import { getDocumentAsync } from 'expo-document-picker'
import { File } from 'expo-file-system'
import { PdfView } from 'react-native-pdf-jsi'
import { BibleReader } from '@/components/podcast/bibleReader'
import { DEFAULT_BIBLE_TRANSLATION, type BibleTranslationId } from '@/lib/bible'
import { getTabBarBottomOffset, TAB_BAR_HEIGHT } from '@/constants/tabs'
import { useRecordingPlayer } from '@/hooks/useRecordingPlayer'
import { playbackProgress, resolveTrustedDuration } from '@/lib/recording-playback'
import { deleteRecording, getRecordings, toggleRecordingPublish } from '@/lib/recording'
import { useAuthStore } from '@/store/authStore'
import type { Recording } from '@/types/podcast-types'
// playlist filters removed per request; search-only
import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { LinearGradient } from 'expo-linear-gradient'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Alert, Modal, Platform, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'

type LibraryView = 'sermons' | 'bible' | 'books'

const USER_PAGE_SIZE = 15
const ADMIN_PAGE_SIZE = 20

export default function LibraryScreen() {
    const profile = useAuthStore((state) => state.profile)
    const isAdmin = profile?.role === 'admin'
    const insets = useSafeAreaInsets()
    const queryClient = useQueryClient()
    const [showDisclaimer, setShowDisclaimer] = useState(!isAdmin)
    const [searchQuery, setSearchQuery] = useState('')
    const [bibleBookId, setBibleBookId] = useState<string | null>(null)
    const [bibleChapter, setBibleChapter] = useState<number | null>(null)
    const [bibleTranslation, setBibleTranslation] = useState<BibleTranslationId>(DEFAULT_BIBLE_TRANSLATION)
    const [playerVisible, setPlayerVisible] = useState(false)
    const [activeRecording, setActiveRecording] = useState<Recording | null>(null)
    const [visibleCount, setVisibleCount] = useState(isAdmin ? ADMIN_PAGE_SIZE : USER_PAGE_SIZE)
    const [isLoadingMore, setIsLoadingMore] = useState(false)
    const [view, setView] = useState<LibraryView>('sermons')
    const [showUploadModal, setShowUploadModal] = useState(false)
    const [uploadName, setUploadName] = useState('')
    const [uploadingFile, setUploadingFile] = useState<File | null>(null)
    const [isUploading, setIsUploading] = useState(false)
    const [openBookId, setOpenBookId] = useState<string | null>(null)
    const [pdfUrl, setPdfUrl] = useState<string | null>(null)

    const isGuest = useAuthStore((state) => state.authStatus === 'guest')
    const joinListener = useJoinMenorah()
    const booksQuery = useQuery({
        queryKey: ['books'],
        queryFn: getBooks,
        staleTime: 5 * 60 * 1000,
    })
    const books = booksQuery.data ?? []
    const openBook = books.find((book) => book.id === openBookId) ?? null

    const { data: recordings = [], isLoading, refetch, isRefetching } = useQuery({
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

    const handleOpenBook = useCallback((book: Book) => {
        if (isGuest) {
            joinListener()
            return
        }
        setOpenBookId(book.id)
        setPdfUrl(null)
        const load = async () => {
            const url = await getBookSignedUrl(book.storage_path)
            if (url) setPdfUrl(url)
        }
        void load()
    }, [isGuest, joinListener])

    const handleCloseBook = useCallback(() => {
        setOpenBookId(null)
        setPdfUrl(null)
    }, [])

    const handlePickBook = useCallback(async () => {
        const result = await getDocumentAsync({ type: 'application/pdf' })
        if (result.canceled || result.assets.length === 0) return
        const asset = result.assets[0]
        setUploadName(asset.name || asset.uri.split('/').pop() || 'Book')
        setUploadingFile(new File(asset.uri))
    }, [])

    const handleUploadBook = useCallback(async () => {
        if (!uploadingFile || isUploading) return
        setIsUploading(true)
        const name = (uploadName || uploadingFile.name || 'Book').trim()
        const book = await uploadBook({ name, file: uploadingFile })
        setIsUploading(false)
        if (book) {
            queryClient.setQueryData(['books'], (old: Book[] = []) => [book, ...old])
            queryClient.invalidateQueries({ queryKey: ['books'] })
            setShowUploadModal(false)
            setUploadingFile(null)
            setUploadName('')
            Alert.alert('Uploaded', `'${book.name}' is now in the Library.`, [{ text: 'OK' }])
        } else {
            Alert.alert('Upload failed', 'The book could not be uploaded. Please try again.', [{ text: 'OK' }])
        }
    }, [isUploading, uploadingFile, uploadName, queryClient])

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
                    {/* Header */}
                    <View className="mb-5 flex-row items-center justify-between">
                        <View className="gap-1">
                            <Text className="text-[24px] font-bold text-white">
                                Library
                            </Text>
                            <Text className="text-[12.5px] text-[#8FA396]">
                                Sermons, books, and teachings
                            </Text>
                        </View>

                        <View className="flex-row items-center gap-3">
                            <View className="h-11 w-11 items-center justify-center rounded-full bg-white/[0.06]">
                                <MaterialCommunityIcons name="book-music-outline" size={20} color="#D7FF00" />
                            </View>
                        </View>
                    </View>

                    <View className="mb-4 flex-row items-center justify-between">
                        <View className="flex-row items-center gap-3">
                            <Text className="text-[15px] font-bold text-[#D7FF00]">
                                Sermons
                            </Text>
                            <View className="flex-row gap-1 rounded-full border border-white/10 px-1.5 py-1">
                                {(['sermons', 'bible', 'books'] as const).map((v) => (
                                    <Pressable
                                        key={v}
                                        onPress={() => setView(v)}
                                        accessibilityRole="button"
                                        accessibilityLabel={v === 'sermons' ? 'Show Sermons' : v === 'bible' ? 'Show Bible' : 'Show Books'}
                                        className={`rounded-full px-3 py-1 ${view === v ? 'bg-[#D7FF00] text-[#0B1F0E]' : 'text-[#8FA396]'}`}
                                    >
                                        <Text className="text-[12px] font-semibold">
                                            {v === 'sermons' ? 'Sermons' : v === 'bible' ? 'Bible' : 'Books'}
                                        </Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>
                        {!isLoading && filteredRecordings.length > 0 ? (
                            <Text className="text-[11px] text-[#8FA396]">
                                {filteredRecordings.length} {filteredRecordings.length === 1 ? 'recording' : 'recordings'}
                            </Text>
                        ) : null}
                    </View>

                    <View className="mb-5 flex-row items-center rounded-[16px] border border-white/10 bg-white/[0.06] px-3.5">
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
                            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
                                <MaterialCommunityIcons name="close-circle" size={18} color="#8FA396" />
                            </Pressable>
                        ) : null}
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

                                <Pressable
                                    onPress={handleAcceptDisclaimer}
                                    className="items-center rounded-[16px] bg-[#D7FF00] px-4 py-3.5"
                                >
                                    <Text className="text-[14px] font-semibold text-[#143703]">
                                        Continue to Test
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    </Modal>

                    {view === 'bible' ? (
                        <BibleReader
                            visible={view === 'bible'}
                            onClose={() => setView('sermons')}
                            bookId={bibleBookId}
                            chapter={bibleChapter}
                            onNavigate={(bookId, chapter) => {
                                setBibleBookId(bookId)
                                setBibleChapter(chapter)
                            }}
                            translation={bibleTranslation}
                            onTranslationChange={setBibleTranslation}
                            isHost={false}
                        />
                    ) : view === 'books' ? (
                        <>
                            <View className="mb-3 flex-row items-center justify-between">
                                <Text className="text-[15px] font-bold text-[#D7FF00]">Books</Text>
                                {isAdmin && (
                                    <Pressable
                                        onPress={() => setShowUploadModal(true)}
                                        accessibilityRole="button"
                                        accessibilityLabel="Upload a book"
                                        className="rounded-full bg-[#D7FF00] px-3.5 py-1.5"
                                    >
                                        <Text className="text-[12px] font-semibold text-[#0B1F0E]">Upload Book</Text>
                                    </Pressable>
                                )}
                            </View>
                            {booksQuery.isLoading ? (
                                <View className="flex-1 items-center justify-center gap-3">
                                    <ActivityIndicator size="small" color="#D7FF00" />
                                </View>
                            ) : books.length === 0 ? (
                                <View className="flex-1 items-center justify-center px-8">
                                    <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-white/[0.06] mx-auto">
                                        <MaterialCommunityIcons name="book-multiple-outline" size={28} color="#8FA396" />
                                    </View>
                                    <Text className="text-center text-[14px] font-semibold text-[#F2F5EE]">No books yet</Text>
                                    <Text className="mt-1.5 text-center text-[12.5px] text-[#8FA396]">Books appear here when admins upload them.</Text>
                                </View>
                            ) : (
                                <ScrollView showsVerticalScrollIndicator={false}>
                                    {books.map((book) => (
                                        <Pressable
                                            key={book.id}
                                            onPress={() => handleOpenBook(book)}
                                            accessibilityRole="button"
                                            className="mb-2 rounded-xl bg-white/[0.06] px-3.5 py-3"
                                        >
                                            <Text className="text-white font-medium" numberOfLines={2}>{book.name}</Text>
                                            <Text className="mt-1 text-[11px] text-[#8FA396]">
                                                {formatRecordingDate(book.created_at)} · {formatBytes(book.size_bytes)}
                                            </Text>
                                        </Pressable>
                                    ))}
                                    <Text className="mt-4 pb-2 text-center text-[11px] text-[#8FA396]">
                                        {books.length} {books.length === 1 ? 'book' : 'books'}
                                    </Text>
                                </ScrollView>
                            )}
                        </>
                    ) : (
                    <>
                    {isLoading ? (
                        <View className="flex-1 items-center justify-center gap-3">
                            <ActivityIndicator size="small" color="#D7FF00" />
                            <Text className="text-[13px] text-[#8FA396]">Loading recordings...</Text>
                        </View>
                    ) : visibleRecordings.length === 0 ? (
                        <View className="flex-1 items-center justify-center px-8">
                            <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-white/[0.06] mx-auto">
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
                                <Pressable
                                    onPress={handleLoadMore}
                                    disabled={isLoadingMore}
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
                                </Pressable>
                            )}
                        </ScrollView>
                    )}
                        </>
                    )}
                </View>

                {openBook && (
                    <Modal visible onRequestClose={handleCloseBook} animationType="slide" statusBarTranslucent>
                        <View className="flex-1 bg-menorah-bg px-3 py-6">
                            <View className="flex-row items-center justify-between">
                                <Text className="text-[15px] font-semibold text-white">{openBook.name}</Text>
                                <Pressable onPress={handleCloseBook} hitSlop={8} accessibilityLabel="Close book">
                                    <MaterialCommunityIcons name="close" size={26} color="#D7FF00" />
                                </Pressable>
                            </View>
                            <View className="flex-1 items-center justify-center">
                                {pdfUrl ? (
                                    <PdfView
                                        source={{ uri: pdfUrl, cache: true }}
                                        style={{ flex: 1, width: '100%' }}
                                        onError={() => Alert.alert('PDF error', 'The book could not be opened.', [{ text: 'OK' }])}
                                    />
                                ) : (
                                    <ActivityIndicator size="large" color="#D7FF00" />
                                )}
                            </View>
                        </View>
                    </Modal>
                )}

                {showUploadModal && (
                    <Modal
                        visible
                        transparent
                        animationType="fade"
                        onRequestClose={() => { setShowUploadModal(false); setUploadingFile(null) }}
                        statusBarTranslucent
                    >
                        <View className="flex-1 items-center justify-center px-6">
                            <View className="w-full max-w-[340px] rounded-[24px] border border-[#D7FF00]/20 bg-[#0E2B08] px-6 py-8">
                                <View className="h-[64px] w-[64px] items-center justify-center rounded-full bg-[#D7FF00]/15 mx-auto mb-5">
                                    <MaterialCommunityIcons name="upload-outline" size={32} color="#D7FF00" />
                                </View>
                                <Text className="text-[18px] font-bold text-[#F4F5F0] text-center mb-3">Upload Book</Text>
                                {uploadingFile ? (
                                    <Text className="text-[13px] text-white">{uploadingFile.name}</Text>
                                ) : (
                                    <Pressable
                                        onPress={handlePickBook}
                                        accessibilityRole="button"
                                        accessibilityLabel="Choose a PDF"
                                        className="items-center rounded-[16px] border border-dashed border-[#D7FF00]/35 px-4 py-3.5"
                                    >
                                        <MaterialCommunityIcons name="plus" size={18} color="#D7FF00" />
                                        <Text className="mt-1 text-[13px] font-semibold text-[#D7FF00]">Choose PDF</Text>
                                    </Pressable>
                                )}
                                <TextInput
                                    className="h-11 mt-4 rounded-[12px] border border-white/10 bg-white/[0.06] px-3 text-[13.5px] text-white"
                                    placeholder="Book name"
                                    placeholderTextColor="#6B7A70"
                                    value={uploadName}
                                    onChangeText={setUploadName}
                                    returnKeyType="done"
                                />
                                <Pressable
                                    onPress={handleUploadBook}
                                    disabled={!uploadingFile || isUploading}
                                    className={`mt-4 items-center rounded-[16px] px-4 py-3.5 ${uploadingFile ? 'bg-[#D7FF00]' : 'bg-white/10'}`}
                                >
                                    <Text className="text-[14px] font-semibold text-white">
                                        {isUploading ? 'Uploading…' : 'Upload'}
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    </Modal>
                )}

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
