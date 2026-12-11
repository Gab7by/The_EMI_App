// supabase/functions/livekit-start-recording/index.ts
import { serve } from 'https://deno.land/std/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    AudioCodec,
    EgressClient,
    EncodedFileOutput,
    EncodedFileType,
    EncodingOptions
} from 'https://esm.sh/livekit-server-sdk@2'

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', {
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
            }
        })
    }

    try {
        const authHeader = req.headers.get('Authorization')
        if (!authHeader) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
        }

        const supabase = createClient(
            Deno.env.get('SUPABASE_URL')!,
            Deno.env.get('SUPABASE_ANON_KEY')!,
            { global: { headers: { Authorization: authHeader } } }
        )

        const { data: { user }, error: userError } = await supabase.auth.getUser()
        if (userError || !user) {
            return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
        }

        const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', user.id)
            .single()

        if (profile?.role !== 'admin') {
            return new Response(JSON.stringify({ error: 'Admins only' }), { status: 403 })
        }

        const { roomName, podcastId } = await req.json()
        if (!roomName || !podcastId) {
            return new Response(JSON.stringify({ error: 'roomName and podcastId are required' }), { status: 400 })
        }

        const { data: activeRecordings, error: activeRecordingError } = await supabase
            .from('podcast_recordings')
            .select('egress_id')
            .eq('podcast_id', podcastId)
            .eq('status', 'recording')
            .limit(1)

        if (activeRecordingError) {
            console.error('active recording lookup error:', activeRecordingError.message)
            return new Response(JSON.stringify({ error: 'Could not check active recording' }), { status: 500 })
        }

        const activeRecording = activeRecordings?.[0]

        if (activeRecording?.egress_id) {
            return new Response(
                JSON.stringify({ egressId: activeRecording.egress_id, alreadyRecording: true }),
                { status: 200, headers: { 'Content-Type': 'application/json' } }
            )
        }

        // A stop/start inside one live podcast is a new segment of the same
        // session, not a new part 1. The cap webhook also numbers from here.
        const { data: existingParts, error: partsError } = await supabase
            .from('podcast_recordings')
            .select('part_number')
            .eq('podcast_id', podcastId)
            .order('part_number', { ascending: false })
            .limit(1)

        if (partsError) {
            console.error('recording part lookup error:', partsError.message)
            return new Response(JSON.stringify({ error: 'Could not determine recording part' }), { status: 500 })
        }

        const nextPartNumber = (existingParts?.[0]?.part_number ?? 0) + 1

        const egressClient = new EgressClient(
            Deno.env.get('LIVEKIT_URL')!,
            Deno.env.get('LIVEKIT_API_KEY')!,
            Deno.env.get('LIVEKIT_API_SECRET')!
        )

        // LiveKit appends the container extension for the chosen file type
        // (`.mp4` for EncodedFileType.MP4). Give it an extensionless base so
        // the stored path is exactly `<base>.mp4`; the old `<base>.m4a`
        // filepath became `<base>.m4a.mp4` on disk and every playback attempt
        // signed a path that did not exist.
        const fileBase = `${podcastId}/${Date.now()}`
        const filePath = `${fileBase}.mp4`

        // Room composite egress — records ALL audio from everyone in the room
        // audio_only: true — no video processing, lighter and faster
        const egressInfo = await egressClient.startRoomCompositeEgress(
            roomName,
            {
                file: new EncodedFileOutput({
                    fileType: EncodedFileType.MP4,
                    // MP4 is the container LiveKit writes for AAC audio (audio-only);
                    // no video overhead because audioOnly: true
                    filepath: fileBase,
                    output: {
                        case: 's3',
                        value: {
                            accessKey: Deno.env.get('S3_ACCESS_KEY')!,
                            secret: Deno.env.get('S3_SECRET_KEY')!,
                            region: Deno.env.get('S3_REGION')!,
                            bucket: 'recordings',
                            endpoint: Deno.env.get('S3_ENDPOINT')!,
                            forcePathStyle: true,
                        }
                    }
                })
            },
            {
                audioOnly: true,
                encodingOptions: new EncodingOptions({
                    audioCodec: AudioCodec.AAC,
                    audioBitrate: 128,
                }),
                // audioOnly: true tells LiveKit not to spin up Chrome for video rendering
                // much more efficient for podcast-style audio sessions
            }
        )

        await supabase.from('podcast_recordings').insert({
            podcast_id: podcastId,
            egress_id: egressInfo.egressId,
            file_path: filePath,
            status: 'recording',
            part_number: nextPartNumber,
        })

        return new Response(
            JSON.stringify({ egressId: egressInfo.egressId }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('livekit-start-recording error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error' }),
            { status: 500 }
        )
    }
})
