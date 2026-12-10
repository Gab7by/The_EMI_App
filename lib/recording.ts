import { Recording } from "@/types/podcast-types"
import { supabase } from "./supabase"
import { useAuthStore } from "@/store/authStore"

export const startRecording = async (
    roomName: string,
    podcastId: string): Promise<string | null> => {

        const { data, error} = await supabase.functions.invoke("livekit-start-recording", {
            body: {roomName, podcastId}
        })

        if (error) {
            console.error("Error starting recording:", error)
            return null
        }

        return data?.egressId
    }

export const stopRecording = async (
    egressId: string | null,
    podcastId: string
): Promise<boolean> => {

    const {data, error} = await supabase.functions.invoke("livekit-stop-recording", {
        body: {egressId, podcastId}
    })

    if (error) {
        console.error("Error stopping recording:", error)
        return false
    }

    return true

}

export const getRecordings = async (
    isAdmin: boolean = false,
    limit: number = 10,
    offset: number = 0
): Promise<Recording[]> => {
    let query = supabase
        .from("podcast_recordings")
        .select(`
            *,
            live_podcasts!inner(title, playlist, cover_image_url, status)
        `)
        .eq("status", "completed")
        .eq("live_podcasts.status", "ended")

    // Members only see published recordings; admins see all
    if (!isAdmin) {
        query = query.eq("publish", true)
    }

    const { data, error} = await query
        .order("started_at", { ascending: false })
        .range(offset, offset + limit - 1)

    if (error) {
        console.error('[getRecordings] Error:', error)
        return []
    }

    // Map the joined data into our Recording type
    const mapped = (data as any[]).map((item) => ({
        id: item.id,
        podcast_id: item.podcast_id,
        file_path: item.file_path,
        status: item.status,
        publish: item.publish,
        started_at: item.started_at,
        duration_seconds: item.duration_seconds,
        podcast_title: item.live_podcasts?.title ?? null,
        playlist: item.live_podcasts?.playlist ?? null,
        coverImageUrl: item.live_podcasts?.cover_image_url ?? null,
    })) as Recording[]
    
    return mapped
}

/**
 * Server-side library search. The RPC joins the session and applies the same
 * RLS rules as `getRecordings`, so a search can find recordings beyond the
 * currently loaded page. It is deliberately not paginated: the function caps
 * the number of matching sessions (40 by default), and every part of a matching
 * session is returned together so parts stay adjacent and labelled.
 *
 * Errors throw so the screen can render its retry state instead of an empty
 * "no results" message.
 */
export const searchRecordings = async (
    searchText: string,
    limit: number = 40,
    offset: number = 0
): Promise<Recording[]> => {
    const { data, error } = await supabase.rpc("search_podcast_recordings", {
        search_text: searchText,
        limit_count: limit,
        offset_count: offset,
    })

    if (error) {
        console.error('[searchRecordings] Error:', error)
        throw error
    }

    return ((data as any[]) ?? []).map((item) => ({
        id: item.id,
        podcast_id: item.podcast_id,
        file_path: item.file_path,
        status: item.status,
        publish: item.publish,
        started_at: item.started_at,
        duration_seconds: item.duration_seconds,
        podcast_title: item.podcast_title ?? null,
        playlist: item.playlist ?? null,
        coverImageUrl: item.cover_image_url ?? null,
    })) as Recording[]
}

export const toggleRecordingPublish = async (
    recordingId: string,
    currentPublishStatus: boolean
): Promise<boolean> => {
    const { error } = await supabase
        .from("podcast_recordings")
        .update({ publish: !currentPublishStatus })
        .eq("id", recordingId)

    if (error) {
        console.error("Error toggling recording publish status:", error)
        return false
    }

    return true
}

export const deleteRecording = async (recording: Recording): Promise<boolean> => {
    const { error } = await supabase.from("podcast_recordings").delete().eq("id", recording.id)
    if (error) {
        console.error("Error deleting recording:", error)
        return false
    }
    if (recording.file_path) {
        const { error: storageError } = await supabase.storage.from("recordings").remove([recording.file_path])
        if (storageError) console.warn("Recording row deleted but storage cleanup failed:", storageError)
    }
    return true
}

/**
 * Gets a signed URL for recording playback.
 * Only signed-in users can access recordings (guests see "Join to Listen" CTA).
 * Uses direct storage signed URL.
 */
export const getRecordingSignedUrl = async (filePath: string): Promise<string | null> => {
    // Signed-in users only: direct storage signed URL
    const { data, error } = await supabase.storage.from("recordings")
        .createSignedUrl(
            filePath,
            60 * 60 * 24
        )

    if (error) {
        console.error('[getRecordingSignedUrl] Storage error:', error)
        return null
    }

    return data.signedUrl
}
