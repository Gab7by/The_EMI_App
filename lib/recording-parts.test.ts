import { type Recording } from '@/types/podcast-types'
import {
  arrangeRecordingParts,
  recordingContinuation,
  recordingDisplayTitle,
  recordingPartLabel,
} from './recording-parts'

const row = (over: Partial<Recording>): Recording => ({
  id: 'recording-id',
  podcast_id: 'podcast-id',
  file_path: 'podcast-id/1765000000000.mp4',
  status: 'completed',
  publish: true,
  started_at: '2026-12-04T11:59:21.969129+00:00',
  duration_seconds: 10800,
  ...over,
})

describe('arrangeRecordingParts', () => {
  it('returns a single part for a one-row session', () => {
    const arranged = arrangeRecordingParts([row({})])

    expect(arranged).toHaveLength(1)
    expect(arranged[0]!.partNumber).toBe(1)
    expect(arranged[0]!.partCount).toBe(1)
  })

  it('returns an empty list for no rows', () => {
    expect(arrangeRecordingParts([])).toEqual([])
  })

  it('numbers rotated parts ascending by start time and ignores stored part numbers', () => {
    // Both rows carry part_number = 1: the stored number predates the fix and
    // must not be trusted for display.
    const arranged = arrangeRecordingParts([
      row({
        id: 'part-2',
        started_at: '2026-12-04T14:59:30.832879+00:00',
        duration_seconds: 1736,
      }),
      row({ id: 'part-1', duration_seconds: 10800 }),
    ])

    expect(arranged.map((entry) => entry.recording.id)).toEqual(['part-1', 'part-2'])
    expect(arranged[0]).toMatchObject({ partNumber: 1, partCount: 2 })
    expect(arranged[1]).toMatchObject({ partNumber: 2, partCount: 2 })
  })

  it('numbers three parts in ascending start order', () => {
    const arranged = arrangeRecordingParts([
      row({
        id: 'part-3',
        started_at: '2026-12-04T18:00:00.000000+00:00',
        duration_seconds: 3600,
      }),
      row({ id: 'part-1', duration_seconds: 10800 }),
      row({ id: 'part-2', started_at: '2026-12-04T14:59:30.832879+00:00' }),
    ])

    expect(arranged.map((entry) => entry.recording.id)).toEqual(['part-1', 'part-2', 'part-3'])
    expect(arranged.map((entry) => entry.partNumber)).toEqual([1, 2, 3])
    expect(arranged.map((entry) => entry.partCount)).toEqual([3, 3, 3])
  })

  it('orders sessions newest first and keeps parts ascending within a session', () => {
    const arranged = arrangeRecordingParts([
      row({
        id: 'older-part-1',
        podcast_id: 'podcast-older',
        started_at: '2026-10-21T11:59:07.305409+00:00',
      }),
      row({
        id: 'older-part-2',
        podcast_id: 'podcast-older',
        started_at: '2026-10-21T15:02:25.505313+00:00',
      }),
      row({
        id: 'newer-part-1',
        podcast_id: 'podcast-newer',
        started_at: '2026-12-08T05:07:32.993804+00:00',
        duration_seconds: 6539,
      }),
    ])

    expect(arranged.map((entry) => entry.recording.id)).toEqual([
      'newer-part-1',
      'older-part-1',
      'older-part-2',
    ])
  })

  it('places rows with an unparseable started_at last within their session', () => {
    const arranged = arrangeRecordingParts([
      row({ id: 'good', started_at: '2026-12-04T11:59:21.969129+00:00' }),
      row({ id: 'bad', started_at: 'not-a-date' }),
    ])

    expect(arranged.map((entry) => entry.recording.id)).toEqual(['good', 'bad'])
    expect(arranged.map((entry) => entry.partNumber)).toEqual([1, 2])
  })
})

describe('recordingPartLabel', () => {
  it('returns null for a single part', () => {
    expect(recordingPartLabel(1, 1)).toBeNull()
  })

  it('labels a rotated session', () => {
    expect(recordingPartLabel(1, 2)).toBe('Part 1 of 2')
    expect(recordingPartLabel(2, 2)).toBe('Part 2 of 2')
  })
})

describe('recordingContinuation', () => {
  it('returns null when there is no continuation', () => {
    expect(recordingContinuation(2, 2)).toBeNull()
  })

  it('says where the current part continues when it is not the last', () => {
    expect(recordingContinuation(1, 2)).toBe('Continues in Part 2')
    expect(recordingContinuation(2, 3)).toBe('Continues in Part 3')
  })
})

describe('recordingDisplayTitle', () => {
  it('leaves single-part titles untouched', () => {
    expect(recordingDisplayTitle('Sermon', 1, 1)).toBe('Sermon')
    expect(recordingDisplayTitle('Sermon', undefined, undefined)).toBe('Sermon')
  })

  it('appends the part to the title for multi-part sessions', () => {
    expect(recordingDisplayTitle('GREAT FAITH FOR GREAT THINGS 2', 2, 2)).toBe(
      'GREAT FAITH FOR GREAT THINGS 2 · Part 2 of 2'
    )
  })
})
