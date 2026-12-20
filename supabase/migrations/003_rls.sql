-- CampusDrive 003: Row Level Security policies (hardened)
-- Run this file after 002_functions.sql.
-- Safe to re-run: it first drops every policy on the 8 app tables.
--
-- Security model:
--   * Clients (anon key + user token) get READ-ONLY access, limited by RLS.
--   * Clients have no INSERT or DELETE privilege on any app table, and UPDATE
--     only on two profile columns (full_name, avatar_url).
--   * All other writes go through the backend. The backend checks login,
--     membership, role, file type, quota, versions and share expiry, then writes
--     with the service-role key (which bypasses RLS).
--   * The only write RPCs open to clients are the validated SECURITY DEFINER
--     functions create_tenant(name) and join_tenant(code).
--   * Activity logs are written by the backend only and never changed.
--   * Storage objects are backend-only; see 004_storage.sql.

alter table public.profiles enable row level security;
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
alter table public.invite_codes enable row level security;
alter table public.files enable row level security;
alter table public.file_versions enable row level security;
alter table public.share_links enable row level security;
alter table public.activity_logs enable row level security;

-- ---------------------------------------------------------------------------
-- Drop old policies on app tables (makes this file safe to re-run)
-- ---------------------------------------------------------------------------
do $$
declare
  p record;
begin
  for p in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in (
        'profiles', 'tenants', 'tenant_members', 'invite_codes',
        'files', 'file_versions', 'share_links', 'activity_logs'
      )
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles: read own row and teammates' rows; update own row only
-- ---------------------------------------------------------------------------
create policy profiles_select_self_or_teammate
  on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_tenant_with(id));

create policy profiles_update_self
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- tenants: members can read. Create via create_tenant(). No client writes.
-- storage_used_bytes, owner_id and name are changed by the backend only.
-- ---------------------------------------------------------------------------
create policy tenants_select_member
  on public.tenants for select to authenticated
  using (public.is_tenant_member(id));

-- ---------------------------------------------------------------------------
-- tenant_members: members can read. Join via join_tenant(). Owner writes via backend.
-- ---------------------------------------------------------------------------
create policy tenant_members_select_member
  on public.tenant_members for select to authenticated
  using (public.is_tenant_member(tenant_id));

-- ---------------------------------------------------------------------------
-- invite_codes: owner can read. Create/revoke via backend only.
-- ---------------------------------------------------------------------------
create policy invite_codes_select_owner
  on public.invite_codes for select to authenticated
  using (public.is_tenant_owner(tenant_id));

-- ---------------------------------------------------------------------------
-- files: members can read. Upload/delete via backend only (type, quota).
-- ---------------------------------------------------------------------------
create policy files_select_member
  on public.files for select to authenticated
  using (public.is_tenant_member(tenant_id));

-- ---------------------------------------------------------------------------
-- file_versions: members can read. Versions and restore via backend only.
-- ---------------------------------------------------------------------------
create policy file_versions_select_member
  on public.file_versions for select to authenticated
  using (public.is_tenant_member(tenant_id));

-- ---------------------------------------------------------------------------
-- share_links: members can read. Create/revoke via backend only, so the
-- server sets expires_at (now + 10 minutes) and the token.
-- ---------------------------------------------------------------------------
create policy share_links_select_member
  on public.share_links for select to authenticated
  using (public.is_tenant_member(tenant_id));

-- ---------------------------------------------------------------------------
-- activity_logs: members can read. Backend writes only. No update or delete.
-- ---------------------------------------------------------------------------
create policy activity_logs_select_member
  on public.activity_logs for select to authenticated
  using (public.is_tenant_member(tenant_id));

-- ---------------------------------------------------------------------------
-- Table, column and sequence privileges (only the 8 app tables)
-- ---------------------------------------------------------------------------
-- anon and authenticated get nothing by default. This also removes the broad
-- default grants Supabase adds to new tables in schema public.
revoke all on table
  public.profiles, public.tenants, public.tenant_members, public.invite_codes,
  public.files, public.file_versions, public.share_links, public.activity_logs
from anon, authenticated;
revoke usage, select on sequence public.activity_logs_id_seq from anon, authenticated;

-- authenticated: SELECT only on app tables (RLS still filters rows).
grant select on table
  public.profiles, public.tenants, public.tenant_members, public.invite_codes,
  public.files, public.file_versions, public.share_links, public.activity_logs
to authenticated;

-- A user may change only these two profile columns.
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- The backend service role needs read/write access to app tables after its checks.
grant select, insert, update, delete on table
  public.profiles, public.tenants, public.tenant_members, public.invite_codes,
  public.files, public.file_versions, public.share_links, public.activity_logs
to service_role;
grant usage, select on sequence public.activity_logs_id_seq to service_role;

notify pgrst, 'reload schema';
