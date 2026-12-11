// supabase/functions/livekit-stop-recording/index.ts
import { serve } from 'https://deno.land/std/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { EgressClient } from 'https://esm.sh/livekit-server-sdk@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

const isAlreadyStoppedError = (error: unknown) => {
  const message = String((error as { message?: string })?.message ?? error).toLowerCase()
  return (
    message.includes('not found') ||
    message.includes('not_found') ||
    message.includes('ended') ||
    message.includes('not active') ||
    message.includes('does not exist')
  )
}

/**
 * Terminal egress statuses — most importantly EGRESS_LIMIT_REACHED, which is
 * final: LiveKit will not accept a stopEgress for an egress that ended on its
 * own (e.g. via the three-hour file-output cap). The row must be finalized
 * instead of surfacing a stop error.
 */
const isTerminalEgressError = (error: unknown) => {
  const message = String((error as { message?: string })?.message ?? error).toLowerCase()
  const status = (error as { status?: string })?.status
  const statusText = typeof status === 'string' ? status.toLowerCase() : ''

  return (
    isAlreadyStoppedError(error) ||
    message.includes('egress_limit_reached') ||
    statusText.includes('egress_limit_reached')
  )
}

/**
 * The egress file-output cap is three hours, so no recording file can be longer
 * than that. If a capped recording is stopped much later, `stop time − started_at`
 * is the session length, not the recording length. Writing it would make the app
 * trust a false total, so implausible durations are left null (honest unknown).
 */
