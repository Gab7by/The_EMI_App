// The rules that decide whether the sermon player may run at all, and when
// everything tied to a signed-in session has to be torn down. Kept as pure
// functions so the guest/member/admin branches are unit-tested instead of
// living only inside the root provider.

import type { AuthStatus } from '@/types/auth-types'

/**
 * Sermon playback requires an authenticated session. Guests may browse the
 * public library, but playing a recording - including a copy already
 * downloaded to this device - is a member action, so the player itself must
 * refuse rather than relying on a screen-level gate.
 */
export const canUseSermonPlayer = (authStatus: AuthStatus): boolean =>
    authStatus === 'signed-in'

/**
 * True when auth has just left `signed-in`: an explicit sign-out, an expired
 * session, a forced `clearAuth`, or account deletion.
 *
 * Everything user-scoped hangs off that transition - the loaded sermon and its
 * queue, the LiveKit room (with its published mic and foreground service), the
 * React Query cache, and the signed-URL caches. None of it may survive into a
 * guest session or the next account. The initial `loading` render and
 * guest -> signed-in sign-in are deliberately not teardowns.
 */
export const shouldTearDownSession = (
    previous: AuthStatus | null,
    next: AuthStatus
): boolean => previous === 'signed-in' && next !== 'signed-in'
