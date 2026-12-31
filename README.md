<<<<<<< HEAD
# CampusDrive

Multi-tenant SaaS file vault for **Cloud Hackathon 2026 — Problem 3**.

- **Roll No:** 2500320100128
- **Stack:** React + Vite + Tailwind (frontend), Node.js + Express (backend), Supabase Auth + PostgreSQL + Storage (data layer)
- **Hosting plan:** Vercel (frontend), Render (backend), Supabase (managed services)

> Deployment status: deployment configs are ready. Public URLs will be added here after the first Render and Vercel deploy. Steps are in [docs/STAGE-9-DEPLOYMENT.md](docs/STAGE-9-DEPLOYMENT.md).

## What it does

- **Accounts:** sign up, log in, log out, profile name and avatar.
- **Organizations (tenants):** a user can own or join many organizations. The owner creates invite codes and members join with a code.
- **Roles:** members can upload, download, share, restore and delete files in their organization. Owner-only actions (rename/delete organization, invite codes, remove members) return 403 for members.
- **Files:** upload PDF, PNG, JPG and DOCX. The server checks the extension, size and real file content bytes. List, search by name, filter by type and sort.
- **Versions:** uploading a file with the same name makes a new version. Each file keeps the last 3 versions. An older version can be restored and becomes current.
- **Quota:** 15 MB per organization. Every stored version counts. Over-quota upload returns 413 with exact limit, used, remaining and requested bytes. Deleting a file frees space right away.
- **Sharing:** a member creates a public link for the current version. The link expires in 10 minutes. Expired link returns 410, revoked link returns 403, unknown link returns 404.
- **Activity logs:** upload, download (including public share download), share, restore, delete, invite create and member join are recorded with user, file, action, time and details.
- **Bonus:** SHA-256 dedup (same content in one organization is stored once), storage usage chart by type and top files, and PDF/PNG/JPG preview on the file details page.
- **Multiple organizations per user:** the active organization is kept per browser. Data from another organization is never returned: 404 for foreign file/version/share IDs, 403 for foreign tenant APIs.

All limits come from one backend file: `backend/src/config/system.js`. The frontend reads them from `GET /api/config`.

| Parameter | Value |
| --- | --- |
| Storage quota per organization | 15 MB (15 * 1024 * 1024 bytes) |
| Share link expiry | 10 minutes |
| Max versions per file | 3 |
| Allowed file types | PDF, PNG, JPG, DOCX |
| Invite code | 8 characters, 7 days, 50 uses |

## Architecture

```text
            +----------------------------------------+
            |   Browser (React + Vite + Tailwind)    |
            |   Vercel static site + SPA rewrites    |
            +-------+------------------------+-------+
                    |                        |
     login/signup   |                        | REST /api/*  and  public /s/:token
     (supabase-js,  |                        | Bearer Supabase access token
      anon key)     v                        v
        +----------------------+   +-----------------------------+
        |   Supabase Auth      |   |   Express API (Render)      |
        |   JWT access tokens  |<--|   checks JWT, membership,   |
        +----------+-----------+   |   role, quota, type, share  |
                   |               +------+---------------+------+
                   |                      |               |
                   v                      v               v
        +--------------------+   +-----------------+  +------------------+
        | Supabase Postgres  |   | Supabase Storage|  | Activity logs    |
        | tables + RLS       |   | private bucket  |  | (Postgres)       |
        +--------------------+   | campusdrive     |  +------------------+
                                 +-----------------+
```

- Clients use the anon key and user JWT. RLS gives them read-only access to their rows.
- All writes go through the Express API with the service-role key, after membership, role and input checks.
- The only direct client writes are the validated `create_tenant` and `join_tenant` RPCs and profile name/avatar columns.
- The storage bucket is private. Objects are read and written only by the backend. Share downloads go through the backend.
- The service-role key stays in backend environment variables. It is never in frontend code or the repository.

More diagrams (request flows, share flow, data model) are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Repository layout

```text
.
├── backend/                 Express API
│   ├── src/
│   │   ├── config/          env.js, system.js (central limits)
│   │   ├── lib/             Supabase clients, errors, validation, file checks
│   │   ├── middleware/      auth, tenant membership, upload, error handler
│   │   ├── services/        files, quota, storage, tenants, members, shares, activity
│   │   ├── routes/          health, config, auth, me, tenants, files, shares, public /s
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── frontend/                React + Vite + Tailwind SPA
│   ├── src/
│   │   ├── components/      layout, ui, files (FileTable, ShareDialog, UploadButton)
│   │   ├── context/         Auth, Tenant, Toast
│   │   ├── lib/             api.js, supabase.js, format.js, useConfig.js
│   │   ├── pages/           Landing, Login, Signup, Dashboard, AllFiles, RecentFiles,
│   │   │                    SharedFiles, FileDetails, VersionHistory, StorageUsage,
│   │   │                    ActivityLogs, Members, OrganizationSettings, ProfileSettings,
│   │   │                    CreateOrganization, JoinOrganization, ShareDownload, NotFound
│   │   └── App.jsx
│   ├── .env.example
│   ├── vercel.json          SPA rewrites when Root Directory is frontend
│   └── package.json
├── supabase/migrations/     001_schema .. 006_file_dedup (run in order)
├── docs/                    stage docs, test report, architecture, deployment
├── render.yaml              Render Blueprint for the backend
├── vercel.json              Vercel config for deploying from repo root
└── README.md
```