const MAX_EGRESS_SECONDS = 3 * 60 * 60
const DURATION_SLACK_SECONDS = 10 * 60
const isPlausibleDuration = (seconds: number) =>
  Number.isFinite(seconds) &&
  seconds > 0 &&
  seconds <= MAX_EGRESS_SECONDS + DURATION_SLACK_SECONDS

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return json({ error: 'Unauthorized' }, 401)
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )

    const { data: { user }, error: userError } = await supabase.auth.getUser()
    if (userError || !user) {
      return json({ error: 'Unauthorized' }, 401)
    }

    // MF-3 uses service-role reads: the caller is the host, and `podcast_recordings`
    // rows in `status = 'recording'` are not SELECTable by non-admins via RLS.
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { egressId, podcastId } = await req.json()

    if (!podcastId && !egressId) {
      return json({ error: 'podcastId or egressId is required' }, 400)
    }

    // Resolve the egress(es) to stop. `podcastId` is additive, not exclusive:
    // after the cap rotation starts a new part the client can still hold the
    // previous part's egress id, and stopping only that id would leave the
    // active part recording.
    const recordingEgressIds: string[] = []

    if (typeof egressId === 'string' && egressId.length > 0) {
      recordingEgressIds.push(egressId)
    }

    if (podcastId) {
      // Session end (or a stop while rotated): stop every active part.
      const { data: activeRecordings, error: activeRecordingError } = await supabaseAdmin
        .from('podcast_recordings')
        .select('egress_id')
        .eq('podcast_id', podcastId)
        .eq('status', 'recording')

      if (activeRecordingError) {
        console.error('active recording lookup error:', activeRecordingError.message)
        return json({ error: 'Could not check active recording', details: activeRecordingError.message }, 500)
      }

      for (const row of activeRecordings ?? []) {
        if (row.egress_id && !recordingEgressIds.includes(row.egress_id)) {
          recordingEgressIds.push(row.egress_id)
        }
      }
    }

    if (recordingEgressIds.length === 0) {
      return json({ success: true, stopped: false, reason: 'No active recording' })
    }

    // MF-3: strict authorization — the caller must be the host of every
    // targeted podcast. Admins alone are NOT allowed for stop.
    const { data: targetRecordings, error: targetRecordingsError } = await supabaseAdmin
      .from('podcast_recordings')
      .select('id, podcast_id, egress_id, started_at')
      .in('egress_id', recordingEgressIds)

    if (targetRecordingsError) {
      console.error('target recordings lookup error:', targetRecordingsError.message)
      return json({ error: 'Could not authorize stop request', details: targetRecordingsError.message }, 500)
    }

    const targetPodcastIds = [...new Set((targetRecordings ?? []).map((row) => row.podcast_id))]

    if (targetPodcastIds.length === 0) {
      return json({ error: 'Unauthorized', details: 'No target recordings found for authorization check.' }, 403)
    }

    const { data: targetPodcasts, error: targetPodcastsError } = await supabaseAdmin
      .from('live_podcasts')
      .select('id, host_id')
      .in('id', targetPodcastIds)

    if (targetPodcastsError) {
      console.error('target podcasts lookup error:', targetPodcastsError.message)
      return json({ error: 'Could not authorize stop request', details: targetPodcastsError.message }, 500)
    }

    const hostById = new Map((targetPodcasts ?? []).map((row) => [row.id, row.host_id] as const))

    for (const podcastId of targetPodcastIds) {
      const hostId = hostById.get(podcastId)
      if (!hostId || hostId !== user.id) {
        return json({
          error: 'Unauthorized',
          details: 'Only the host of this recording can stop it.',
        }, 403)
      }
    }

    const egressClient = new EgressClient(
      Deno.env.get('LIVEKIT_URL')!,
      Deno.env.get('LIVEKIT_API_KEY')!,
      Deno.env.get('LIVEKIT_API_SECRET')!
    )

    // Stop every active egress; tolerate already-terminal ones.
    const warnings: string[] = []
    let stoppedByLiveKit = 0

    for (const id of recordingEgressIds) {
      try {
        await egressClient.stopEgress(id)
        stoppedByLiveKit++
      } catch (error) {
        if (!isTerminalEgressError(error)) {
          console.error('stop egress error:', error)
          return json({
            error: 'Could not stop LiveKit recording',
            details: String((error as { message?: string })?.message ?? error),
            egressIds: recordingEgressIds,
          }, 502)
        }
        warnings.push(`${id}: ${String((error as { message?: string })?.message ?? error)}`)
      }
    }

    const endedAtIso = new Date().toISOString()
    const endedAtMs = Date.parse(endedAtIso)

    const startedAtByEgressId = new Map<string, number>()
    for (const row of targetRecordings ?? []) {
      if (!row.egress_id) continue
      const startMs = row.started_at ? new Date(row.started_at).getTime() : NaN
      startedAtByEgressId.set(row.egress_id, startMs)
    }

    const stopErrors: { egressId: string; error: string }[] = []

    for (const egressId of recordingEgressIds) {
      const startedAtMs = startedAtByEgressId.get(egressId)
      const update: { status: string; ended_at: string; duration_seconds?: number } = {
        status: 'completed',
        ended_at: endedAtIso,
      }
      if (startedAtMs && Number.isFinite(startedAtMs)) {
        const durationSeconds = Math.floor((endedAtMs - startedAtMs) / 1000)
        if (isPlausibleDuration(durationSeconds)) {
          update.duration_seconds = durationSeconds
        }
      }

      // Only an active row is finalized. A stop must never rewrite an already
      // finalized part: after the cap rotation, part 1 is complete and its true
      // end is the cap, not the session end.
      const { error: updateError } = await supabaseAdmin
        .from('podcast_recordings')
        .update(update)
        .eq('egress_id', egressId)
        .eq('status', 'recording')

      if (updateError) {
        const message = updateError.message.toLowerCase()
        const shouldRetryWithoutEndedAt =
          message.includes('ended_at') ||
          message.includes('column') ||
          message.includes('schema cache')

        let errorMessage = updateError.message
        if (shouldRetryWithoutEndedAt) {
          const { error: fallbackError } = await supabaseAdmin
            .from('podcast_recordings')
            .update({ status: 'completed' })
            .eq('egress_id', egressId)
            .eq('status', 'recording')
          errorMessage = fallbackError?.message ?? updateError.message
        }
        stopErrors.push({ egressId, error: errorMessage })
      }
    }

    if (stopErrors.length > 0) {
      const details = stopErrors.map((e) => `${e.egressId}: ${e.error}`).join('; ')
      console.error('recording stop update error(s):', details)
      return json({
        error: 'Recording stopped but database update failed',
        details,
        egressIds: recordingEgressIds,
      }, 500)
    }

    return json({
      success: true,
      stopped: recordingEgressIds.length > 0,
      stoppedCount: recordingEgressIds.length,
      stoppedByLiveKit: stoppedByLiveKit > 0,
      warnings,
      egressIds: recordingEgressIds,
    })
  } catch (error) {
    console.error('livekit-stop-recording error:', error)
    return json({
      error: 'Internal server error',
      details: String((error as { message?: string })?.message ?? error),
    }, 500)
  }
})
