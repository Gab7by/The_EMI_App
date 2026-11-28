# Feature Specs

Every feature in this repository is specified with three artifacts:

```text
specs/features/<slug>/
  frame.md
  plan.md
  verification.md
```

The three files are the **feature triad**. A feature is not ready to implement
until its frame and plan are approved, and it is not done until its verification
record is complete.

## Directory Naming

- Use kebab-case: `guest-session-routing`, not `Guest Session Routing`.
- One feature per directory.
- Keep supporting evidence in the same directory with clear names
  (`approved-list.md`, `investigation-report.md`, `recordings-report.md`).
- Link the feature to a phase in `specs/roadmap.md`.

## `frame.md`

The frame defines the problem and the contract. It should answer:

- **Status** — proposed, approved, in progress, done, superseded.
- **Roadmap phase** — the phase this feature belongs to.
- **Problem** — what is wrong or missing today.
- **Outcome** — what will be true when this is done.
- **Scope** — what is included.
- **Out of scope** — what is deliberately excluded.
- **Constraints** — allowed files, data rules, security rules, dependencies.
- **Evidence** — what was observed, and what still needs confirmation.
- **Success criteria** — how a human can tell it worked.
- **Risks and open questions** — what could go wrong or needs a decision.

## `plan.md`

The plan defines how the work will be executed. It should answer:

- **Approach** — the chosen path and the main rejected alternative.
- **Steps** — ordered, checkable steps.
- **Gates** — where a human must approve before continuing.
- **File allowlist** — the exact files the change may touch.
- **Verification** — how each step is checked.
- **Risks and rollback** — how to recover.

Agents must not start a step until the previous step is checked. If reality
contradicts the frame or plan, stop and report instead of improvising.

## `verification.md`

The verification record is the proof of done. It should answer:

- **Status** — complete, partially complete, superseded, or blocked.
- **Date** — when it was verified.
- **Evidence** — commits, migrations, files, tests, and manual checks.
- **What was verified** — the actual behavior observed.
- **Manual QA** — devices, roles, and journeys covered.
- **Known gaps** — what is still missing or deliberately deferred.
- **Superseding changes** — anything that changed the original outcome.
- **How to re-verify** — the smallest reliable check for a future contributor.

Do not record a check as passed unless it was performed. When a later change
supersedes an earlier behavior, keep the historical frame and plan intact and
explain the supersession in `verification.md`.

## Definition Of Done

A feature is done only when:

- `frame.md`, `plan.md`, and `verification.md` exist and are current;
- the roadmap phase status is updated;
- tests cover the new logic and the guest/member/admin branches;
- `npm test`, `npm run typecheck`, and `npm run lint` pass;
- the relevant manual QA rows are checked;
- migrations have a rollback note and were applied deliberately;
- no anonymous write or public recording-file access was introduced.

## Historical Specs

The following features were migrated from the former `tasks/` directory on
2026-11-22. Their `frame.md` and `plan.md` files are preserved as historical
records. Their `verification.md` files describe the current state, including
behavior that was later superseded.

- `guest-session-routing/`
- `guest-data-access/`
- `guest-ui-and-join-prompts/`

---

## Phase Indexes (From Phase 10 Onward)

Starting with Phase 10, phase directories use an `INDEX.md` to track their mini
features.

- Phase 10 — `specs/features/recording-reliability/INDEX.md`
- Phase 11 — `specs/features/library-revamp/INDEX.md`
- Phase 12 — `specs/features/library-ui-ux-bible-versioning/INDEX.md`
- Phase 13 — `specs/features/data-storage-cleanup/INDEX.md`

A big feature gets its own subdirectory with a full triad. A mini or small
feature is implemented directly and recorded complete in the phase index. See
`specs/tech-stack.md` → "Feature Organization And Triads".

## Related Documents

- `specs/mission.md` — product intent and success.
- `specs/tech-stack.md` — tooling, backend, security, testing, release.
- `specs/roadmap.md` — phases and current status.
- `AGENTS.md` — the lean agent entry point.
- `.agents/rules/` — detailed rules for database, auth, LiveKit, UI, testing,
  and release.
