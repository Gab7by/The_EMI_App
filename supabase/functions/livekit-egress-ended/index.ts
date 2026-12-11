// supabase/functions/livekit-egress-ended/index.ts
// Webhook from LiveKit when a room-composite egress ends. Signature is
// verified by WebhookReceiver; service-role DB access finalizes the
// podcast_recordings row and starts the next segment (MF-2 rotation).
import { serve } from 'https://deno.land/std/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { AudioCodec, EgressClient, EncodedFileOutput, EncodedFileType, EncodingOptions, WebhookReceiver } from 'https://esm.sh/livekit-server-sdk@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Content-Type': 'application/json',
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders })

// livekit.EgressStatus (livekit/protocol egress.proto)
const STATUS_NAMES: Record<number, string> = {
  0: 'EGRESS_STARTING',
  1: 'EGRESS_ACTIVE',
  2: 'EGRESS_ENDING',
  3: 'EGRESS_COMPLETE',
  4: 'EGRESS_FAILED',
  5: 'EGRESS_ABORTED',
  6: 'EGRESS_LIMIT_REACHED',
}

const statusName = (code: number): string => STATUS_NAMES[code] ?? `UNKNOWN_${code}`

// Terminal statuses: row should be finalized.
// EGRESS_LIMIT_REACHED (6) finalizes as completed and may rotate to a new part.
const terminalStatus = (code: number): 'completed' | 'failed' | null => {
  switch (code) {
    case 3: // EGRESS_COMPLETE
    case 6: // EGRESS_LIMIT_REACHED
      return 'completed'
    case 4: // EGRESS_FAILED
    case 5: // EGRESS_ABORTED
      return 'failed'
    default:
      return null
  }
}

const isLimitReached = (code: number) => code === 6

// The egress file-output cap is three hours, so no recording file can be longer
// than that. A derived duration outside the cap (+ stop-lag slack) is not a real
// file length, so it is not written. This also keeps the value inside the
// Postgres `integer` column: an out-of-range write fails the whole UPDATE and
// the handler would return before rotation runs.
const MAX_EGRESS_SECONDS = 3 * 60 * 60
const DURATION_SLACK_SECONDS = 10 * 60
const isPlausibleDuration = (seconds: number) =>
  Number.isFinite(seconds) &&
  seconds > 0 &&
  seconds <= MAX_EGRESS_SECONDS + DURATION_SLACK_SECONDS

// LiveKit reports egress timestamps as int64 **nanoseconds**, serialized as a
// string in the webhook JSON. Converting here, once, keeps the unit out of the
// call sites (reading them as milliseconds produced values ~1e18).
const NANOS_PER_SECOND = 1_000_000_000
const egressSeconds = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null
  const nanos = Number(value)
  return Number.isFinite(nanos) && nanos > 0 ? nanos / NANOS_PER_SECOND : null
}

/**
 * The actual stored filename, as LiveKit reports it after finalization.
 *
 * The configured `filepath` is not authoritative: egress appends the
 * container extension, so `<ts>.m4a` was written as `<ts>.m4a.mp4` and the
 * signed-URL path in the database no longer existed. `fileResults` is the
 * source of truth; `file` is the deprecated single-result field kept for
 * older webhook payloads.
 */
