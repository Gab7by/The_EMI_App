import { PressableScale } from '@/components/ui/pressable-scale'
import {
    clampPage,
    flushReadingPositions,
    getReadingPosition,
    removeReadingPosition,
    saveReadingPosition,
    type ReadingPosition,
} from '@/lib/book-reading-position'
import { getBookSignedUrl, invalidateBookSignedUrl } from '@/lib/books'
import type { Book } from '@/types/book-types'
import { List, X } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
    ActivityIndicator,
    AppState,
    Modal,
    Text,
    View,
} from 'react-native'
import {
    PdfCache,
    PdfView,
    type PdfLoadEvent,
    type PdfLoadProgress,
    type PdfPageChangeEvent,
    type PdfViewRef,
} from 'react-native-pdf-jsi'
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BookContentsSheet, type BookOutlineItem } from './book-contents-sheet'
import { BookJumpSheet } from './book-jump-sheet'

type BookReaderProps = {
    book: Book
    onClose: () => void
}

/** Timestamped and immutable, so one storage path is one PDF revision. */
const BOOK_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const CHROME_HIDE_DELAY_MS = 2500
const RESUME_HINT_MS = 2200

const bookPdfSource = (uri: string, book: Book) => ({
    uri,
    cache: 'persistent' as const,
    cacheKey: book.storage_path,
    maxAgeMs: BOOK_CACHE_MAX_AGE_MS,
})

const formatProgress = (progress: PdfLoadProgress | null): string => {
    if (!progress?.totalBytes) return 'Preparing book…'
    const percent = Math.min(
        100,
        Math.round((progress.loadedBytes / progress.totalBytes) * 100)
    )
    return `Downloading ${percent}%`
}

/**
 * The immersive book reader: one PDF page per horizontal swipe, with chrome
 * that floats over the page and fades away, plus device-local resume.
 */
