// Two distinct local-storage tiers, deliberately kept separate:
//
// 1. The CACHE tier (cacheDirectory) - populated silently in the background
//    the first time a recording streams, so every subsequent play is
//    instant and works offline. The OS is free to reclaim this under
//    storage pressure; if it does, playback just falls back to streaming
//    again. Nothing the user sees or manages.
//
// 2. The DOWNLOAD tier (documentDirectory) - only ever written when the
//    user explicitly taps "Download". Permanent (survives app restarts,
//    not OS-reclaimable), user-visible, user-deletable, and shareable out
//    to the OS via expo-sharing so it can be saved to Files / opened in any
//    other app. A download always doubles as an instant local copy for our
//    own player too - getLocalPlaybackUri checks this tier first.
//
// Both tiers are written atomically: bytes go to `<name>.part`, the finished
// file is size-checked, and only then is it moved into place. Before this,
// an interrupted download (app killed, network dropped) left a truncated
// file at the *final* path, which every later play then treated as complete -
// the most plausible explanation for a ~3-hour recording reporting `55:04`.
//
// Uses the `expo-file-system/legacy` API specifically because it's the only
// one of the two file-system APIs this Expo SDK ships that exposes download
// progress (createDownloadResumable's callback) - the modern File API's
// downloadFileAsync has no progress hook, which matters for something the
// size of a full sermon recording.
import * as FileSystem from "expo-file-system/legacy"
import * as MediaLibrary from "expo-media-library"
import * as Sharing from "expo-sharing"
import { Recording } from "@/types/podcast-types"
import { getRecordingSignedUrl } from "./recording"

// v2: every file cached by the pre-atomic code was possibly truncated and is
// indistinguishable from a good one, so the whole directory is abandoned
// rather than trusted. The OS reclaims the old `sermon-cache/` on its own;
// nothing user-visible lives there. Downloads are deliberately NOT bumped -
// those are user data and are only written atomically from now on.
const CACHE_DIR = `${FileSystem.cacheDirectory}sermon-cache-v2/`
const DOWNLOAD_DIR = `${FileSystem.documentDirectory}sermon-downloads/`

/** Suffix for an in-flight download. Never returned by getLocalPlaybackUri. */
const PART_SUFFIX = ".part"

const ensureDir = async (dir: string) => {
    const info = await FileSystem.getInfoAsync(dir)
    if (!info.exists) {
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true })
    }
}

const getExtension = (filePath: string) => {
    const match = filePath.match(/\.([a-zA-Z0-9]+)$/)
    return match ? `.${match[1]}` : ".m4a"
}

const MIME_TYPES: Record<string, string> = {
    ".mp3": "audio/mpeg",
    ".m4a": "audio/mp4",
    ".aac": "audio/aac",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
}

const getMimeType = (filePath: string): string => MIME_TYPES[getExtension(filePath)] ?? "audio/mp4"

const cachePathFor = (recording: Recording) => `${CACHE_DIR}${recording.id}${getExtension(recording.file_path)}`
const downloadPathFor = (recording: Recording) => `${DOWNLOAD_DIR}${recording.id}${getExtension(recording.file_path)}`

/**
 * Reads `Content-Length` from a download response. Header names are
 * case-insensitive and the header is legitimately absent on chunked
 * responses, so `null` means "size unknown", not "size zero".
 */
export const parseContentLength = (
    headers?: Record<string, string> | null
): number | null => {
    if (!headers) return null

    const key = Object.keys(headers).find((name) => name.toLowerCase() === "content-length")
    if (!key) return null

    const value = Number(headers[key])
    return Number.isFinite(value) && value > 0 ? value : null
}

/**
 * True when the bytes on disk are a plausible complete file.
 *
 * `expectedBytes` is only enforced when the server actually told us a size -
 * a chunked response has none, and refusing to accept a non-empty file in
 * that case would break every download from such a server. Under-delivery is
 * the failure being caught; over-delivery is tolerated so a proxy that
 * appends nothing of consequence cannot fail a good download.
 */
export const isCompleteDownload = (
    writtenBytes: number | null | undefined,
    expectedBytes: number | null | undefined
): boolean => {
    if (typeof writtenBytes !== "number" || !Number.isFinite(writtenBytes) || writtenBytes <= 0) {
        return false
    }
    if (typeof expectedBytes !== "number" || !Number.isFinite(expectedBytes) || expectedBytes <= 0) {
        return true
    }
    return writtenBytes >= expectedBytes
}

/** Size in bytes, or 0 when the file is missing/unreadable/a directory. */
const readFileSize = async (uri: string): Promise<number> => {
    try {
        const info = await FileSystem.getInfoAsync(uri)
        return info.exists && !info.isDirectory ? info.size : 0
    } catch {
        return 0
    }
}

