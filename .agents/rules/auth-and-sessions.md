# Auth And Session Rules

Applies to authentication, guest state, route guards, profiles, roles, and any
screen that behaves differently for guests, members, or admins.

## State Machine

`authStatus` is one of:

| State | Meaning |
|---|---|
| `loading` | Startup; session and guest choice are not resolved yet |
| `signed-in` | A valid Supabase session exists |
| `guest` | No session, and the user chose to skip |
| `signed-out` | No session and no stored guest choice |

The shared guest check is:

```ts
const isGuest = useAuthStore(state => state.authStatus === 'guest')
```

Do not store a derived `isGuest` boolean on the store. Zustand merges state
with `Object.assign`, which evaluates a getter once and then keeps the stale
value. Do not re-derive guest state from `session === null` inside a screen.

## Startup Order

1. `SplashScreen.preventAutoHideAsync()` runs at module load.
2. `onAuthStateChange` is registered before bootstrap so it catches the initial
   session.
3. `supabase.auth.getSession()` runs.
4. A valid session wins. The profile is fetched.
5. With no session, `restoreGuestChoice()` reads SecureStore.
6. The splash is hidden only after both paths are resolved.

A signed-in user must never be treated as a guest. A stored guest choice must
never override a valid session.

## Storage

| Value | Storage | Key |
|---|---|---|
| Supabase session | SecureStore through the Supabase adapter | Managed by Supabase |
| Guest choice | SecureStore | `emi_guest_choice` |
| Role | `profiles.role`, fetched from the backend | Not local truth |
| Host identity | `live_podcasts.host_id` | Not local truth |

Do not store authorization decisions in AsyncStorage or a Zustand store as the
source of truth.

## Route Guards

- `app/_layout.tsx` allows `(tabs)` when `authStatus` is `signed-in` or
  `guest`.
- The `(auth)` group is reachable when the user is not signed in.
- Group layouts add narrower checks for profile, teaching, and podcast routes.
- Route guards are a UX layer. They do not protect deep links or direct API
  calls.

## Roles And Hosts

- `profiles.role` is `member` or `admin`.
- `live_podcasts.host_id` is the host of a specific session.
- Current routing treats every admin as a potential host. Phase 12 changes it
  to "host of this session."
- `livekit-token` issues a host token only when the caller's user ID matches
  `host_id`. Everyone else joins as a listener.
- `livekit-close-room`, `livekit-grant-speaker`, and `livekit-mute-speaker`
  check host ownership. `livekit-revoke-speaker` allows the host or the speaker
  themselves.
- `livekit-stop-recording` currently has no admin or host check. Do not copy
  that pattern.

## Adding A Guest Branch

1. Decide whether the screen is guest-readable, guest-locked, or member-only.
2. Read `isGuest` from the store once, at the screen or shared component level.
3. Branch the smallest possible surface. Do not fork the whole signed-in
   screen.
4. Use `useJoinMenorah()` for every guest CTA.
5. Never pass a LiveKit room name or token to a guest branch.
6. Verify the signed-in and admin paths are unchanged.
7. Add a component or route test for guest, member, and admin where practical.

## Shared Join Action

`lib/join-menorah.ts` exports `useJoinMenorah()`.

- Guests are pushed to `/(auth)/signup` so they can go back.
- Signed-in edge cases use `replace`.
- Every Join element must use this action. Do not create a second join path.

## Deep Links

Deep links bypass client route guards. The backend must reject unauthorized
requests. If a guest reaches a live room through a deep link, the token
function should return 401 and the screen should show a clear join prompt, not
a raw error.

## Logging And Privacy

- Never log access tokens, refresh tokens, service-role keys, emails, or full
  auth payloads.
- Redact user identifiers where possible.
- Do not add debug logs that print the session or profile object.

## Verification Checklist

- Fresh install: welcome, skip, guest tabs.
- Relaunch: no welcome flash; guest choice restored.
- Signed-in session overrides a stored guest choice.
- Guest can reach welcome, login, and sign-up without a loop.
- Guest cannot play recordings, join a room, obtain a token, or write data.
- Member can sign in and use the full experience.
- Admin can reach admin surfaces; non-host admin behavior is checked in Phase
  12.
- Sign-out produces the expected state.

## Related Documents

- `specs/tech-stack.md` — auth stack and current gaps.
- `.agents/rules/database-and-rls.md` — role checks in RLS.
- `.agents/rules/ui-and-navigation.md` — guest UI conventions.
