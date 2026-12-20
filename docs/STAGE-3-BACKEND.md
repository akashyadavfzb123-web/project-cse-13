# CampusDrive — Stage 3 Backend

Express API in `backend/`. All data goes to Supabase (Auth, Postgres, Storage).

## Run

```bash
cd backend
cp .env.example .env   # fill the values below
npm run dev            # http://127.0.0.1:4000
```

Required in `backend/.env`:

| Name | What to put |
|---|---|
| `PORT` | `4000` (local) |
| `NODE_ENV` | `development` (local), `production` on Render |
| `FRONTEND_URL` | `http://localhost:5173`; add the Vercel URL later, comma separated |
| `SUPABASE_URL` | Supabase Project Settings > API > Project URL |
| `SUPABASE_ANON_KEY` | Supabase Project Settings > API > anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase Project Settings > API > service_role key (secret, backend only) |
| `SUPABASE_STORAGE_BUCKET` | `campusdrive` |
| `ROLL_NO` | your college roll number (shown by `GET /health`) |
| `COMMIT` | `dev` locally, or the short git hash when deployed |

Optional: `HOST`. The server uses `0.0.0.0` when `NODE_ENV=production`, else `127.0.0.1`.

## Endpoints

Public: `GET /health`, `GET /api/config`, `POST /api/auth/signup`, `POST /api/auth/login`.
All other routes need `Authorization: Bearer <supabase access token>`.

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/health` | public | `{ status, roll_no, problem: 3, commit }` |
| GET | `/api/config` | public | Quota, share expiry, max versions, allowed types, invite rules |
| POST | `/api/auth/signup` | public | Body `{ email, password, full_name }`; profile is made by DB trigger |
| POST | `/api/auth/login` | public | Body `{ email, password }`; returns `{ user, session }` |
| POST | `/api/auth/logout` | logged in | Ends the current Supabase session |
| GET | `/api/me` | logged in | `{ profile, tenants }` |
| PATCH | `/api/me` | logged in | Body `{ full_name?, avatar_url? }` |
| GET | `/api/tenants` | logged in | My tenants with role |
| POST | `/api/tenants` | logged in | Body `{ name }`; caller becomes owner |
| POST | `/api/tenants/join` | logged in | Body `{ code }`; returns `{ tenant }` |
| GET | `/api/tenants/:id` | member | Tenant details and `my_role` |
| PATCH | `/api/tenants/:id` | owner | Body `{ name }` |
| DELETE | `/api/tenants/:id` | owner | Deletes rows and storage objects |
| GET | `/api/tenants/:id/usage` | member | `{ usage }` with limit, used, remaining, percent |
| GET | `/api/tenants/:id/members` | member | `{ members }` |
| DELETE | `/api/tenants/:id/members/:userId` | owner | Remove a member (not the owner) |
| GET | `/api/tenants/:id/invites` | owner | `{ invites }` |
| POST | `/api/tenants/:id/invites` | owner | `{ invite }` with 8-char code, 7-day expiry, 50 uses |
| DELETE | `/api/tenants/:id/invites/:inviteId` | owner | Revoke a code |
| POST | `/api/files` | member | Multipart `tenant_id`, `file`; same name makes a new version; max 3 versions |
| GET | `/api/files` | member | Query `tenant_id`, `search`, `type`, `sort` (recent/oldest/name/size), `limit` (1-200). A bad `sort`, `type` or repeated query value returns 400. |
| GET | `/api/files/recent` | member | Latest 20 files in the tenant |
| GET | `/api/files/:id` | member | `{ file }` with uploader name |
| GET | `/api/files/:id/download` | member | File bytes as attachment |
| GET | `/api/files/:id/versions` | member | `{ versions }`, newest first |
| DELETE | `/api/files/:id` | member | Deletes file, all versions, storage objects; returns new usage |

Error format: `{ error: "CODE", message: "..." }` plus extra fields for quota (413).
Cross-tenant file IDs return 404. Non-members get 403. Member on owner route gets 403 `OWNER_ONLY`.
Auth routes are rate limited to 30 requests per 15 minutes per IP.

## Checks done

- `node --check` on all `backend/src/**/*.js` files: pass.
- Boot with dummy env on `127.0.0.1:4000`: `/health`, `/api/config`, 401 on no token, 401 on bad token, 404 unknown route, 400 bad JSON, 415 bad charset, CORS allow/deny: pass.
- Missing env at boot exits with code 1 and a clear message: pass. Bad `PORT` also stops startup with a clear message.
- Not yet checked against real Supabase (need the project keys and migrations run).
