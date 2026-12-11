# Verification — Guest UI And Join Prompts

**Status:** Complete, with one superseded recording behavior
**Verified:** 2026-11-22
**Roadmap phase:** Phase 7 — Guest Access
**Historical source:** Former `tasks/guest_ui_and_join_prompts/`

## Evidence

### Commits

- `73b5e44` — guest UI and join prompts.
- `7467505` — guest profile screens and join navigation to sign-up.
- `76aab3e` — join prompts and comment posting restriction.
- `98984ac`, `84410e0` — guest navigation and home data handling.

### Files

- `components/profile/profileIcon.tsx`,
  `components/profile/homeProfileIcon.tsx`, and
  `components/profile/profileModalIcon.tsx` — guest "G" rendering.
- `constants/profile.ts` — `GuestProfileCategories` with Join Menorah, Share
  App, and Legal.
- `app/(profile)/entry.tsx` — reduced guest profile page.
- `app/(tabs)/podcast.tsx` and `components/podcast/guestLiveStreamCard.tsx` —
  guest live-session cards with Join only.
- `app/(tabs)/index.tsx` — guest testimonies card.
- `components/testimonies/testimonyComments.tsx` — guest comment block.
- `components/recording/RecordingItem.tsx` — guest lock overlay and Join to
  Listen.
- `lib/recording.ts` — `getRecordingSignedUrl` is signed-in only.
- `lib/join-menorah.ts` — shared join action.

## What Was Verified

- The guest profile icon renders "G" instead of an avatar or initial.
- The guest profile page shows only Join Menorah, Share App, and Legal. It does
  not show the user's name, email, or avatar.
- The guest Podcast tab fetches public, listed live sessions without a host ID
  and renders `GuestLiveStreamCard`.
- The guest live card does not receive or display `livekitRoomName`. Tapping it
  runs the shared join action and does not request a token or join the room.
- With nothing live, the existing empty state is shown.
- The guest Home testimonies card appears above the list with the approved
  copy and routes to join.
- Guests can read testimonies, comments, and images but cannot post comments.
- The guest Library shows recording metadata with a lock overlay and
  "Join to Listen". Tapping a recording runs the join action instead of
  attempting playback.
- Signed-in profile, podcast, testimonies, and library paths remain unchanged.
- Admin publish and delete controls remain hidden from guests and members.

## Superseding Changes

1. **Guest playback was removed.** The historical Task 03 plan implemented
   guest playback through `get-recording-url`. The deployed function was later
   deleted, and `getRecordingSignedUrl` is now signed-in only. The intended
   behavior is the lock overlay, not playback. Do not re-enable guest playback
   without a new security decision and an approved frame.
2. **Join now routes to sign-up, not the welcome page.** The original frame
   said every Join action goes to the welcome page. The current shared action
   pushes `/(auth)/signup` so the guest lands directly in the join flow and can
   go back. The historical wording is preserved in `frame.md`; this is the
   current behavior.
3. **The profile modal icon was later updated.** `guest-problems.md` listed
   `profileModalIcon.tsx` as possibly showing "User" for guests. The component
   now has a guest branch and renders the guest treatment.

## Known Gaps

The following items from `guest-problems.md` remain open unless noted:

- Discipleship locked paths have no "Join to unlock" explanation for guests.
- Giving has no guest-specific prompt.
- Legal still shows a placeholder alert. (Share App was wired to the Google Play
  listing on 2026-12-10 — see `specs/features/share-app/`.)
- Guest deep links to live rooms can reach a confusing error state even though
  the backend rejects the token request.
- There is no toast confirming a join redirect.
- Testimony detail interactions were not exhaustively re-tested in this pass.

## How To Re-Verify

1. Sign in as a guest, or clear app data and skip the welcome page.
2. Confirm the profile icon shows "G" and the profile page has exactly three
   entries: Join Menorah, Share App, Legal.
3. Open the Podcast tab with a public live session. Confirm the card says
   "Join to listen live", never shows a room name, and tapping it opens
   sign-up without a token request.
4. Open the Library. Confirm recording metadata is visible, the lock overlay
   and "Join to Listen" appear, and tapping does not start playback.
5. Open a testimony detail as a guest. Confirm comments are readable and the
   comment composer is replaced by the join prompt.
6. Confirm Home shows the guest testimonies card above the list.
7. Sign in and repeat the profile, podcast, library, and testimony checks.
   Confirm the guest elements disappear and the signed-in behavior is intact.