const resultFilename = (egressInfo: Record<string, unknown>): string | null => {
  const results = egressInfo.fileResults
  if (Array.isArray(results)) {
    for (const result of results) {
      if (!result || typeof result !== 'object') continue
      const filename = (result as Record<string, unknown>).filename
      if (typeof filename === 'string' && filename.length > 0) return filename
    }
  }

  const legacy = egressInfo.file
  if (legacy && typeof legacy === 'object') {
    const filename = (legacy as Record<string, unknown>).filename
    if (typeof filename === 'string' && filename.length > 0) return filename
  }

  return null
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.text()
    const receiver = new WebhookReceiver(
      Deno.env.get('LIVEKIT_API_KEY')!,
      Deno.env.get('LIVEKIT_API_SECRET')!
    )

    let event: { event?: string; egressInfo?: Record<string, unknown> }
    try {
      event = await receiver.receive(
        body,
        req.headers.get('Authorization') ?? undefined
      ) as { event?: string; egressInfo?: Record<string, unknown> }
    } catch (err) {
      console.error('egress_ended webhook signature/parse error:', String(err))
      return json({ ok: false, error: 'Invalid webhook' }, 400)
    }

    if (event.event !== 'egress_ended' || !event.egressInfo) {
      return json({ ok: true, action: 'ignored', event: event.event })
    }

    const egressInfo = event.egressInfo
    const egressId = egressInfo.egressId
    if (typeof egressId !== 'string' || !egressId) {
      return json({ ok: false, error: 'Missing egressId' }, 400)
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { data: recording } = await supabase
      .from('podcast_recordings')
      .select('id, podcast_id, status, started_at')
      .eq('egress_id', egressId)
      .maybeSingle()

    // Idempotent: row already finalized or not found.
    if (!recording || recording.status !== 'recording') {
      return json({ ok: true, action: 'ignored', egressId })
    }

    const statusCode = Number(egressInfo.status ?? 0)
    const status = statusName(statusCode)
    const finalizedStatus = terminalStatus(statusCode)

    let action = 'ignored'

    if (finalizedStatus) {
      const now = new Date().toISOString()

      // LiveKit's own end timestamp is authoritative for the file. The DB
      // `started_at` is only a fallback when LiveKit omitted its start time.
      const egressEndedSeconds = egressSeconds(egressInfo.endedAt)
      const egressStartedSeconds = egressSeconds(egressInfo.startedAt)
      const recordingStartedSeconds = recording.started_at
        ? Date.parse(recording.started_at) / 1000
        : NaN
      const startedSeconds = egressStartedSeconds ?? recordingStartedSeconds

      const updatePayload: Record<string, unknown> = {
        status: finalizedStatus,
        ended_at:
          egressEndedSeconds !== null
            ? new Date(egressEndedSeconds * 1000).toISOString()
            : now,
      }

      // Make the database path match the object egress actually wrote.
      // Without this, playback signs a nonexistent key (the old `.m4a` vs
      // `.m4a.mp4` mismatch) and the recording never loads.
      const actualFilePath = resultFilename(egressInfo)
      if (actualFilePath) {
        updatePayload.file_path = actualFilePath
      }

      // `duration_seconds` is a Postgres integer: an implausible value must not
      // be written, or the UPDATE fails and rotation below never runs. Leave it
      // null (honest unknown) instead.
      const durationSeconds =
        egressEndedSeconds !== null && Number.isFinite(startedSeconds)
          ? Math.floor(egressEndedSeconds - startedSeconds)
          : NaN
      if (isPlausibleDuration(durationSeconds)) {
        updatePayload.duration_seconds = durationSeconds
      }

      const { error: updateError } = await supabase
        .from('podcast_recordings')
        .update(updatePayload)
        .eq('id', recording.id)
        .eq('status', 'recording')

      if (updateError) {
        console.error('egress_ended finalize error:', updateError.message)
        return json({ ok: false, error: 'Finalize error', egressId }, 500)
      }

      action = 'finalized'

      // MF-2 rotation: on the 3-hour cap, start the next segment if the
      // session is still live and a host is present.
      if (finalizedStatus === 'completed' && isLimitReached(statusCode)) {
        const { data: live } = await supabase
          .from('live_podcasts')
          .select('id, host_id, status, livekit_room_name')
          .eq('id', recording.podcast_id)
          .maybeSingle()

        if (live && live.status === 'live' && live.host_id) {
          // postgrest-js appends the direction to the column name: passing
          // 'part_number.desc' sent `part_number.desc.asc`, PostgREST rejected
          // the column, the error was ignored, and the next segment was
          // inserted as part 1 every time.
          const { data: parts, error: partsError } = await supabase
            .from('podcast_recordings')
            .select('part_number')
            .eq('podcast_id', live.id)
            .order('part_number', { ascending: false })
            .limit(1)

          if (partsError) {
            console.error('egress_ended next-part lookup error:', partsError.message)
            return json({
              ok: false,
              error: 'Segment finalized; part lookup failed',
              details: partsError.message,
              egressId,
              startedNext: false,
            }, 500)
          }

          const nextPartNumber = (parts?.[0]?.part_number ?? 0) + 1
          // Same extensionless base as the initial egress: LiveKit appends
          // `.mp4` for EncodedFileType.MP4, and the ended webhook stores the
          // final filename.
          const fileBase = `${live.id}/${Date.now()}`
          const filePath = `${fileBase}.mp4`
          const roomName = String(egressInfo.roomName ?? live.livekit_room_name ?? '')

          const egressClient = new EgressClient(
            Deno.env.get('LIVEKIT_URL')!,
            Deno.env.get('LIVEKIT_API_KEY')!,
            Deno.env.get('LIVEKIT_API_SECRET')!
          )

          const startedEgress = await egressClient.startRoomCompositeEgress(
            roomName,
            {
              file: new EncodedFileOutput({
                fileType: EncodedFileType.MP4,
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
                  },
                },
              }),
            },
            {
                audioOnly: true,
                encodingOptions: new EncodingOptions({
                    audioCodec: AudioCodec.AAC,
                    audioBitrate: 128,
                }),
            }
          )

          const { error: insertError } = await supabase
            .from('podcast_recordings')
            .insert({
              podcast_id: live.id,
              egress_id: startedEgress.egressId,
              file_path: filePath,
              status: 'recording',
              part_number: nextPartNumber,
            })

          if (insertError) {
            console.error('egress_ended next-part insert error:', insertError.message)
            return json({
              ok: false,
              error: 'Segment finalized; starting next segment failed',
              details: insertError.message,
              egressId,
              startedNext: true,
            }, 500)
          }

          action = 'rotated'
        }
      }
    } else {
      console.warn('egress_ended: non-terminal status', { egressId, status })
    }

    return json({ ok: true, action, egressId, podcastId: recording.podcast_id, status })
  } catch (error) {
    console.error('egress-ended webhook error:', String(error))
    return json({ ok: false, error: 'Internal server error' }, 500)
  }
})
