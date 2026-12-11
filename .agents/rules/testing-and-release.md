# Testing And Release Rules

Applies to automated tests, manual QA, type checking, linting, EAS builds,
store submission, and OTA updates. Read `specs/tech-stack.md` section 11 and 12
for the current stack.

## Required Scripts

The target `package.json` scripts are:

```json
{
  "scripts": {
    "start": "expo start",
    "android": "expo run:android",
    "ios": "expo run:ios",
    "web": "expo start --web",
    "lint": "expo lint",
    "typecheck": "tsc --noEmit",
    "test": "jest",
    "test:watch": "jest --watch"
  }
}
```

These are the checks a feature must pass before it is considered done. The Jest
suite is configured in `jest.config.js` with the `jest-expo` preset; see
`specs/features/testing-baseline/verification.md` for the current coverage.
Component, route, RLS, and edge-function tests are still outstanding.

## Jest And React Native Testing Library

Use:

- `jest-expo` as the preset.
- `@testing-library/react-native` for component tests.
- `@types/jest` for TypeScript.
- The existing `react-test-renderer` version compatible with React 19 if the
  testing library requires it.

Guidelines:

- Put tests next to the code as `*.test.ts` / `*.test.tsx`, or in a
  `__tests__/` folder beside the module.
- Mock Supabase and LiveKit. Never call a live project, bucket, or room from a
  unit test.
- Mock SecureStore for auth-state tests.
- Keep tests deterministic; no sleeps or real network waits.
- Prefer behavior assertions over snapshots. Snapshots are acceptable for
  stable visual primitives only.
- Do not assert on debug log output.

## What To Test

### Unit

- `lib/formatters.ts` — date, duration, and label formatting.
- `lib/recording-ui.ts` — playlist colors and display helpers.
- `schemas/auth-schemas.ts` — valid and invalid form inputs.
- `store/authStore.ts` — `loading`, `signed-in`, `guest`, `signed-out`;
  signed-in priority; guest preservation on `clearAuth`; restore failure
  fallback.
- `lib/join-menorah.ts` — guest push vs signed-in replace.

### Component

- `RecordingItem` — guest lock overlay and Join action; signed-in play action;
  admin publish/delete visibility.
- `GuestLiveStreamCard` — no room name, Join action only.
- Profile variants — guest "G" and three entries vs signed-in profile.
- Home testimonies card — guest copy vs signed-in "Tap to add yours".
- Testimony comments — guest join prompt vs member composer.
- Route guards — guest, member, signed-out matrices.

### Integration And Contract

- RLS: impersonate `anon` and `authenticated`; confirm no anonymous writes and
  only approved reads.
- `livekit-token` without Authorization returns 401.
- `livekit-stop-recording` behavior for active, already-ended, and
  `EGRESS_LIMIT_REACHED` egresses.
- Webhook idempotency, once the webhook exists.
- Storage signed URL behavior for guest, member, and admin.

## Manual QA Matrix

Run on Android and iOS. Include at least one low-end Android device for
downloads and background audio.

| Journey | Guest | Member | Admin / host |
|---|---|---|---|
| Fresh install and welcome | Skip to Home | Sign in | Sign in |
| Tabs | All open | All open | All open |
| Podcast tab | Public cards, Join only | Join room | Create and host |
| Recording playback | Locked | Published recordings | All recordings |
| Recording management | Hidden | Hidden | Publish and delete |
| Testimony comments | Blocked | Allowed | Allowed |
| Profile | "G", three entries | Full profile | Full profile and admin entries |
| Live audio | Cannot join | Listen, chat, request to speak | Host, mute, grant/revoke, music |
| Recording lifecycle | n/a | n/a | Start, stop, end, publish |
| Background audio | n/a | Continues | Continues |
| Permissions | No mic until needed | Mic flow works | Mic flow works |
| OTA | Update applies | Update applies | Update applies |

Record the device, OS version, build, and result. A check is not passed unless
it was performed.

## Type Checking And Linting

- Run `npx tsc --noEmit` after TypeScript changes.
- Run `npm run lint` before committing.
- The root `tsconfig.json` excludes `supabase/functions/**`. Type-check edge
  functions separately with `deno check <entrypoint>` when Deno is available.
- Do not weaken `strict` or add `any` to silence a real type error.

## Edge Functions

- Each function has a `deno.json` import map where needed.
- Deploy with the intended `verify_jwt` setting and confirm it matches
  `supabase/config.toml`.
- A webhook must use `verify_jwt = false` and validate the provider signature.
- Never deploy a function with a service-role key exposed to the client.
- Test the unauthenticated, authenticated, and privileged paths.

## EAS Build Profiles

| Profile | Use | Distribution | Channel |
|---|---|---|---|
| `development` | Dev client | Internal | `development` |
| `preview` | Internal preview | Internal | `preview` |
| `production` | Store build | Store | `production` |
| `production-apk` | Android APK | Direct install | `production` |

- EAS CLI must be `>= 18.0.3`.
- `appVersionSource` is `remote`; production auto-increments.
- Submit with the `production` profile.

## OTA Rules

- `runtimeVersion` uses the fingerprint policy.
- OTA is only for JavaScript and asset changes compatible with the current
  fingerprint.
- **Always pass `--environment` (`preview` / `production`) to `eas update`.**
  Without it, `EXPO_PUBLIC_*` values come from the local `.env` instead of the
  EAS environment the installed build was compiled with. On 2026-12-01 that
  shipped a bundle pointing at the wrong LiveKit project and broke every live
  podcast connection until it was republished. The local `.env` client URL was
  aligned the same day, but the flag stays mandatory: only it guarantees the
  values match the installed build.
- After publishing, confirm the endpoint baked into the bundle:
  `grep -a -o "the-menorah-[a-z0-9]*\.livekit\.cloud" dist/_expo/static/js/android/*.hbc`.
- Any native dependency, config plugin, permission, or native code change
  requires a new build.
- Test the production channel after a build, not only the development client.
- Keep a rollback path to the previous build or update.

## Release Checklist

1. `npm test`, `npm run typecheck`, and `npm run lint` pass.
2. Manual QA matrix is complete on Android and iOS.
3. Migrations are applied and verified by reading policies back.
4. Edge functions are deployed with the intended `verify_jwt` settings.
5. A production build is created with EAS.
6. The build is smoke-tested against the production Supabase project.
7. The OTA channel is verified.
8. Known gaps and the release state are recorded in `specs/roadmap.md`.

## Secrets And Artifacts

- Do not commit service-role keys, LiveKit API secrets, S3 secrets, bot
  secrets, or signing credentials.
- The client may contain the Supabase URL and publishable key only.
- Do not attach `.env` files or build credentials to a report or issue.
- Redact tokens and user identifiers from logs.

## Related Documents

- `specs/tech-stack.md` — full tooling and release configuration.
- `.agents/rules/auth-and-sessions.md` — role matrix.
- `.agents/rules/livekit-and-recordings.md` — recording test cases.
- `specs/features/README.md` — definition of done.
