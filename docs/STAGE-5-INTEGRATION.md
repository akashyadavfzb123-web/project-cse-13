# Stage 5: Integration and verification with real Supabase

## Setup done

- Supabase project `kjfucinhfbsscpxzigms` created.
- Migrations `001_schema.sql`, `002_functions.sql`, `003_rls.sql`, `004_storage.sql` run in the SQL Editor in order.
- `backend/.env` filled with project URL, anon key, service-role key, storage bucket `campusdrive`, `ROLL_NO=2500320100128`.
- `frontend/.env` filled with project URL and anon key. `VITE_API_URL` is empty for local dev.

## Code fixes in Stage 5

- `backend/src/routes/auth.routes.js`: signup and login now return `503 AUTH_UNAVAILABLE` with a clear message when Supabase cannot be reached. Before, the error was a generic 400 or 401.
- `backend/src/config/env.js`: load `.env` with `override: true`. A stray shell value `PORT=0` blocked backend start. On a host without `.env`, real environment variables still apply.
- `frontend/.env`: corrected values that were pasted into the wrong keys.
- `frontend/src/pages/FileDetails.jsx`: added the missing `UploadButton` import. The page crashed before this fix.

## Checks that passed

| Check | Result |
| --- | --- |
| `GET /health` | 200, `roll_no=2500320100128`, `problem=3` |
| `GET /api/config` through Vite proxy | 200, 15 MB quota, 3 versions, 10 min expiry |
| Signup | 201, user created, email confirmation message |
| Login | 200, session returned |
| `GET /api/me` | 200, profile and tenants |
| Create organization | 201 |
| File list | 200 |
| PDF upload | 201, object stored in bucket `campusdrive` |
| UI login | `/app` loaded, all API calls 200 |
| UI pages | Dashboard, All files, File details, Version history, Recent files, Storage, Members, Organization settings, Profile settings all render with real data |
| UI invite code | `POST /api/tenants/:id/invites` 201, code shown and listed |
| `npm run build` in `frontend` | Pass |

## Not yet covered

- Browser UI upload, download and delete clicks were not done. The backend endpoints for these passed through curl and the pages load their data.
- Pages for shares, activity logs and version restore are Stage 6 placeholders.
- Email confirmation is on in Supabase. A new user must confirm the email before login, or turn off `Confirm email` in Supabase Auth settings.

## Test data left in Supabase

- User `test.stage5@gmail.com` (email confirmed through the admin API).
- Organization `Test Org Stage5` with file `cd_test.pdf` and invite code `YUG2U8KD`.
