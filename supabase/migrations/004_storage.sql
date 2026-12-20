-- CampusDrive 004: private storage bucket (backend-only access)
-- Run this file after 003_rls.sql. Safe to re-run.
--
-- Bucket is PRIVATE. Object path: <tenant_id>/<file_id>/<version_id>.<ext>
--
-- All storage reads and writes go through the backend with the service-role key.
-- The backend checks membership and quota before it uploads, and it streams or
-- signs downloads only after a membership check.
-- No policy is created for anon or authenticated on storage.objects, so RLS
-- denies every direct client read/write. A user with the anon key and a valid
-- token cannot bypass the backend to upload, replace or delete objects.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'campusdrive',
  'campusdrive',
  false,
  15728640, -- 15 MB. Must equal SYSTEM.storageQuotaBytes in backend/src/config/system.js
  array[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Remove earlier direct-client storage policies for this bucket (safe re-run).
do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname like 'campusdrive_%'
  loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
