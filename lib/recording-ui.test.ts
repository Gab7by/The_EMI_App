import { DEFAULT_PLAYLIST_COLOR, getPlaylistColor } from './recording-ui'

describe('getPlaylistColor', () => {
  it('returns the configured color for a known playlist', () => {
    expect(getPlaylistColor('Lunch Prayer Fire')).toBe('#FF6B35')
    expect(getPlaylistColor('School of the Prophets')).toBe('#9B51E0')
  })

  it('falls back for unknown, empty, null, and undefined playlists', () => {
    expect(getPlaylistColor('Unknown Playlist')).toBe(DEFAULT_PLAYLIST_COLOR)
    expect(getPlaylistColor('')).toBe(DEFAULT_PLAYLIST_COLOR)
    expect(getPlaylistColor(null)).toBe(DEFAULT_PLAYLIST_COLOR)
    expect(getPlaylistColor(undefined)).toBe(DEFAULT_PLAYLIST_COLOR)
  })
})