## Local setup

### 1. Prerequisites

- Node.js 20 or newer (tested on Node 24) and npm
- A free Supabase project
- `psql` is not required. Run SQL files in the Supabase dashboard.

### 2. Database and storage

Open Supabase Dashboard → SQL Editor. Run these files one at a time, in order. Copy one file's full code, paste it, press `Run`, wait for success, then run the next:

1. `supabase/migrations/001_schema.sql`
2. `supabase/migrations/002_functions.sql`
3. `supabase/migrations/003_rls.sql`
4. `supabase/migrations/004_storage.sql`
5. `supabase/migrations/005_share_revocation.sql`
6. `supabase/migrations/006_file_dedup.sql`

For local testing, turning off `Confirm email` in Supabase Auth → Sign In / Providers → Email makes signup log in at once. If it is on, click the email link before login, or confirm the user from the dashboard. Supabase has a small email send limit on the free tier.

### 3. Backend environment

Copy `backend/.env.example` to `backend/.env` and fill it:

| Variable | Required | Example / notes |
| --- | --- | --- |
| `SUPABASE_URL` | yes | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | yes | Publishable / anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Secret / service-role key. Backend only |
| `SUPABASE_STORAGE_BUCKET` | no | `campusdrive` |
| `PORT` | no | `4000` locally. Render sets it in production |
| `NODE_ENV` | no | `development` locally, `production` on Render |
| `HOST` | no | Bind address. Empty means `127.0.0.1` in development and `0.0.0.0` in production. Do not set on Render |
| `FRONTEND_URL` | yes in prod | Comma separated origins, no trailing slash |
| `ROLL_NO` | yes for health | Your roll number, e.g. `2500320100128` |
| `COMMIT` | no | Short commit hash, or `dev` |

Start the backend:

```bash
cd backend
npm install --no-audit --no-fund
npm run dev
```

API: `http://127.0.0.1:4000`. Health check: `curl http://127.0.0.1:4000/health`.

### 4. Frontend environment

Copy `frontend/.env.example` to `frontend/.env` and fill it:

| Variable | Required | Example / notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | yes | Same project URL |
| `VITE_SUPABASE_ANON_KEY` | yes | Same publishable / anon key |
| `VITE_API_URL` | no locally | Empty locally (Vite proxies `/api`, `/health`, `/s/` to port 4000). Set to the Render URL for deployment |

Start the frontend:

```bash
cd frontend
npm install --no-audit --no-fund
npm run dev
```

App: `http://127.0.0.1:5173`.

Never put `SUPABASE_SERVICE_ROLE_KEY` in `frontend/.env` or frontend code. `.env` files are gitignored.

## API overview

All `/api/*` routes need `Authorization: Bearer <supabase access token>`. Everything except `/health`, `/api/config` and `/s/:token` needs login. Tenant routes also check membership.

| Method | Path | Who | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | public | `{ status, roll_no, problem: 3, commit }` |
| GET | `/api/config` | public | Central limits for the UI |
| POST | `/api/auth/signup` | public | Create account |
| POST | `/api/auth/login` | public | Email + password login, returns session |
| POST | `/api/auth/logout` | user | End session |
| GET / PATCH | `/api/me` | user | Profile and organizations / update name, avatar |
| GET / POST | `/api/tenants` | user | My organizations / create organization (owner) |
| POST | `/api/tenants/join` | user | Join with invite code |
| GET / PATCH / DELETE | `/api/tenants/:id` | member / owner | Details / rename / delete organization |
| GET | `/api/tenants/:id/usage` | member | Quota usage |
| GET | `/api/tenants/:id/usage/breakdown` | member | Usage chart: by type and top files |
| GET | `/api/tenants/:id/activity` | member | Activity logs (`action`, `limit`, `offset`) |
| GET | `/api/tenants/:id/members` | member | Members |
| DELETE | `/api/tenants/:id/members/:userId` | owner | Remove member |
| GET / POST | `/api/tenants/:id/invites` | owner | List / create invite codes |
| DELETE | `/api/tenants/:id/invites/:inviteId` | owner | Revoke invite code |
| POST / GET | `/api/files` | member | Upload (multipart `tenant_id`, `file`) / list (`tenant_id`, `search`, `type`, `sort`, `limit`) |
| GET | `/api/files/recent` | member | Latest 20 files |
| GET / DELETE | `/api/files/:id` | member | File details / delete file and versions |
| GET | `/api/files/:id/download` | member | Download current version |
| GET | `/api/files/:id/versions` | member | Version list |
| POST | `/api/files/:id/versions/:versionId/restore` | member | Make an older version current |
| POST | `/api/files/:id/share` | member | Create 10-minute share link |
| GET | `/api/shares` | member | List links (`tenant_id`) |
| DELETE | `/api/shares/:id` | member | Revoke share link |
| GET | `/s/:token` | public | Download shared file: 200, 403 revoked, 410 expired, 404 invalid |

