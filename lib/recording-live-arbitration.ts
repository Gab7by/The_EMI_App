/**
 * Live-podcast arbitration for Library (sermon) playback.
 *
 * Live audio always wins. These helpers are deliberately pure so the rule is
 * easy to test and easy to review without a native player.
 */

const LIVE_PODCAST_ROUTES = ['/live-podcast-member', '/live-podcast-admin'] as const

export type LiveAudioState = {
    /** The current route is the live member or host screen. */
    liveRoute: boolean
    /** A LiveKit room is connected, regardless of which route led there. */
    liveRoomActive: boolean
}

/**
 * `usePathname()` normally drops group segments, but accept the raw form too
 * so a route like `/(podcast)/live-podcast-member` is still recognised.
 */
const normalizePathname = (pathname: string | null | undefined): string => {
    if (!pathname) return ''

    const path = pathname.split('?')[0] ?? ''
    const withoutGroups = path.replace(/\/\([^/]+\)/g, '')
    return withoutGroups.length > 1 ? withoutGroups.replace(/\/+$/, '') : withoutGroups
}

export const isLivePodcastRoute = (pathname: string | null | undefined): boolean => {
    const path = normalizePathname(pathname)

    return LIVE_PODCAST_ROUTES.some(
        (route) => path === route || path.startsWith(`${route}/`)
    )
}

export const isLiveAudioActive = (state: LiveAudioState): boolean =>
    state.liveRoute || state.liveRoomActive

/**
 * The one-way hand-off: true while live is starting or running, so sermon
 * playback must pause and release its audio session.
 */
export const shouldHandOffAudioToLive = (state: LiveAudioState): boolean =>
    isLiveAudioActive(state)

/**
 * An explicit tap must not start a sermon underneath a live session.
 */
export const shouldBlockResume = (state: LiveAudioState): boolean =>
    isLiveAudioActive(state)