const isPlayableLocalFile = async (uri: string): Promise<boolean> =>
    (await readFileSize(uri)) > 0

const removeFile = async (uri: string) => {
    try {
        await FileSystem.deleteAsync(uri, { idempotent: true })
    } catch {
        // Best effort: a file that will not delete must not break playback.
    }
}

/**
 * Promotes a finished `.part` file to its final name, but only if it looks
 * complete. A rejected file is deleted so the next attempt starts clean.
 */
const finalizeDownload = async (
    partPath: string,
    finalPath: string,
    expectedBytes: number | null
): Promise<void> => {
    const written = await readFileSize(partPath)
    if (!isCompleteDownload(written, expectedBytes)) {
        await removeFile(partPath)
        throw new Error("The download did not finish. Please try again.")
    }

    // moveAsync refuses to overwrite on some platforms, so clear the previous
    // copy first - a re-download replaces it, never merges with it.
    await removeFile(finalPath)
    await FileSystem.moveAsync({ from: partPath, to: finalPath })
}

/**
 * Returns a local file:// uri if this recording already has one (an
 * explicit download always wins over the transient cache), or null if it
 * still needs to be streamed from the network.
 *
 * Empty files and `.part` files are never returned: an interrupted download
 * must fall back to streaming rather than play a truncated recording.
 */
export const getLocalPlaybackUri = async (recording: Recording): Promise<string | null> => {
    const downloadPath = downloadPathFor(recording)
    if (await isPlayableLocalFile(downloadPath)) return downloadPath

    const cachePath = cachePathFor(recording)
    if (await isPlayableLocalFile(cachePath)) return cachePath

    return null
}

/**
 * Fire-and-forget: silently populates the replay cache after a recording
 * starts streaming for the first time. Never throws - a failed cache write
 * must never disrupt playback that's already working.
 */
export const cacheRecordingInBackground = (recording: Recording, remoteUrl: string): void => {
    void (async () => {
        try {
            if (await isPlayableLocalFile(downloadPathFor(recording))) return

            const finalPath = cachePathFor(recording)
            if (await isPlayableLocalFile(finalPath)) return

            await ensureDir(CACHE_DIR)
            const partPath = `${finalPath}${PART_SUFFIX}`
            // A leftover part from a killed attempt must never be resumed
            // into - it could already be the wrong bytes.
            await removeFile(partPath)

            const result = await FileSystem.downloadAsync(remoteUrl, partPath)
            if (result.status < 200 || result.status >= 300) {
                await removeFile(partPath)
                return
            }

            try {
                await finalizeDownload(partPath, finalPath, parseContentLength(result.headers))
            } catch (error) {
                console.warn("[recording-downloads] Discarded an incomplete cache file", error)
            }
        } catch (error) {
            console.warn("[recording-downloads] Background cache failed", error)
        }
    })()
}

export type DownloadProgress = { bytesWritten: number; bytesTotal: number }

export const isRecordingDownloaded = (recording: Recording): Promise<boolean> =>
    isPlayableLocalFile(downloadPathFor(recording))

/** Explicitly downloads a recording to the permanent tier, reporting progress. */
export const downloadRecording = async (
    recording: Recording,
    onProgress?: (progress: DownloadProgress) => void
): Promise<string> => {
    const signedUrl = await getRecordingSignedUrl(recording.file_path)
    if (!signedUrl) throw new Error("Could not get a download link for this recording.")

    await ensureDir(DOWNLOAD_DIR)
    const destination = downloadPathFor(recording)
    const partPath = `${destination}${PART_SUFFIX}`
    await removeFile(partPath)

    // The progress callback runs during the download, so the value is held in
    // an object rather than a `let` for TypeScript's flow analysis.
    const progressState: { expectedBytes: number | null } = { expectedBytes: null }

    const resumable = FileSystem.createDownloadResumable(
        signedUrl,
        partPath,
        {},
        (data) => {
            if (data.totalBytesExpectedToWrite > 0) {
                progressState.expectedBytes = data.totalBytesExpectedToWrite
                onProgress?.({
                    bytesWritten: data.totalBytesWritten,
                    bytesTotal: data.totalBytesExpectedToWrite,
                })
            }
        }
    )

    const result = await resumable.downloadAsync()
    if (!result) {
        await removeFile(partPath)
        throw new Error("Download did not complete.")
    }
    if (result.status < 200 || result.status >= 300) {
        await removeFile(partPath)
        throw new Error(`Download failed (${result.status}). Please try again.`)
    }

    // Prefer the size the progress callback saw; fall back to the response
    // header for downloads too fast to report progress.
    const expectedBytes = progressState.expectedBytes ?? parseContentLength(result.headers)
    await finalizeDownload(partPath, destination, expectedBytes)

    return destination
}

