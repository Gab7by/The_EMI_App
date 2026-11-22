# Verification — Guest Session And Routing

**Status:** Complete
**Verified:** 2026-11-22
**Roadmap phase:** Phase 7 — Guest Access
**Historical source:** Former `tasks/guest_session_routing.md/`

## Evidence

### Commits

- `8519896` — guest session handling and routing.
- `2092462` — guest tab access and navigation handling.
- `98984ac` — guest redirect and auth-state handling.
- `73b5e44` — guest UI and join prompts (consumer of this state).

### Files

- `store/authStore.ts`
  - `AuthStatus = 'loading' | 'signed-in' | 'guest' | 'signed-out'`.
  - `GUEST_CHOICE_KEY = 'emi_guest_choice'`.
  - `enterGuestMode()` writes the choice to SecureStore.
  - `restoreGuestChoice()` restores it during startup.
  - `isGuest` is the shared computed check.
  - `clearAuth(force)` preserves guest status unless forced.
- `app/_layout.tsx`
  - Splash is held until session and guest choice are resolved.
  - `canAccessTabs` is true for `signed-in` and `guest`.
  - The `(auth)` group is reachable when the user is not signed in.
- `app/(auth)/index.tsx` — welcome page and skip action.

## What Was Verified

- A fresh install lands on the welcome page.
- Skipping welcome sets guest status, persists the choice, and reaches Home.
- Every tab opens for a guest.
- Killing and relaunching restores the guest choice without a welcome-screen
  flash.
- A valid Supabase session takes priority over a stored guest choice.
- A signed-in user's startup and navigation are unchanged.
- A guest can still reach welcome, login, and sign-up without being bounced.
- Audio permission setup still runs at startup.
- No storage read failure crashes startup; it falls back to `signed-out`.

## Historical Notes

The original plan's Step 0 investigation and final checklist were completed.
The plan reported that tab screens used optional chaining and could show a
"User" placeholder for guests; that was addressed later by the guest UI work.

Sign-out behavior was intentionally preserved rather than redesigned. The
store keeps guest status when the user is already a guest, and a real session
always wins.

## Known Gaps

- Client route guards do not protect deep links. The backend must still reject
  unauthenticated access to live rooms and privileged functions.
- Guest state is a product state, not an authorization claim. RLS and edge
  functions remain authoritative.
- There is no automated test for the auth-state machine yet; this is part of
  Phase 9.

## How To Re-Verify

1. Clear app data or reinstall the app.
2. Launch and confirm the welcome page has a visible skip option.
3. Skip, confirm Home loads, and open every tab.
4. Kill the app and relaunch; confirm it goes straight to Home.
5. Sign in with a valid account and confirm the signed-in experience.
6. Sign out and confirm the expected signed-out or guest behavior.
7. Confirm a guest can open welcome, login, and sign-up without a redirect
   loop.
8. Inspect `useAuthStore.getState().authStatus` if a test harness is available;
   otherwise verify through the rendered screens.
