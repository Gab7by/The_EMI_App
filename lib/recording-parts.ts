import { type Recording } from '@/types/podcast-types'

/**
 * Display-level part grouping for the library.
 *
 * A recording session that outgrew the three-hour egress cap is stored as more
 * than one `podcast_recordings` row, one per part. The library shows one card
 * per row, so a rotated sermon must become readable: the parts of a session are
 * arranged adjacent and ascending, and labeled. Display numbering comes from
 * start order, because several historic sessions number every row `part_number
 * = 1` (pre-rotation behaviour).
 */
export type RecordingPartRow = {
  recording: Recording
  partNumber: number
  partCount: number
}

const startedAtMs = (recording: Recording): number => {
  const parsed = Date.parse(recording.started_at)
  // Unparseable/missing timestamps sort last within a session, so sessions with
  // no usable start time end up at the bottom rather than the top.
  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed
}

const sessionKey = (recording: Recording): string => recording.podcast_id ?? ''

export const arrangeRecordingParts = (rows: Recording[]): RecordingPartRow[] => {
  const groups = new Map<string, Recording[]>()
  for (const row of rows) {
    const key = sessionKey(row)
    const current = groups.get(key)
    if (current) current.push(row)
    else groups.set(key, [row])
  }

  const sessions = [...groups.entries()]
    .map(([podcastId, members]) => ({
      podcastId,
      members: [...members].sort(
        (a, b) => startedAtMs(a) - startedAtMs(b) || a.id.localeCompare(b.id)
      ),
    }))
    .sort(
      (a, b) =>
        startedAtMs(b.members[b.members.length - 1]) - startedAtMs(a.members[a.members.length - 1])
    )

  const arranged: RecordingPartRow[] = []
  for (const session of sessions) {
    session.members.forEach((recording, index) => {
      arranged.push({ recording, partNumber: index + 1, partCount: session.members.length })
    })
  }

  return arranged
}

export const recordingPartLabel = (partNumber: number, partCount: number): string | null => {
  if (partCount <= 1) return null
  return `Part ${partNumber} of ${partCount}`
}

export const recordingContinuation = (partNumber: number, partCount: number): string | null => {
  if (partCount <= 1 || partNumber >= partCount) return null
  return `Continues in Part ${partNumber + 1}`
}

export const recordingDisplayTitle = (
  title: string,
  partNumber?: number,
  partCount?: number
): string => {
  const count = partCount ?? 1
  if (!partNumber || count <= 1) return title
  return `${title} · Part ${partNumber} of ${count}`
}