export const BookReader = ({ book, onClose }: BookReaderProps) => {
    const insets = useSafeAreaInsets()

    const [pdfUrl, setPdfUrl] = useState<string | null>(null)
    const [pdfError, setPdfError] = useState<string | null>(null)
    const [loaded, setLoaded] = useState(false)
    const [progress, setProgress] = useState<PdfLoadProgress | null>(null)

    const [page, setPage] = useState(0)
    const [pageCount, setPageCount] = useState(0)
    const [outline, setOutline] = useState<BookOutlineItem[]>([])
    const [resumeHint, setResumeHint] = useState<number | null>(null)

    const [chromeVisible, setChromeVisible] = useState(true)
    const [activeSheet, setActiveSheet] = useState<'jump' | 'contents' | null>(null)

    const pdfRef = useRef<PdfViewRef>(null)
    const pageRef = useRef(0)
    const pageCountRef = useRef(0)
    const chromeRef = useRef(true)
    const savedPositionRef = useRef<ReadingPosition | null | undefined>(undefined)
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    const chromeOpacity = useSharedValue(1)

    const clearHideTimer = useCallback(() => {
        if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current)
            hideTimerRef.current = null
        }
    }, [])

    const setChrome = useCallback((visible: boolean) => {
        chromeRef.current = visible
        setChromeVisible(visible)
    }, [])

    const startHideTimer = useCallback(() => {
        clearHideTimer()
        hideTimerRef.current = setTimeout(() => {
            hideTimerRef.current = null
            setChrome(false)
        }, CHROME_HIDE_DELAY_MS)
    }, [clearHideTimer, setChrome])

    // Loading the document, including the resume lookup, so page 1 never
    // flashes before a saved position is applied.
    const loadPdf = useCallback(async () => {
        setPdfError(null)
        setPdfUrl(null)
        setLoaded(false)
        setProgress(null)

        try {
            if (savedPositionRef.current === undefined) {
                savedPositionRef.current = await getReadingPosition(book.id)
            }
            const url = await getBookSignedUrl(book.storage_path)
            setPdfUrl(url)
        } catch {
            setPdfError('Check your connection and try again.')
        }
    }, [book.id, book.storage_path])

    useEffect(() => {
        void loadPdf()
    }, [loadPdf])

    useEffect(() => {
        if (!loaded || pdfError || activeSheet) {
            clearHideTimer()
            setChrome(true)
            return
        }
        startHideTimer()
    }, [activeSheet, clearHideTimer, loaded, pdfError, setChrome, startHideTimer])

    useEffect(() => {
        chromeOpacity.value = withTiming(chromeVisible ? 1 : 0, { duration: 180 })
    }, [chromeOpacity, chromeVisible])

    useEffect(() => {
        const subscription = AppState.addEventListener('change', (state) => {
            if (state !== 'active') void flushReadingPositions()
        })
        return () => subscription.remove()
    }, [])

    useEffect(() => () => {
        clearHideTimer()
        if (hintTimerRef.current) clearTimeout(hintTimerRef.current)
        void flushReadingPositions()
    }, [clearHideTimer])

    const persistPage = useCallback(
        (nextPage: number) => {
            void saveReadingPosition(book.id, {
                page: nextPage,
                ...(pageCountRef.current > 0 ? { pageCount: pageCountRef.current } : {}),
                updatedAt: Date.now(),
            })
        },
        [book.id]
    )

    const handleLoad = useCallback(
        (event: PdfLoadEvent) => {
            setLoaded(true)
            setProgress(null)
            setPageCount(event.pageCount)
            pageCountRef.current = event.pageCount
            setOutline(event.outline ?? [])

            const saved = savedPositionRef.current
            const target = clampPage(saved?.page ?? 0, event.pageCount)
            setPage(target)
            pageRef.current = target

            if (target !== (saved?.page ?? 0)) {
                pdfRef.current?.goToPage(target, { animated: false })
                persistPage(target)
            }

            if (saved && target > 0) {
                setResumeHint(target)
                if (hintTimerRef.current) clearTimeout(hintTimerRef.current)
                hintTimerRef.current = setTimeout(() => {
                    hintTimerRef.current = null
                    setResumeHint(null)
                }, RESUME_HINT_MS)
            }
        },
        [persistPage]
    )

    const handlePageChange = useCallback(
        (event: PdfPageChangeEvent) => {
            setPage(event.page)
            pageRef.current = event.page
            persistPage(event.page)
            if (chromeRef.current) startHideTimer()
        },
        [persistPage, startHideTimer]
    )

    const handleProgress = useCallback((next: PdfLoadProgress) => {
        setProgress(next)
    }, [])

    const handleError = useCallback(() => {
        setPdfError('The PDF could not be rendered.')
    }, [])

    const handlePageTap = useCallback(() => {
        if (!loaded) return
        const next = !chromeRef.current
        setChrome(next)
        if (next) startHideTimer()
        else clearHideTimer()
    }, [clearHideTimer, loaded, setChrome, startHideTimer])

    const handleRetry = useCallback(() => {
        setPdfError(null)
        invalidateBookSignedUrl(book.storage_path)

        if (!pdfUrl) {
            void loadPdf()
            return
        }

        // A failed open can leave a partial stored copy behind. Drop it so the
        // retry really starts over instead of failing the same way again.
        const source = bookPdfSource(pdfUrl, book)
        void PdfCache.getEntry(source)
            .then((entry) => (entry ? PdfCache.remove(entry.key) : undefined))
            .catch(() => undefined)
            .finally(() => void loadPdf())
    }, [book, loadPdf, pdfUrl])

    const handleClose = useCallback(() => {
        clearHideTimer()
        void flushReadingPositions()
        onClose()
    }, [clearHideTimer, onClose])

    const openJump = useCallback(() => setActiveSheet('jump'), [])
    const openContents = useCallback(() => setActiveSheet('contents'), [])

    const goToPage = useCallback((nextPage: number) => {
        const target = clampPage(nextPage, pageCountRef.current)
        pdfRef.current?.goToPage(target)
        pageRef.current = target
        setPage(target)
        persistPage(target)
    }, [persistPage])

    const startOver = useCallback(() => {
        void removeReadingPosition(book.id)
        savedPositionRef.current = null
        setResumeHint(null)
        goToPage(0)
    }, [book.id, goToPage])

    const handleSheetClosed = useCallback(() => {
        setActiveSheet(null)
        if (loaded && !pdfError) startHideTimer()
    }, [loaded, pdfError, startHideTimer])

    const pdfSource = useMemo(
        () => (pdfUrl ? bookPdfSource(pdfUrl, book) : null),
        [book, pdfUrl]
    )

    const initialPage = clampPage(
        savedPositionRef.current?.page ?? 0,
        savedPositionRef.current?.pageCount
    )

    const chromeStyle = useAnimatedStyle(() => ({
        opacity: chromeOpacity.value,
    }))

    const hasOutline = outline.length > 0
    const isReady = loaded && !pdfError
    const pageLabel =
        pageCount > 0 ? `${page + 1} / ${pageCount}` : `${page + 1}`
    const percent = progress?.totalBytes
        ? Math.min(100, Math.round((progress.loadedBytes / progress.totalBytes) * 100))
        : null

    return (
        <Modal
            visible
            onRequestClose={handleClose}
            animationType="slide"
            statusBarTranslucent
        >
            <View className="flex-1" style={{ backgroundColor: '#071009' }}>
                {pdfSource && !pdfError ? (
                    <PdfView
                        ref={pdfRef}
                        source={pdfSource}
                        style={{ flex: 1 }}
                        horizontal
                        enablePaging
                        fitPolicy="page"
                        spacing={0}
                        initialPage={initialPage}
                        showsHorizontalScrollIndicator={false}
                        showsVerticalScrollIndicator={false}
                        renderActivityIndicator={() => null}
                        onLoad={handleLoad}
                        onPageChange={handlePageChange}
                        onLoadProgress={handleProgress}
                        onPageTap={handlePageTap}
                        onError={handleError}
                    />
                ) : null}

                {!loaded && !pdfError ? (
                    <View
                        className="absolute inset-0 items-center justify-center px-8"
                        pointerEvents="none"
                    >
                        <View className="w-full max-w-[300px] rounded-[20px] border border-white/10 bg-[#0B1F0E]/95 px-5 py-5">
                            <View className="flex-row items-center">
                                <ActivityIndicator size="small" color="#D7FF00" />
                                <Text className="ml-3 flex-1 text-[13.5px] font-semibold text-[#F4F5F0]">
                                    {formatProgress(progress)}
                                </Text>
                                {percent !== null ? (
                                    <Text className="ml-2 text-[12px] text-[#8FA396]">
                                        {percent}%
                                    </Text>
                                ) : null}
                            </View>
                            <View className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
                                <View
                                    className="h-full rounded-full bg-[#D7FF00]"
                                    style={{ width: `${percent ?? 8}%` }}
                                />
                            </View>
                        </View>
                    </View>
                ) : null}

                {pdfError ? (
                    <View className="flex-1 items-center justify-center px-6">
                        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full bg-[#F3523C]/15">
                            <Text className="text-[22px] font-bold text-[#FF8A7A]">!</Text>
                        </View>
                        <Text className="text-center text-[15px] font-semibold text-[#F2F5EE]">
                            Could not open this book
                        </Text>
                        <Text className="mt-2 text-center text-[12.5px] leading-5 text-[#8FA396]">
                            {pdfError}
                        </Text>
                        <PressableScale
                            onPress={handleRetry}
                            haptic="medium"
                            accessibilityRole="button"
                            accessibilityLabel="Retry opening the book"
                            className="mt-5 rounded-full bg-[#D7FF00] px-5 py-2.5"
                        >
                            <Text className="text-[12.5px] font-semibold text-[#143703]">
                                Try again
                            </Text>
                        </PressableScale>
                    </View>
                ) : null}

                {/* Floating chrome. Hidden chrome is neither touchable nor
                    announced, so the page stays fully usable underneath. */}
                <Animated.View
                    style={chromeStyle}
                    className="absolute inset-0"
                    pointerEvents={chromeVisible ? 'box-none' : 'none'}
                    accessibilityElementsHidden={!chromeVisible}
                    importantForAccessibility={chromeVisible ? 'auto' : 'no-hide-descendants'}
                >
                    <View
                        className="absolute left-0 right-0 top-0 flex-row items-center px-4"
                        style={{ paddingTop: insets.top + 8 }}
                        pointerEvents="box-none"
                    >
                        <PressableScale
                            onPress={handleClose}
                            haptic="light"
                            accessibilityRole="button"
                            accessibilityLabel="Close book"
                            className="h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-black/60"
                        >
                            <X size={19} color="#F4F5F0" />
                        </PressableScale>

                        <View
                            className="ml-2.5 min-w-0 flex-1 flex-row items-center rounded-full border border-white/10 bg-black/60 px-4 py-2.5"
                            pointerEvents="none"
                        >
                            <Text
                                className="flex-1 text-[13.5px] font-semibold text-[#F4F5F0]"
                                numberOfLines={1}
                            >
                                {book.name}
                            </Text>
                        </View>
                    </View>

                    {resumeHint !== null ? (
                        <Animated.View
                            entering={FadeIn.duration(180)}
                            exiting={FadeOut.duration(160)}
                            className="absolute left-0 right-0 items-center"
                            style={{ top: insets.top + 64 }}
                            pointerEvents="none"
                        >
                            <View className="rounded-full border border-[#D7FF00]/25 bg-[#0B1F0E]/95 px-3.5 py-1.5">
                                <Text className="text-[11.5px] font-medium text-[#D7FF00]">
                                    Resumed on page {resumeHint + 1}
                                </Text>
                            </View>
                        </Animated.View>
                    ) : null}

                    <View
                        className="absolute bottom-0 left-0 right-0 items-center"
                        style={{ paddingBottom: Math.max(insets.bottom, 12) + 6 }}
                        pointerEvents="box-none"
                    >
                        <View className="flex-row items-center rounded-full border border-white/10 bg-black/60 px-1 py-1">
                            {hasOutline && isReady ? (
                                <PressableScale
                                    onPress={openContents}
                                    haptic="light"
                                    accessibilityRole="button"
                                    accessibilityLabel="Open contents"
                                    className="h-9 w-9 items-center justify-center rounded-full"
                                >
                                    <List size={17} color="#D7FF00" />
                                </PressableScale>
                            ) : null}

                            <PressableScale
                                onPress={openJump}
                                haptic="light"
                                disabled={!isReady}
                                accessibilityRole="button"
                                accessibilityLabel={`Page ${page + 1} of ${pageCount || 1}. Open page jump`}
                                className="min-w-[86px] items-center justify-center rounded-full px-4 py-2"
                            >
                                <Text className="text-[12.5px] font-semibold text-[#F4F5F0] tabular-nums">
                                    {pageLabel}
                                </Text>
                            </PressableScale>
                        </View>
                    </View>
                </Animated.View>

                <BookJumpSheet
                    visible={activeSheet === 'jump'}
                    onClose={handleSheetClosed}
                    pageCount={pageCount}
                    currentPage={page}
                    onGoTo={goToPage}
                    onStartOver={startOver}
                />

                <BookContentsSheet
                    visible={activeSheet === 'contents'}
                    onClose={handleSheetClosed}
                    outline={outline}
                    onSelect={goToPage}
                />
            </View>
        </Modal>
    )
}
