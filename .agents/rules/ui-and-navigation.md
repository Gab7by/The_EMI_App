# UI And Navigation Rules

Applies to screens, components, route groups, styling, and any user-facing
guest, member, or admin variant.

## Route Structure

| Group | Purpose |
|---|---|
| `(auth)` | Welcome, login, signup, forgot password |
| `(tabs)` | Home, Library, Discipleship, Giving, Podcast |
| `(podcast)` | Live member room, live admin room, join |
| `(teaching)` | Featured teaching and admin editing |
| `(testimonies)` | Testimony list, detail, add |
| `(profile)` | Profile entry, account, slider images |
| `(discipleship)` | Learning path detail |

Use Expo Router groups and typed routes. Do not hardcode a path that belongs to
a group without the group prefix.

## Guest, Member, And Admin Branching

- Read guest state once from the store:
  `useAuthStore(state => state.authStatus === 'guest')`.
- Branch the smallest surface. Do not copy an entire signed-in screen to make a
  guest version.
- Keep the signed-in and admin paths untouched when adding a guest branch.
- Use `useJoinMenorah()` for every guest CTA.
- Never pass `livekitRoomName` or a stream token to a guest branch.
- Admin controls must be hidden for guests and members, and the backend must
  still reject unauthorized calls.

## Guest Surfaces

| Surface | Guest behavior |
|---|---|
| Profile icon | "G" instead of avatar or initial |
| Profile page | Only Join Menorah, Share App, Legal; no name, email, or avatar |
| Podcast tab | Public live cards with "Join to listen live"; no room name; no join request |
| Home testimonies | Guest card above the list; list still readable |
| Testimony detail | Comments readable; composer replaced with a join prompt |
| Library | Recording metadata plus lock overlay and "Join to Listen" |
| Recording player | Never opens for a guest |

The current join action routes to `/(auth)/signup`. The historical frame said
"welcome page"; the current behavior is sign-up. Keep one shared action.

## Styling

- Use NativeWind classes and the existing dark green/lime palette.
- Tokens live in `tailwind.config.js` and `lib/theme.ts`.
- Reuse `components/ui/` primitives before creating a new pattern.
- Use `expo-image` for remote images with an appropriate content fit and
  transition.
- Use `expo-linear-gradient`, `expo-blur`, and `expo-haptics` consistently with
  the surrounding screen.
- Match the existing font sizes and spacing. Do not introduce a second design
  language for a new screen.

## Lists And Performance

- Use `@shopify/flash-list` for long lists.
- Memoize row components and keep props stable.
- Pass per-row progress only to the active row. The recording list relies on
  this to avoid re-rendering every row on every playback tick.
- Avoid inline objects in `renderItem` when they cause unnecessary renders.
- Use `expo-image` caching for covers and avatars.

## States

Every data screen should handle:

- loading — skeleton or spinner;
- empty — a clear message and next action;
- error — a readable message, not a raw backend error;
- refreshing — pull-to-refresh where appropriate;
- offline or slow network — do not block the whole screen on a secondary
  request.

## Accessibility

- Icon-only buttons need `accessibilityLabel`.
- Touch targets should be at least 44×44 points where practical.
- Use `accessibilityRole` for links and buttons.
- Do not rely on color alone to convey state.
- Keep text readable against the dark background.

## Navigation Safety

- Deep links bypass route guards. The backend must reject unauthorized access.
- Do not render a room name in a guest card or a share preview.
- When a guest taps a locked feature, route to join rather than showing a
  permission error.
- When a signed-in user loses access, show a clear state instead of a blank
  screen.

## Adding A Screen Checklist

1. Choose the route group and add the screen under `app/`.
2. Add the group layout guard if the route is not public.
3. Decide guest, member, and admin behavior.
4. Reuse existing components and styles.
5. Add loading, empty, error, and offline states.
6. Add accessibility labels.
7. Verify the guest, member, and admin paths.
8. Add the feature to the triad and roadmap if it is new scope.

## Related Documents

- `specs/tech-stack.md` — UI stack and route inventory.
- `.agents/rules/auth-and-sessions.md` — guest state and route guards.
- `specs/features/guest-ui-and-join-prompts/verification.md` — current guest
  behavior and open UI gaps.
