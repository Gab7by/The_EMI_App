# Database And RLS Rules

Applies to schema changes, RLS policies, storage policies, migrations, and any
data cleanup. Read `specs/tech-stack.md` for the current table and bucket
inventory.

## Hard Rules

1. Every app table has row-level security enabled.
2. Anonymous users get `SELECT` only, only for explicitly approved public
   content.
3. No anonymous `INSERT`, `UPDATE`, or `DELETE` policy exists anywhere.
4. The `recordings` bucket is private. Authenticated users may read it; only
   admins may delete from it.
5. The service-role key exists only in edge-function environment variables.
6. Schema and policy changes go through a new timestamped migration. Never edit
   an applied migration.
7. Destructive data or storage operations require explicit human approval and a
   documented recovery path.
8. Do not assume the repository migrations match the live database. Read the
   live policies first.

## Migration Workflow

1. Inspect the current live schema and policies.
2. Write a new file in `supabase/migrations/` named
   `YYYYMMDDHHMMSS_short_description.sql`.
3. Use `drop policy if exists` before creating a policy with the same name.
4. Add a comment explaining why each policy exists.
5. Add a rollback note at the bottom.
6. Have a human review and apply it.
7. Read the policies back and record the result.
8. Update `specs/tech-stack.md` and the relevant feature `verification.md` if
   the model changed.

Do not run write SQL through a read-only inspection workflow. Do not apply a
migration from an agent session unless the user explicitly asks for that
action.

## Policy Patterns

### Public read, reviewed content

```sql
create policy "Anonymous can read <content>"
on public.<table>
for select
to public
using (true);
```

Use this only for content that is intentionally public and reviewed. Do not use
it for sessions, participants, messages, profiles with private fields, or
recordings.

### Published, ended recordings

```sql
create policy "Anonymous can read published recordings"
on public.podcast_recordings
for select
to public
using (
  publish = true
  and exists (
    select 1
    from public.live_podcasts lp
    where lp.id = podcast_recordings.podcast_id
      and lp.status = 'ended'
  )
);
```

The podcast status is `ended`, not `completed`. `completed` applies to
`podcast_recordings.status`.

### Owner write

```sql
create policy "Users can update their own rows"
on public.<table>
for update
to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
```

### Admin write

```sql
create policy "Admins can manage <table>"
on public.<table>
for all
to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
)
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);
```

### Storage

```sql
create policy "Admins can delete recording files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'recordings'
  and exists (
    select 1
    from public.profiles p
    where p.id = auth.uid() and p.role = 'admin'
  )
);
```

Storage policies must always include `bucket_id`. Never open the `recordings`
bucket to `anon`.

## Verification

Read the live policies:

```sql
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;
```

Then confirm:

- Every table used by the app has RLS enabled.
- Anonymous SELECT exists only on the approved list.
- No anonymous write policy exists.
- Permissive policies do not combine into a broader grant than intended.
- The `recordings` bucket has no anonymous read.
- A direct anonymous write attempt fails, not just a hidden button.

If possible, verify by impersonating roles in a controlled SQL session rather
than relying on the app UI.

## Common Mistakes

- `to public` includes `anon`. It is not "public content only."
- `auth.uid() is not null` is effectively authenticated-only, even when the
  policy says `to public`.
- Permissive policies combine with `OR`. A new narrow policy does not cancel an
  older broad one.
- `podcast_recordings.publish` defaults to `false`. A policy that only allows
  `publish = true` hides new rows from admins too unless a separate admin
  policy exists.
- `live_podcasts.status` is `ended`, not `completed`.
- The repo migration history is incomplete. `20261021070246` is an example of a
  policy applied outside the repo.
- The recorded `live_podcasts` guest policy checks `is_public` and `status` but
  not `is_unlisted`. Confirm the live policy and close the gap in RLS rather
  than only in the app query.
- `get-recording-url` is stale in the repo. Do not treat its presence as
  approval for anonymous playback.

## Current Security Follow-Ups

- `livekit-stop-recording` lacks admin/host authorization.
- `get-recording-url` code and config remain after the deployed function was
  removed.
- `lib/supabase.ts` hardcodes the project URL and publishable key.
- Testimonies have no approval flag; all rows are public.
- `profiles` is fully readable to anonymous users.

See `specs/roadmap.md` Phase 8 and Phase 11 for status.

## Related Documents

- `specs/tech-stack.md` — backend inventory, storage table, known gaps.
- `specs/features/guest-data-access/verification.md` — current guest policy
  state.
- `.agents/rules/auth-and-sessions.md` — role and host rules.
