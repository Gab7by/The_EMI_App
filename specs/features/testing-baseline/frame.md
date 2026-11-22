# Frame — Testing Baseline

**Status:** In progress
**Roadmap phase:** Phase 9 — Spec-Driven Foundation And Quality
**Started:** 2026-11-22

## Problem

The repository has no automated test suite. `npm run lint` is the only
automated quality check, and type checking is run manually. The guest, member,
and admin branches that this project now treats as first-class have no
regression protection. A future change to the auth state machine, the guest
lock overlay, or the recording date formatter can break production behavior
without any signal before a device test.

## Outcome

- Jest and `jest-expo` are configured with React Native Testing Library.
- `package.json` exposes `test`, `test:watch`, and `typecheck` scripts.
- The first deterministic unit tests cover the auth state machine, auth form
  schemas, recording formatters, and playlist color helpers.
- Supabase, SecureStore, and LiveKit are mocked. No test contacts a live
  project, bucket, or room.
- `npm test`, `npm run typecheck`, and `npm run lint` pass.

## Scope

- Development dependencies and scripts.
- Jest configuration and a small test setup file.
- Unit tests for pure logic and the Zustand auth store.
- A short verification record with the exact commands used.

## Out Of Scope

- Component tests that render Expo Router screens.
- Rendering `RecordingItem` or `GuestLiveStreamCard` in this first slice.
- RLS integration tests against the live database.
- Edge-function contract tests.
- A CI workflow (tracked separately in Phase 9).
- Changing application behavior.

## Constraints

- Only development dependencies may be added. No native dependency, config
  plugin, permission, or runtime package.
- Tests must not use the network, real timers, or a real Supabase project.
- Do not weaken TypeScript strictness or add `any` to silence errors.
- Test files live beside the module as `*.test.ts`.
- The Supabase client and SecureStore are mocked at the module boundary.
- Existing lint warnings are not in scope; `expo lint` must exit successfully.

## Evidence

- `package.json` has no `test`, `test:watch`, or `typecheck` script.
- There is no `jest.config.*`, no `jest` key in `package.json`, and no
  `__tests__/` directory.
- `tsconfig.json` excludes `supabase/functions/**`, so edge functions are not
  typed by the root project.
- `store/authStore.ts` owns the `loading | signed-in | guest | signed-out`
  state machine and the `emi_guest_choice` SecureStore key.
- `lib/formatters.ts`, `lib/recording-ui.ts`, and `schemas/auth-schemas.ts`
  are pure modules with no native dependencies.

## Success Criteria

- A fresh `npm install` followed by `npm test` runs the suite and exits 0.
- The auth-store test proves signed-in priority, guest restoration, guest
  preservation on `clearAuth`, and forced sign-out.
- The schema test proves valid and invalid email, password, and confirm-password
  cases.
- The formatter test proves duration padding, invalid input, and date output.
- `npx tsc --noEmit` and `npm run lint` still pass.

## Risks And Open Questions

- `jest-expo` and React 19 have peer-dependency friction. The repository already
  sets `legacy-peer-deps=true`; install the SDK-matched `jest-expo` version.
- A future component test may need `transformIgnorePatterns` entries for
  LiveKit, NativeWind, or FlashList. That is deferred to the component slice.
- The auth store imports the Supabase client at module load. The test must mock
  `@/lib/supabase` and `expo-secure-store` before importing the store.
