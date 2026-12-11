# Share App — Mini Feature

- **Status:** Implemented 2026-12-10; Android device QA pending.
- **Roadmap:** Additional Features (later) — pulled forward on request.
- **No triad:** micro-change; this index is the record.

## Problem

The "Share App" entry on the manage-profile page (member) and the guest profile
page only showed a "coming soon" alert. The app is now published on Google Play
(`com.snr_roko.the_menorah`), so the entry can hand people the install link.

## Scope

- One helper, `lib/share-app.ts`, using React Native's built-in `Share` (the
  same API `lib/share.ts` already uses). No new dependency, permission, or
  native config.
- Both category lists in `constants/profile.ts` call the helper, so members and
  guests get the same behaviour.
- Copy rule: Android receives the Play Store listing; iOS and any other platform
  receive the same name + tagline **without** a link, because no App Store
  listing exists yet (`app.json` has no `ios.bundleIdentifier`).
- Out of scope: the Legal entry (still a placeholder), App/Universal Links, and
  an iOS listing.

## Implementation

| File | Change |
|---|---|
| `lib/share-app.ts` | `PLAY_STORE_URL`, `APP_SHARE_TAGLINE`, `buildAppShareMessage(platform)`, `shareApp()` |
| `constants/profile.ts` | Both `Share App` rows call `shareApp` |
| `lib/share-app.test.ts` | 6 tests: platform copy, no iOS link, share-sheet call, error swallow |

## Automated checks

| Check | Result |
|---|---|
| `npm run typecheck` | Pass (2026-12-10) |
| `npm test -- --runInBand` | 15 suites, 150 tests, all pass |
| `npm run lint` | 0 errors (32 pre-existing warnings) |

## Manual QA — pending device

- [ ] Member: Share App opens the system share sheet with the Play Store link.
- [ ] Guest: Share App opens the same sheet (no join prompt).
- [ ] Android recipient opens the link and lands on The Menorah listing.
- [ ] Cancel/dismiss the sheet: no crash, no alert.
- [ ] Legal entry still shows its placeholder (unchanged).

## Rollout

Client-only JavaScript. Published to the Android preview channel on 2026-12-10
— group `40c891b8-ae9c-4c01-aedb-407ca0d87867`, update
`01a2604b-8d41-711a-9b45-b8ebbddd9c38`, runtime
`0419f5fedc0eeac5af73b44e0fd74c530e35ed40`, commit `372f03e`. No new build
needed. Production receives it with the next production build/OTA that matches
its runtime.

## Rollback

Revert `lib/share-app.ts`, `lib/share-app.test.ts`, and the two handler lines in
`constants/profile.ts`. No data, schema, storage, or function change.

## Known gaps

- iOS recipients get copy with no link until an App Store listing exists.
- The shared link is the web Play Store URL, not a branch/deep link.
