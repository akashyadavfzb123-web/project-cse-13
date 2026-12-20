-- CampusDrive 006: SHA-256 dedup storage sharing
-- Run this file after 005_share_revocation.sql. Safe to re-run.
--
-- Two versions in the same tenant can now point at one stored object when
-- their content has the same SHA-256. The backend removes a stored object
-- only when no file_versions row points at it any more.

alter table public.file_versions
  drop constraint if exists file_versions_storage_path_key;

create index if not exists file_versions_storage_path_idx
  on public.file_versions (storage_path);

notify pgrst, 'reload schema';
