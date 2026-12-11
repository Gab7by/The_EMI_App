# Mission

## The problem

A faith community needs one place to gather for live teaching, replay what was
taught, share testimonies, grow through discipleship, and give. Today that
life is spread across live audio tools, messaging apps, recording links, and
static pages. Each hand-off loses context, and the people who most need an
open door are asked to create an account before they can see anything.

The app also has a reliability problem that only appears after a session ends:
recordings can get stuck in a non-final state, files can outlive their database
rows, and the library can promise a recording that cannot be played. A
community archive is only useful if every session reliably becomes a durable,
playable recording.

## Who we are

We are the maintainers of **The Menorah** (repository: `The_EMI_App`). We build
the mobile app, the Supabase backend, and the LiveKit live-audio tooling that
serve a faith community. We are responsible for both the member experience and
the operational path that lets a host run a session without manual database
repair.

This document is written primarily for contributors and AI agents working in
this repository. It explains why the product exists so that implementation
choices stay aligned with the community it serves.

## What we are building

The Menorah is a mobile-first community app with three explicit experiences:

- **Guest** — a visitor with no Supabase session who chose to skip the welcome
  page. Guests can browse Home, Library metadata, Giving, Discipleship, and
  public testimonies. They can see that a public session is live, but they
  cannot play recordings, join a live room, post, or write any data.
- **Member** — a signed-in user with a `profiles` row. Members can listen live,
  take part in chat, request to speak, replay published recordings, comment on
  testimonies, and use the rest of the signed-in experience.
- **Admin / host** — a member whose profile role is `admin`. Admins can create
  sessions, manage participants, music, and speakers, start and stop
  recording, publish recordings, and manage community content. The long-term
  intent is that host controls belong to the host of that specific session,
  not merely to anyone with the admin role.

The technology is described in `specs/tech-stack.md`; the delivery history and
next phases are in `specs/roadmap.md`.

## How the solution works

- **Expo and React Native** deliver one codebase for Android and iOS, with
  Expo Router handling file-based navigation and route groups.
- **Supabase** provides authentication, Postgres, row-level security, storage,
  and Deno edge functions.
- **LiveKit** provides real-time audio rooms, speaker permissions, and room
  composite egress for recording.
- **The backend, not the client, is the source of truth for access.** Route
  guards shape the experience; RLS policies and edge-function checks enforce
  it.

Guests are a first-class audience, not a broken signed-in state. A guest can
explore enough of the app to understand what the community offers, and every
guest CTA leads to the same shared Join action.

## What we are aiming for

1. **Remove the account wall without weakening security.** A visitor can
   explore public content immediately, while playback, joining, and writing
   remain protected.
2. **Make live sessions operationally reliable.** Starting, stopping, and
   ending a session should not depend on a single client staying alive.
3. **Preserve every teaching as a durable recording.** A finished session
   should produce a completed row, a playable file, and a clear library entry,
   including sessions that exceed a single recording segment.
4. **Enforce access in the backend.** No anonymous writes. No reliance on a
   hidden button. Admin actions are checked server-side.
5. **Make delivery spec-driven and verifiable.** Every feature has a frame, a
   plan, and a verification record before it is considered done.
6. **Keep the app usable on ordinary devices and networks.** Audio routing,
   background playback, large downloads, and permission handling are part of
   the product, not an afterthought.

## What success looks like

- A first-time visitor can reach Home, browse public content, and understand
  how to join without creating an account.
- A guest cannot play a recording, join a live room, obtain a stream token, or
  write to the database, even by calling the backend directly.
- A member can join a live session, hear the room, participate in chat, and
  replay a published recording later.
- A host can run a session end-to-end — create it, manage speakers and music,
  record it, end it, and publish the result — without manual database repair.
- Every session either becomes a playable recording or leaves a recorded,
  diagnosable failure reason.
- No table or bucket used by the app is left without row-level security, and no
  anonymous write policy exists.
- Every shipped feature has `frame.md`, `plan.md`, and `verification.md`, and
  the roadmap reflects its real status.
- Production builds ship through EAS with a tested OTA path.

## What we are not

- We are not building a general-purpose social network.
- We are not replacing in-person gathering; the app extends it.
- We are not a web-first product. Web output exists, but mobile is the primary
  experience.
- We are not opening anonymous writes, public recording files, or client-side
  role checks as a shortcut.
- We are not a general-purpose media platform. The library exists to preserve
  this community's teaching.

## Principles

- **Guest-first, not guest-only.** Guests get a real experience; members get
  the full one.
- **Security in the backend.** The UI can hide an action; only RLS and edge
  functions can deny it.
- **Spec before code.** A feature starts with a frame and an approved plan.
- **Preserve what works.** Signed-in and admin behavior must not regress when
  adding a guest path.
- **Reversible changes.** Migrations and destructive operations ship with a
  rollback or a documented recovery path.
- **Evidence over assumption.** Verification records state what was actually
  checked, including known gaps and superseding changes.
