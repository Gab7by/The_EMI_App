// supabase/functions/livekit-reconcile-recordings/index.ts
// Catch-all reconciliation for podcast_recordings stuck in status='recording'
// when the egress_ended webhook was missed (LiveKit webhook delivery has no
// guarantees). Also backfills duration_seconds for completed rows that are
// missing it. Uses service-role access; the LiveKit state machine is the
// source of truth, so only terminal LiveKit statuses finalize rows.
import { serve } from 'https://deno.land/std/http/server.ts'
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { EgressClient } from 'https://esm.sh/livekit-server-sdk@2'

// livekit.EgressStatus values (livekit/protocol egress.proto):
// STARTING=0, ACTIVE=1, ENDING=2, COMPLETE=3, FAILED=4, ABORTED=5,
// LIMIT_REACHED=6
const TERMINAL_EGRESS_STATUSES = new Set([2, 3, 4, 5, 6])

// The egress file-output cap is three hours, so no recording file can be longer
// than that. A duration derived from a session end time can exceed it when the
// recording capped out while the live session kept running; writing that value
// would make the app trust a false total. Only plausible durations are written —
// everything else stays null (honest unknown).
const MAX_EGRESS_SECONDS = 3 * 60 * 60
const DURATION_SLACK_SECONDS = 10 * 60

// LiveKit's EgressInfo timestamps are int64 nanoseconds.
const NANOS_PER_SECOND = 1_000_000_000
const isPlausibleDuration = (seconds: number) =>
  Number.isFinite(seconds) &&
  seconds > 0 &&
  seconds <= MAX_EGRESS_SECONDS + DURATION_SLACK_SECONDS

// A cap-only check is not enough: an egress can die seconds into a session while
// the row keeps running, so the session end resolves to a duration the file
// cannot hold. Audio never streams below a codec-appropriate byte rate, so a
// smaller object cannot contain the claimed seconds. Missing or unreadable
// objects are unverifiable and therefore never written. The floor is per format:
// AAC at the 128 kbps the egress emits holds ~16,000 B/s; legacy Ogg/Opus keeps a
// conservative ~4,000 B/s floor.
const MIN_BYTES_PER_SECOND = 4_000
const AAC_MIN_BYTES_PER_SECOND = 16_000

const minBytesPerSecondForFile = (filePath: string | null): number => {
  if (!filePath) return MIN_BYTES_PER_SECOND
  const pathOnly = filePath.split('?')[0].split('#')[0].toLowerCase()
  const ext = pathOnly.match(/\.([a-zA-Z0-9]+)$/)
  const extName = ext ? ext[1] : ''
  if (['m4a', 'mp4', 'aac'].includes(extName)) {
    return AAC_MIN_BYTES_PER_SECOND
  }
  return MIN_BYTES_PER_SECOND
}

const isDurationPossibleForFile = (
  durationSeconds: number,
  bytes: number | null,
  filePath: string | null
) =>
  bytes !== null &&
  bytes > 0 &&
  durationSeconds * minBytesPerSecondForFile(filePath) <= bytes

