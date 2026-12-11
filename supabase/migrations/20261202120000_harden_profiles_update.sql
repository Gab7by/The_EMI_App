-- Migration: 20261202120000_harden_profiles_update.sql
-- Purpose: stop any authenticated user from changing their own `role`.
--
-- Live policy before this migration:
--   "Authenticated users can update own profile"
--   FOR UPDATE TO authenticated
--   USING (auth.uid() = id) WITH CHECK (auth.uid() = id)
--
-- RLS checks the row, not the columns, so `update profiles set role = 'admin'`
-- passed for the owner. That is privilege escalation: every admin RLS policy
-- and every edge function that reads profiles.role trusts this column.
--
-- Revoking table-level UPDATE and granting only the user-editable columns keeps
-- the profile screen working while making `role` (and any future sensitive
-- column) writable only by the service role / dashboard.
--
-- The anon grant is revoked too even though no anon UPDATE policy exists today:
-- the privilege should not be sitting there waiting for a future policy change.
--
-- Rollback:
--   revoke update (full_name, avatar_url) on table public.profiles from authenticated;
--   grant update on table public.profiles to authenticated;
--   grant update on table public.profiles to anon;

revoke update on table public.profiles from authenticated;
revoke update on table public.profiles from anon;

grant update (full_name, avatar_url) on table public.profiles to authenticated;