Error JSON shape: `{ "error": "CODE", "message": "..." }`. Quota errors also include `limit_bytes`, `used_bytes`, `remaining_bytes`, `requested_bytes`.

## Security model

- **Login:** backend verifies the Supabase access token before any `/api` work.
- **Membership:** every tenant ID from the client is checked against `tenant_members` first. Owner routes also require role `owner`.
- **Cross-tenant IDs:** a file, version or share in another tenant returns 404 so nothing is revealed.
- **RLS and grants:** RLS is on for all 8 app tables. `anon` has no access. `authenticated` can select rows allowed by RLS and update only profile name/avatar. All other writes use the backend service role.
- **Storage:** private bucket, path `<tenant_id>/<file_id>/<version_id>.<ext>`. No client storage policies.
- **Share links:** 32 random bytes (43-character token), expiry checked on the server, revocation stored in `revoked_at`. Public share route has its own rate limit.
- **Input checks:** allowed extensions, magic bytes, non-empty file, file name length, tenant name length, invite code format, single-value query parameters.
- **Rate limits:** 30 requests per 15 minutes on `/api/auth` per IP; 120 per 15 minutes on `/s`.
- **Secrets:** service-role key exists only in backend env. `.env` files are ignored by git.

## Tests and status

- Stage 7 test report: [docs/STAGE-7-TEST-REPORT.md](docs/STAGE-7-TEST-REPORT.md) — all 16 checklist items pass (58 non-share API checks + 20 share API checks, UI checks, backend restart check).
- Stage 8 bonus report: [docs/STAGE-8-BONUS.md](docs/STAGE-8-BONUS.md) — dedup 24/24 checks pass, usage chart and PDF/PNG preview checked in browser.
- Frontend production build passes (`cd frontend && npm run build`).
- All backend files pass `node --check`.

## Deployment

Configs included:

- `render.yaml` — Render Blueprint: Node 22 web service, root `backend`, build `npm ci --omit=dev`, start `npm start`, health check `/health`, free plan, auto deploy on new commits.
- `vercel.json` — Vercel build from repo root: builds `frontend`, outputs `frontend/dist`, rewrites all paths to `/index.html` for client-side routes including `/s/:token`.
- `frontend/vercel.json` — same SPA rewrites if you set Vercel Root Directory to `frontend`.

Full step-by-step instructions, environment values, connection order and troubleshooting: [docs/STAGE-9-DEPLOYMENT.md](docs/STAGE-9-DEPLOYMENT.md).

Short version:

1. Push this repo to GitHub (`.env` files stay out because of `.gitignore`).
2. Deploy `backend` on Render with the env vars. Note the URL, e.g. `https://campusdrive-api.onrender.com`.
3. Deploy `frontend` on Vercel with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_URL=https://campusdrive-api.onrender.com`.
4. Set `FRONTEND_URL` on Render to the Vercel URL (no trailing slash) and redeploy the backend.
5. In Supabase Auth settings set Site URL to the Vercel URL and add it to Redirect URLs.
6. Check `/health`, signup, login, create organization, upload, share, and open the public share link.

## Known limits

- Quota check and upload are not one atomic transaction. Two uploads at the same moment can both pass the check.
- Pruning and deleting remove storage objects first, then database rows. A storage failure in between can leave a row pointing at a missing object. Upload rollback covers most failure cases.
- Activity log insert errors are written to the server log and do not fail the main action.
- SHA-256 dedup saves bucket space. Quota still counts every version row, as required.
- Quota and usage are tracked per organization; there is no per-member quota.
- Optional AI tags are not included. They need an AI provider key.
- DOCX files have no preview; PDF, PNG and JPG do.
- Render free service sleeps after idle time. The first request can take some seconds.

## Stage docs

- [docs/STAGE-1-PLAN.md](docs/STAGE-1-PLAN.md) — plan, schema, API and roadmap
- [docs/STAGE-2-SETUP.md](docs/STAGE-2-SETUP.md) — Supabase setup and migrations
- [docs/STAGE-3-BACKEND.md](docs/STAGE-3-BACKEND.md) — backend endpoints and env
- [docs/STAGE-4-FRONTEND.md](docs/STAGE-4-FRONTEND.md) — frontend pages and components
- [docs/STAGE-5-INTEGRATION.md](docs/STAGE-5-INTEGRATION.md) — real Supabase integration checks
- [docs/STAGE-7-TEST-REPORT.md](docs/STAGE-7-TEST-REPORT.md) — manual checklist results
- [docs/STAGE-8-BONUS.md](docs/STAGE-8-BONUS.md) — dedup, usage chart, preview
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — architecture and flow diagrams
- [docs/STAGE-9-DEPLOYMENT.md](docs/STAGE-9-DEPLOYMENT.md) — Render and Vercel deployment
=======
# project-cse-13
>>>>>>> a6d3776ed5dd3a9f52229b127a2958d246ef3f68