const storedObjectBytes = async (
  supabase: SupabaseClient,
  filePath: string | null
): Promise<number | null> => {
  if (!filePath) return null
  const { data, error } = await supabase.storage.from('recordings').createSignedUrl(filePath, 60)
  if (error || !data?.signedUrl) return null
  try {
    const head = await fetch(data.signedUrl, { method: 'HEAD' })
    if (!head.ok) return null
    const length = Number(head.headers.get('content-length'))
    return Number.isFinite(length) ? length : null
  } catch {
    return null
  }
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
  })

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok')
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )
    const egressClient = new EgressClient(
      Deno.env.get('LIVEKIT_URL')!,
      Deno.env.get('LIVEKIT_API_KEY')!,
      Deno.env.get('LIVEKIT_API_SECRET')!
    )

    // 1) Map LiveKit egress state (id -> {status, endedAt}).
    const egresses = await egressClient.listEgress()
    const egressInfoByEgressId = new Map<
      string,
      { status: number; endedAt: number | null; filename: string | null }
    >()
    for (const egress of egresses) {
      if (!egress.egressId) continue
      // EgressInfo timestamps are nanoseconds. The finalization below converts
      // seconds to milliseconds, so store seconds here — storing the raw
      // nanosecond value produced an Invalid Date and threw on toISOString().
      const endedAt = egress.endedAt
      const endedAtSeconds =
        endedAt === undefined || endedAt === null
          ? null
          : Number(endedAt) / NANOS_PER_SECOND
      // The configured filepath is not what egress writes: it appends the
      // container extension (`.mp4` for MP4), so the finalized filename is
      // the only path the app can sign. `file` is the deprecated single-file
      // result kept for older SDK payloads.
      const filename =
        egress.fileResults?.find((result) => Boolean(result.filename))?.filename ??
        egress.file?.filename ??
        null
      egressInfoByEgressId.set(egress.egressId, {
        status: egress.status,
        endedAt:
          endedAtSeconds !== null && Number.isFinite(endedAtSeconds) && endedAtSeconds > 0
            ? endedAtSeconds
            : null,
        filename: filename || null,
      })
    }

    // 2) Finalize stuck 'recording' rows whose egress is terminal.
    const { data: rows, error } = await supabase
      .from('podcast_recordings')
      .select('id, egress_id, status, started_at, file_path')
      .eq('status', 'recording')

    if (error) {
      console.error('reconcile recordings query error:', error.message)
      return json({ ok: false, error: 'Query error', details: error.message }, 500)
    }

    const now = new Date().toISOString()
    let reconciled = 0
    let skipped = 0
    const diagnostics: Array<Record<string, unknown>> = []

    for (const row of rows ?? []) {
      if (!row.egress_id) continue
      const egressInfo = egressInfoByEgressId.get(row.egress_id)
      if (!egressInfo || !TERMINAL_EGRESS_STATUSES.has(egressInfo.status)) continue

      const updatePayload: Record<string, unknown> = {
        status: egressInfo.status >= 4 ? 'failed' : 'completed',
      }

      // The object name egress actually wrote wins over the configured
      // filepath (LiveKit appends the container extension).
      if (egressInfo.filename) {
        updatePayload.file_path = egressInfo.filename
      }

      // Only LiveKit's own end timestamp is authoritative. Without it we cannot
      // know when the file stopped, so the row is finalized without an end time
      // rather than stamped with "now".
      if (egressInfo.endedAt) {
        const endMs = egressInfo.endedAt * 1000
        updatePayload.ended_at = new Date(endMs).toISOString()

        if (row.started_at) {
          const startMs = Date.parse(row.started_at)
          if (!Number.isNaN(startMs)) {
            const durationSeconds = Math.floor((endMs - startMs) / 1000)
            if (isPlausibleDuration(durationSeconds)) {
              const bytes = await storedObjectBytes(supabase, row.file_path)
              if (isDurationPossibleForFile(durationSeconds, bytes, row.file_path)) {
                updatePayload.duration_seconds = durationSeconds
              } else {
                skipped++
              }
            } else {
              skipped++
            }
          }
        }
      }

      const { error: updateError } = await supabase
        .from('podcast_recordings')
        .update(updatePayload)
        .eq('id', row.id)
        .eq('status', 'recording')

      if (!updateError) reconciled++
    }

    // 3) Backfill duration_seconds for completed rows that are missing it.
    const { data: backfillRows, error: backfillError } = await supabase
      .from('podcast_recordings')
      .select('id, started_at, ended_at, file_path, live_podcasts!inner(end_time)')
      .eq('status', 'completed')
      .is('duration_seconds', null)

    if (backfillError) {
      console.error('duration backfill query error:', backfillError.message)
      return json({ ok: false, error: 'Backfill query error', details: backfillError.message }, 500)
    }

    let backfilled = 0
    for (const row of backfillRows ?? []) {
      if (!row.started_at) continue
      const startMs = new Date(row.started_at).getTime()
      const endMs = row.ended_at
        ? new Date(row.ended_at).getTime()
        : row.live_podcasts?.end_time
          ? new Date(row.live_podcasts.end_time).getTime()
          : NaN
      if (!Number.isFinite(endMs) || !Number.isFinite(startMs)) {
        skipped++
        continue
      }
      const durationSeconds = Math.floor((endMs - startMs) / 1000)
      if (!isPlausibleDuration(durationSeconds)) {
        skipped++
        continue
      }
      const bytes = await storedObjectBytes(supabase, row.file_path)
      if (!isDurationPossibleForFile(durationSeconds, bytes, row.file_path)) {
        skipped++
        continue
      }
      const { error: updateError } = await supabase
        .from('podcast_recordings')
        .update({ duration_seconds: durationSeconds })
        .eq('id', row.id)
        .is('duration_seconds', null)
      if (!updateError) backfilled++
    }

    // 4) Fallback: stuck rows for sessions that already ended — no LiveKit
    // egress state available (LiveKit listEgress doesn't return older egresses).
    // Finalize them as completed so they become visible; carry the end time and
    // duration only when the derived length is plausible (idempotent; a later
    // egress_ended is ignored because the row is no longer 'recording').
    const { data: stuckEnded, error: stuckEndedError } = await supabase
      .from('podcast_recordings')
      .select('id, egress_id, status, podcast_id, started_at, file_path')
      .eq('status', 'recording')
      .limit(200)

    if (stuckEndedError) {
      console.error('stuck recordings query error:', stuckEndedError.message)
      return json({ ok: false, error: 'Stuck query error', details: stuckEndedError.message }, 500)
    }

    for (const row of stuckEnded ?? []) {
      if (row.egress_id && egressInfoByEgressId.has(row.egress_id)) {
        diagnostics.push({ id: row.id, skip: 'egress in live map' })
        continue
      }
      const { data: livePodcast, error: liveError } = await supabase
        .from('live_podcasts')
        .select('status, end_time')
        .eq('id', row.podcast_id)
        .maybeSingle()

      diagnostics.push({ id: row.id, liveStatus: livePodcast?.status ?? null, liveError: liveError?.message ?? null })

      if (livePodcast?.status !== 'ended') continue

      // Heal: the row never got an ended_at (finalized blind), so use the live
      // session's end time as the recording end, then derive the duration.
      const endMs = livePodcast.end_time ? new Date(livePodcast.end_time).getTime() : NaN
      const startMs = row.started_at ? new Date(row.started_at).getTime() : NaN
      const durationSeconds = Math.floor((endMs - startMs) / 1000)
      const updatePayload: Record<string, unknown> = { status: 'completed' }

      // Always finalize so the recording becomes visible, but only carry an end
      // time and duration when the derived length is physically possible and the
      // stored file can hold it. A session that outlived a capped or crashed
      // egress resolves to a false end.
      let endVerified =
        Number.isFinite(endMs) && Number.isFinite(startMs) && isPlausibleDuration(durationSeconds)
      if (endVerified) {
        const bytes = await storedObjectBytes(supabase, row.file_path)
        endVerified = isDurationPossibleForFile(durationSeconds, bytes, row.file_path)
      }
      if (endVerified) {
        updatePayload.ended_at = new Date(endMs).toISOString()
        updatePayload.duration_seconds = durationSeconds
      } else {
        skipped++
      }

      const { error: updateError } = await supabase
        .from('podcast_recordings')
        .update(updatePayload)
        .eq('id', row.id)
        .eq('status', 'recording')
      diagnostics.push({ id: row.id, updated: !updateError, updateError: updateError?.message ?? null })
      if (!updateError) reconciled++
    }

    return json({ ok: true, reconciled, backfilled, skipped, now, diagnostics })
  } catch (error) {
    console.error('livekit-reconcile-recordings error:', String(error))
    return json({ ok: false, error: 'Internal server error' }, 500)
  }
})
