# Verification — Testing Baseline

**Status:** Complete (first slice)
**Verified:** 2026-11-22
**Roadmap phase:** Phase 9 — Spec-Driven Foundation And Quality

## Evidence

### Dependencies

Added to `devDependencies`:

- `jest@^29.7.0`
- `jest-expo@~54.0.18`
- `@types/jest@^29.5.14`
- `@testing-library/react-native@^13.3.3`
- `react-test-renderer@19.1.0`

No runtime or native dependency was added.

### Scripts

- `npm test` → `jest`
- `npm run test:watch` → `jest --watch`
- `npm run typecheck` → `tsc --noEmit`

### Configuration

- `jest.config.js` uses the `jest-expo` preset, maps `^@/(.*)$` to the repo
  root, loads `jest.setup.js`, and ignores `supabase/functions/`.
- `jest.setup.js` mocks `expo-secure-store` with deterministic async functions.

### Tests

| File | Coverage |
|---|---|
| `lib/formatters.test.ts` | Duration padding, zero/NaN, fractional seconds, date output |
| `lib/recording-ui.test.ts` | Known, unknown, empty, null, and undefined playlists |
| `schemas/auth-schemas.test.ts` | Valid login/signup, invalid email, empty password, short password, mismatched confirmation, empty name |
| `store/authStore.test.ts` | Loading start, guest persistence, guest restore, missing-choice fallback, read-failure fallback, session priority, guest-preserving `clearAuth`, forced sign-out, member sign-out |

## Results

```text
Test Suites: 4 passed, 4 total
Tests:       23 passed, 23 total
```

- `npx tsc --noEmit` — passed with no output.
- `npm run lint` — exited 0 with 32 pre-existing warnings and 0 errors.
- Mutation spot-check: changing `'0:59'` to `'0:58'` in
  `lib/formatters.test.ts` made the suite fail as expected. The file was
  restored and the working tree is clean.

## Defect Found And Fixed

The first auth-store run failed because `store/authStore.ts` exposed `isGuest`
as a getter. Zustand merges updates with `Object.assign`, which evaluates the
getter once and stores a stale boolean. Nothing in the app read the field; all
screens derive guest state from `authStatus`. The getter and the `AuthType`
field were removed, the docs now describe the selector pattern the code
actually uses, and the tests assert `authStatus` instead.

This was a latent correctness bug in the documented shared guest check, not
only a test artifact.

## How To Re-Verify

```powershell
npm test -- --runInBand
npx tsc --noEmit
npm run lint
```

To confirm the suite is not a no-op, temporarily invert one expectation (for
example, change `'0:59'` to `'0:58'` in `lib/formatters.test.ts`) and confirm
`npm test` fails, then restore it.

## Known Gaps

- No component or screen tests yet. `RecordingItem`, `GuestLiveStreamCard`,
  profile variants, and route guards still need rendering tests.
- No RLS integration test against an impersonated `anon` or `authenticated`
  role.
- No edge-function contract tests.
- No CI workflow. The scripts are ready for one.
- `supabase/functions/**` remains excluded from the root TypeScript project.
- Lint warnings are not yet resolved.
