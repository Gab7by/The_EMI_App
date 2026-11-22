# AGENTS.md

The Menorah (repository `The_EMI_App`) is a mobile-first community app for live
teaching, recordings, testimonies, discipleship, and giving. It is built with
Expo/React Native, Supabase, and LiveKit.

This file is the entry point. Keep it lean; put detail in the linked documents.

## Read First

1. `specs/mission.md` — why the product exists and what success means.
2. `specs/tech-stack.md` — tooling, backend, security, testing, and release.
3. `specs/roadmap.md` — completed phases, current work, and open decisions.
4. `specs/features/README.md` — the feature triad and definition of done.
5. The relevant rule file under `.agents/rules/`.

## Non-Negotiables

- Preserve guest, member, and admin behavior. Guests browse public content but
  cannot play recordings, join a live room, obtain a token, or write data.
- Route guards are UX only. Enforce access in RLS and edge functions.
- No anonymous INSERT, UPDATE, or DELETE policy, anywhere.
- The `recordings` bucket stays private: authenticated read, admin delete.
- Never put a service-role key or other secret in the client.
- Schema and policy changes go through new timestamped migrations. Never edit
  an applied migration.
- Do not edit or delete user data or storage files without explicit approval
  and a recovery path.
- Do not expose a LiveKit room name or token to a guest.
- Do not re-enable guest recording playback or the stale `get-recording-url`
  function without a security decision and an approved frame.

## Workflow

1. **Frame** — write or update `specs/features/<slug>/frame.md`.
2. **Plan** — write an ordered plan with gates and a file allowlist.
3. **Implement** — only after the frame and plan are approved.
4. **Verify** — tests, typecheck, lint, and the manual QA rows that apply.
5. **Record** — update `verification.md` and the roadmap status.

If reality contradicts the frame or plan, stop and report instead of
improvising.

## Where The Rules Live

| Topic | Document |
|---|---|
| Mission and success | `specs/mission.md` |
| Full tooling and architecture | `specs/tech-stack.md` |
| Phases and open decisions | `specs/roadmap.md` |
| Feature triad template | `specs/features/README.md` |
| Migrations, RLS, storage | `.agents/rules/database-and-rls.md` |
| Auth, guests, roles, hosts | `.agents/rules/auth-and-sessions.md` |
| LiveKit, egress, recordings | `.agents/rules/livekit-and-recordings.md` |
| Screens, styling, guest UI | `.agents/rules/ui-and-navigation.md` |
| Tests, QA, EAS, OTA | `.agents/rules/testing-and-release.md` |

## Definition Of Done

- `frame.md`, `plan.md`, and `verification.md` exist and are current, or the
  feature is a mini feature recorded complete in its phase `INDEX.md`.
- Tests cover the new logic and the guest/member/admin branches.
- `npm test`, `npm run typecheck`, and `npm run lint` pass.
- The relevant manual QA rows are checked.
- Migrations have a rollback note and were applied deliberately.
- The roadmap phase status is updated.
- No security regression was introduced.

## Agent Guardrails

- Never implement without an explicit instruction from the user. Frames, plans,
  questions, exploration, and decision summaries are analysis; implementation
  follows only when the user explicitly directs it.

## Stop And Ask

Ask before:

- changing schema, RLS, storage policies, or auth behavior;
- deleting or rewriting data, storage objects, or migrations;
- adding a native dependency, config plugin, or permission;
- changing guest playback, join, or recording behavior;
- implementing recording rotation or changing the 3-hour egress behavior;
- exposing a new edge function or changing `verify_jwt`.

## Current Open Decision

Automatic recording rotation at the 3-hour egress cap is **not decided**. See
`specs/roadmap.md` → "Open Decisions — Recording Rotation" before touching
egress rotation.

## Historical Specs

`specs/features/guest-session-routing/`,
`specs/features/guest-data-access/`, and
`specs/features/guest-ui-and-join-prompts/` were migrated from the former
`tasks/` directory. Their frames and plans are historical; their
`verification.md` files describe the current behavior, including superseded
changes.
