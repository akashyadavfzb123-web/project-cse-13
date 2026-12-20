-- CampusDrive 005: share link revocation
-- Run this file after 004_storage.sql. Safe to re-run.
--
-- Share links are revoked by setting revoked_at. The public download route
-- returns 403 when revoked_at is set and 410 when expires_at has passed.
-- Table-level SELECT grants from 003 already cover this new column.

alter table public.share_links
  add column if not exists revoked_at timestamptz;

create index if not exists share_links_tenant_active_idx
  on public.share_links (tenant_id, expires_at)
  where revoked_at is null;

notify pgrst, 'reload schema';
