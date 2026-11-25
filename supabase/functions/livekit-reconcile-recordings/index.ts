// supabase/functions/livekit-reconcile-recordings/index.ts
// Catch-all reconciliation for podcast_recordings stuck in status='recording'
// when the egress_ended webhook was missed (LiveKit webhook delivery has no
// guarantees). Also backfills duration_seconds for completed rows that are
// missing it. Uses service-role access; the LiveKit state machine is the
// source of truth, so only terminal LiveKit statuses finalize rows.
import { serve } from 'https://deno.land/std/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { EgressClient } from 'https://esm.sh/livekit-server-sdk@2'

// livekit.EgressStatus values (livekit/protocol egress.proto):
// STARTING=0, ACTIVE=1, ENDING=2, COMPLETE=3, FAILED=4, ABORTED=5,
// LIMIT_REACHED=6
const TERMINAL_EGRESS_STATUSES = new Set([2, 3, 4, 5, 6])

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
    const egressInfoByEgressId = new Map<string, { status: number; endedAt: number | null }>()
    for (const egress of egresses) {
      if (!egress.egressId) continue
      const endedAt = egress.endedAt
      const endedAtSec = endedAt === undefined || endedAt === null ? null : Number(endedAt)
      egressInfoByEgressId.set(egress.egressId, {
        status: egress.status,
        endedAt: endedAtSec !== null && Number.isFinite(endedAtSec) && endedAtSec > 0 ? endedAtSec : null,
      })
    }

    // 2) Finalize stuck 'recording' rows whose egress is terminal.
    const { data: rows, error } = await supabase
      .from('podcast_recordings')
      .select('id, egress_id, status, started_at')
      .eq('status', 'recording')

    if (error) {
      console.error('reconcile recordings query error:', error.message)
      return json({ ok: false, error: 'Query error', details: error.message }, 500)
    }

    const now = new Date().toISOString()
    let reconciled = 0
    const diagnostics: Array<Record<string, unknown>> = []

    for (const row of rows ?? []) {
      if (!row.egress_id) continue
      const egressInfo = egressInfoByEgressId.get(row.egress_id)
      if (!egressInfo || !TERMINAL_EGRESS_STATUSES.has(egressInfo.status)) continue

      const updatePayload: Record<string, unknown> = {
        status: egressInfo.status >= 4 ? 'failed' : 'completed',
      }

      // Prefer LiveKit's own end timestamp for duration; fall back to now.
      if (egressInfo.endedAt) {
        updatePayload.ended_at = new Date(egressInfo.endedAt * 1000).toISOString()
      } else {
        updatePayload.ended_at = now
      }

      if (row.started_at) {
        const startMs = Date.parse(row.started_at)
        const endMs = egressInfo.endedAt
          ? egressInfo.endedAt * 1000
          : Date.parse(String(updatePayload.ended_at))
        if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
          updatePayload.duration_seconds = Math.max(0, Math.floor((endMs - startMs) / 1000))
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
      .select('id, started_at, ended_at, live_podcasts!inner(end_time)')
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
      if (!Number.isFinite(endMs) || !Number.isFinite(startMs)) continue
      const durationSeconds = Math.max(0, Math.floor((endMs - startMs) / 1000))
      const { error: updateError } = await supabase
        .from('podcast_recordings')
        .update({ duration_seconds: durationSeconds })
        .eq('id', row.id)
        .is('duration_seconds', null)
      if (!updateError) backfilled++
    }

    // 4) Fallback: stuck rows for sessions that already ended — no LiveKit
    // egress state available (LiveKit listEgress doesn't return older egresses).
    // Finalize them as completed with duration (idempotent; later
    // egress_ended is ignored because the row is no longer 'recording').
    const { data: stuckEnded, error: stuckEndedError } = await supabase
      .from('podcast_recordings')
      .select('id, egress_id, status, podcast_id, started_at')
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
      const updatePayload: Record<string, unknown> = { status: 'completed' }
      if (Number.isFinite(endMs) && row.started_at) {
        updatePayload.ended_at = new Date(endMs).toISOString()
        updatePayload.duration_seconds = Math.max(0, Math.floor((endMs - new Date(row.started_at).getTime()) / 1000))
      }

      const { error: updateError } = await supabase
        .from('podcast_recordings')
        .update(updatePayload)
        .eq('id', row.id)
        .eq('status', 'recording')
      diagnostics.push({ id: row.id, updated: !updateError, updateError: updateError?.message ?? null })
      if (!updateError) reconciled++
    }

    return json({ ok: true, reconciled, backfilled, now, diagnostics })
  } catch (error) {
    console.error('livekit-reconcile-recordings error:', String(error))
    return json({ ok: false, error: 'Internal server error' }, 500)
  }
})