export const deleteDownloadedRecording = async (recording: Recording): Promise<void> => {
    const path = downloadPathFor(recording)
    await removeFile(`${path}${PART_SUFFIX}`)
    await removeFile(path)
}

/**
 * Hands the local file to the OS share sheet. On iOS this is genuinely how
 * you "save to Files" - "Save to Files" is one of the built-in actions in
 * the standard share sheet for a document-type file, and passing an
 * explicit UTI is what makes iOS reliably recognize it as one instead of
 * falling back to a generic, less-capable share entry. On Android there is
 * no equivalent "save to storage" system action to hand a file to - a share
 * intent there is genuinely only ever "send this to another app," which is
 * why saveRecordingToDeviceStorage below exists as a separate action.
 */
export const shareDownloadedRecording = async (recording: Recording): Promise<void> => {
    const path = downloadPathFor(recording)
    if (!(await isPlayableLocalFile(path))) {
        throw new Error("This recording has not been downloaded yet.")
    }
    if (!(await Sharing.isAvailableAsync())) {
        throw new Error("Sharing is not available on this device.")
    }
    await Sharing.shareAsync(path, {
        mimeType: getMimeType(recording.file_path),
        UTI: "public.audio",
        dialogTitle: recording.podcast_title ?? "Sermon recording",
    })
}

// Saving a downloaded recording somewhere the person can keep it has to work
// for the files this app actually produces: published sermons have a median
// size of ~147MB (largest ~167MB). expo-file-system has no streaming write
// into a Storage Access Framework content:// URI - copyAsync/moveAsync throw
// for content URIs, FileHandle/streams are backed by RandomAccessFile, and
// downloadAsync only writes file:// paths - so the only SAF write available
// is a whole-file base64 round trip. At these sizes that peaks at several
// hundred MB and ends in OutOfMemoryError, which is exactly what left 0-byte
// documents in the user's folder. expo-media-library instead copies natively
// with FileInputStream.transferTo, checks the byte count, and puts audio in
// Music/ (see its CreateAsset.kt).
const EXPORT_DIR = `${FileSystem.cacheDirectory}sermon-exports/`

/**
 * The name MediaStore shows for a saved file. It comes from the file name,
 * and our downloaded file is named after the database row id, so a staging
 * copy under the sermon's own name is made before saving.
 */
export const exportNameFor = (
    recording: Pick<Recording, "podcast_title" | "file_path">
): string => {
    const base = (recording.podcast_title || "sermon-recording")
        .replace(/[^a-zA-Z0-9 ._-]/g, "")
        .trim()
        .slice(0, 80)
        .trim()

    return `${base || "sermon-recording"}${getExtension(recording.file_path)}`
}

/**
 * Android: saves the downloaded recording into the device's media library, so
 * it is a real file the person can keep and play outside the app - it appears
 * in Music/ and in any file manager. The copy happens in native code, so file
 * size is not a factor.
 *
 * iOS keeps using the share sheet's built-in "Save to Files" (see
 * shareDownloadedRecording), so this is only reached on Android.
 */
export const saveRecordingToDeviceStorage = async (recording: Recording): Promise<void> => {
    const sourcePath = downloadPathFor(recording)
    const sourceInfo = await FileSystem.getInfoAsync(sourcePath)
    if (!sourceInfo.exists) {
        throw new Error("This recording has not been downloaded yet.")
    }
    if (sourceInfo.size <= 0) {
        throw new Error("This recording's file is empty. Download it again.")
    }

    // Write access only - there is no reason to browse the person's library.
    const { status } = await MediaLibrary.requestPermissionsAsync(true)
    if (status !== "granted") {
        throw new Error("Permission to save files to this device was not granted.")
    }

    await ensureDir(EXPORT_DIR)
    const exportPath = `${EXPORT_DIR}${exportNameFor(recording)}`
    await removeFile(exportPath)

    try {
        // Native streamed copy, not a JS buffer: these files are ~150MB.
        await FileSystem.copyAsync({ from: sourcePath, to: exportPath })
        await MediaLibrary.saveToLibraryAsync(exportPath)
    } catch (error) {
        throw new Error(
            error instanceof Error
                ? `Could not save to this device: ${error.message}`
                : "Could not save to this device."
        )
    } finally {
        // The media-library copy does not reference this file; keeping it
        // would double the storage every save uses.
        await removeFile(exportPath)
    }
}
