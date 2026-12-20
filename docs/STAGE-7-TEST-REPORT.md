# Stage 7: Manual test checklist and bug fixes

Tested on 20 Dec 2026 against the real Supabase project, local backend on
127.0.0.1:4000, and local Vite frontend on 127.0.0.1:5173.

## Result

All 16 checklist items pass. API checks: 58 non-share checks and 20 share checks.
UI checks and a backend restart check also passed.

## Checklist

| # | Test | Result |
| --- | --- | --- |
| 1 | Signup and login | Pass. Signup works when the Supabase email limit is not hit. When Supabase rate limits confirmation emails, the API now returns 429 `RATE_LIMITED` with a clear message. Login works. |
| 2 | Create tenant, owner role set | Pass. Creator gets role `owner`. |
| 3 | Create invite, second user joins as member | Pass. Invite 201, join 200, role `member`. |
| 4 | Owner-only action blocked for member | Pass. Invite create, rename, delete tenant, remove member all return 403 `OWNER_ONLY` for a member. |
| 5 | Upload PDF, PNG, JPG, DOCX | Pass. All four types 201 with real content bytes. |
| 6 | Upload TXT rejected | Pass. 400 `INVALID_FILE_TYPE`. A fake PDF with wrong bytes gives 400 `INVALID_FILE_CONTENT`. |
| 7 | Upload above remaining quota rejected | Pass. 413 `QUOTA_EXCEEDED` with exact `limit_bytes`, `used_bytes`, `remaining_bytes`, `requested_bytes`. |
| 8 | Delete file frees storage right away | Pass. Usage drops by the deleted size in the delete response and the usage endpoint. |
| 9 | Same name upload creates versions; v4 removes v1 | Pass. After 4 uploads, versions are 4, 3, 2. v1 row is gone. Quota counts only kept versions. |
| 10 | Restore older version; quota stays correct | Pass. Restored version becomes current, download gives its bytes, quota unchanged. Restoring the current version gives 409. Foreign version gives 404. |
| 11 | Share link downloads before 10 minutes | Pass. Link expires in 600 seconds. Public download 200 with same bytes, file name, and `Cache-Control: no-store`. Share create and public download both appear in activity logs. |
| 12 | Share link returns 410 after 10 minutes | Pass. Expiry was set by the database, then `/s/:token` returned 410 `SHARE_EXPIRED`. Revoked link returns 403 `SHARE_REVOKED`. Invalid tokens return 404. |
| 13 | Cross-tenant access blocked | Pass. File, versions, download, delete, share, restore from another tenant return 404. Usage, activity, file list, shares return 403 `NOT_A_TENANT_MEMBER`. Revoking another tenant's share returns 404. |
| 14 | Activity logs have the required actions and fields | Pass. Logs contain `file.upload`, `file.download` (including public share download with no user), `file.share`, `file.restore`, `file.delete`, `invite.create`, `member.join`. Each row has time, user, action, file name, metadata. Filter, limit, offset work; bad values give 400. |
| 15 | `/health` | Pass. `{"status":"ok","roll_no":"2500320100128","problem":3,"commit":"dev"}`. |
| 16 | Backend restart keeps data | Pass. After restart, login, file list, versions and usage are the same. |

## UI checks

- Shared files page lists active, expired and revoked links with status badges and countdown.
- Share dialog creates a link, shows the URL, copy button and countdown.
- Public `/s/:token` page shows the file and download button. Revoked and expired links show their messages.
- Activity logs page shows real logs from the API.
- Storage page loads real usage.

## Bugs fixed in Stage 7

- `backend/src/routes/auth.routes.js`: Supabase signup email rate limit (429) was mapped to a generic 400. It now returns 429 `RATE_LIMITED` with a clear message.
- `frontend/vite.config.js`: the `/s/` proxy sent browser page loads for `/s/:token` to the backend, so the page downloaded the file instead of opening. HTML requests now get `index.html`; API fetches still go to the backend.

## Manual setup done

- `supabase/migrations/005_share_revocation.sql` run in the Supabase SQL Editor (`revoked_at` column added).

## Test data

Several test users (`stage7.member.*`, `stage7.other.*`), an `Other Org Stage7`
organization, and share links were created in Supabase for these tests. Test
files named `s7-*` were deleted after the checks. The original `cd_test.pdf`
with 2 versions and test share links remain in `Test Org Stage5`.
