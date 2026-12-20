# Stage 8: Bonus features

Tested on 20 Dec 2026 on the real Supabase project, local backend and Vite frontend.

## 1. SHA-256 dedup

- Upload computes SHA-256 before storing.
- If the same tenant already has a `file_versions` row with the same SHA-256, the
  new version points at the existing stored object. No second object is uploaded.
- Response has `deduplicated: true/false`, and the upload activity log stores it in `metadata`.
- Upload deltas: `deduplicated` in the response; upload toast says when no extra space was used.
- Shared objects are removed only when no `file_versions` row points at them any more:
  - pruning old versions keeps an object that a surviving version still uses
  - deleting a file keeps an object that another file still uses
  - deleting a tenant removes each object path once.
- Quota still counts every version row, as required ("all versions count"). Dedup saves
  bucket storage, not quota.
- Migration: `supabase/migrations/006_file_dedup.sql` (drops the unique constraint on
  `file_versions.storage_path` and adds a normal index). Applied in Supabase SQL Editor.

### Dedup test result: 24 / 24 pass

- Fresh upload: `deduplicated: false`, adds 1 storage object, usage increases.
- Same content under a new name: `deduplicated: true`, no new storage object.
- New content for an existing name: `deduplicated: false`, adds 1 object.
- Delete the duplicate file: shared object stays; restoring and downloading the first
  file's version that shares it still returns correct bytes.
- File with versions Z, W, Z(dedup), Q: v4 prunes v1, but the Z object stays because
  v3 uses it. Restoring v3 and downloading returns Z.
- Upload logs record `deduplicated` and `pruned_versions`.
- Cleanup of test files restores object count (2) and usage (101 B). Original file still downloads.

## 2. Usage chart

- New endpoint: `GET /api/tenants/:id/usage/breakdown` (member only). Returns total bytes,
  bytes and version count for each allowed file type, and the top 5 files by stored size.
- Storage page shows two CSS bar charts: "Storage by file type" and "Top files by stored size".
- No chart library added. Counts match the quota rule (every stored version counts).
- UI check on real data: PDF 101 B, 2 versions, top file `cd_test.pdf`.

## 3. PDF and image preview

- File details page has a "Preview file" button for PDF, PNG and JPG.
- It loads the current version through the authenticated download endpoint into a browser
  blob URL: PDF in an iframe, PNG/JPG in an image. No public URL is created.
- DOCX shows a note that preview is available for PDF, PNG and JPG only.
- Preview load appears as a `file.download` activity row.
- UI checks: PDF opened in iframe with a blob URL; PNG image loaded with `naturalWidth = 1`.

## 4. Optional AI tags

Not added. It needs an AI provider API key, and tags must not be faked without one.
No matching ready-made tagging API was returned by the service lookup. This can be
added later when a provider key is provided.

## Files changed

- `supabase/migrations/006_file_dedup.sql` (new)
- `backend/src/services/fileService.js` (dedup, reference-aware prune/delete)
- `backend/src/services/quotaService.js` (`getUsageBreakdown`)
- `backend/src/services/tenantService.js` (unique paths on tenant delete)
- `backend/src/routes/tenant.routes.js` (breakdown route)
- `frontend/src/pages/StorageUsage.jsx` (usage chart)
- `frontend/src/pages/FileDetails.jsx` (preview)
- `frontend/src/components/files/UploadButton.jsx` (dedup toast)
- `docs/STAGE-8-BONUS.md` (this file)

## Checks

- Backend: `node --check` on all files passed.
- Frontend: `npm run build` passed.
- Dedup script: 24 / 24 passed; test files deleted afterwards.
- UI: Storage chart and PDF/PNG preview checked in the preview browser.
- Not checked in UI: dedup toast message and DOCX preview note. The backend dedup flag
  and the DOCX condition were checked in code and API tests only.
