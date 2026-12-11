# Plan — Testing Baseline

**Roadmap phase:** Phase 9 — Spec-Driven Foundation And Quality

## Approach

Install the Expo-matched `jest-expo` preset, Jest 29, and React Native Testing
Library 13. Add a minimal Jest configuration with the `@/` alias and a setup
file that mocks SecureStore. Start with pure logic and the Zustand auth store,
because those tests are deterministic and do not need native rendering.

Rejected alternative: start with rendered screen tests. The router, NativeWind,
LiveKit, and FlashList boundaries would dominate the first slice and make the
initial suite fragile before the basics are covered.

## Steps

1. Add development dependencies:
   - `jest@^29.7.0`
   - `jest-expo@~54.0.18`
   - `@types/jest@^29.5.14`
   - `@testing-library/react-native@^13.3.3`
   - `react-test-renderer@19.1.0`
2. Add scripts: `test`, `test:watch`, and `typecheck`.
3. Add a `jest` configuration with:
   - `preset: "jest-expo"`;
   - `moduleNameMapper` for `^@/(.*)$`;
   - a setup file that mocks `expo-secure-store`.
4. Add `lib/formatters.test.ts`.
5. Add `lib/recording-ui.test.ts`.
6. Add `schemas/auth-schemas.test.ts`.
7. Add `store/authStore.test.ts` with mocked Supabase and SecureStore.
8. Run `npm test`, `npx tsc --noEmit`, and `npm run lint`.
9. Write `verification.md` and update the roadmap Phase 9 status.

## File Allowlist

- `package.json`
- `package-lock.json`
- `jest.config.js`
- `jest.setup.js` (or `jest.setup.ts`)
- `lib/formatters.test.ts`
- `lib/recording-ui.test.ts`
- `schemas/auth-schemas.test.ts`
- `store/authStore.test.ts`
- `specs/features/testing-baseline/frame.md`
- `specs/features/testing-baseline/plan.md`
- `specs/features/testing-baseline/verification.md`
- `specs/roadmap.md`

No application source files are modified by this plan.

## Verification

- `npm test` — all suites pass.
- `npm test -- --coverage` — optional; not a gate yet.
- `npx tsc --noEmit` — clean.
- `npm run lint` — exits 0.
- Manually confirm the tests fail when an assertion is inverted (spot check one
  test) so the suite is not a no-op.

## Rollback

Remove the five development dependencies, the three scripts, and the Jest
configuration, then delete the four test files and the setup file. No runtime
code or data is affected.

## Risks

- Jest 29 with React 19 can require `react-test-renderer@19.1.0`. `jest-expo`
  already pins that version.
- The auth store reads SecureStore during tests only when a test calls
  `enterGuestMode` or `restoreGuestChoice`; the setup mock must be reset between
  tests.
- `expo lint` currently reports 32 warnings and exits 0. Warnings are not a gate
  for this slice.
