# CampusDrive — Stage 4 Frontend

React 18 + Vite 5 + Tailwind CSS 3 app in `frontend/`.

## Run

```bash
cd frontend
cp .env.example .env   # fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev            # http://127.0.0.1:5173
```

The Vite dev server sends `/api`, `/health` and `/s/*` to the backend on
`http://127.0.0.1:4000`. Start the backend first.

Values for `frontend/.env`:

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | Supabase Project Settings > API > Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase Project Settings > API > anon public key |
| `VITE_API_URL` | Leave empty locally. On Vercel, set it to the Render backend URL. |

Never put `SUPABASE_SERVICE_ROLE_KEY` in the frontend.

## Pages

| Path | Page | Notes |
|---|---|---|
| `/` | Landing | Public. Shows quota, expiry and file types from `GET /api/config`. |
| `/login`, `/signup` | Login, Signup | Call `POST /api/auth/login` and `POST /api/auth/signup`. |
| `/onboarding` | Create organization | Logged in. `POST /api/tenants`. |
| `/join` | Join organization | Logged in. `POST /api/tenants/join`. |
| `/app` | Dashboard | Usage, recent files, member count, quick actions. |
| `/app/files` | All files | Search, type filter, sort, upload, download, delete. |
| `/app/recent` | Recent files | Latest 20 files. |
| `/app/shared` | Shared files | Shows a note. Share API is Stage 6. |
| `/app/files/:id` | File details | Metadata, download, delete, link to versions. |
| `/app/files/:id/versions` | Version history | Lists versions from the backend. Restore is Stage 6. |
| `/app/storage` | Storage usage | `GET /api/tenants/:id/usage`. |
| `/app/activity` | Activity logs | Shows a note. Activity API is Stage 6. |
| `/app/members` | Members | Member list; owner can make, list and revoke invite codes and remove members. |
| `/app/settings` | Organization settings | Owner only. Rename and delete organization. |
| `/app/profile` | Profile settings | Update full name and avatar URL. |
| `/s/:token` | Share download | Public. Calls `GET /s/:token`; works when the Stage 6 share route exists. |
| `*` | Not found | 404 page. |

## How auth and API calls work

- Login and signup go through the backend. The returned Supabase session is
  stored with `supabase-js` (anon key only), which also refreshes the token.
- `src/lib/api.js` adds `Authorization: Bearer <token>` and turns backend
  errors into readable messages. Quota errors (413) show the exact sizes.
- All limits (quota, allowed types, max versions, invite rules) are read from
  `GET /api/config`, not hardcoded in pages.

## Checks done

- `npm run build`: pass.
- Dev server starts on `127.0.0.1:5173`; `/api/config` proxy returns real backend values.
- Landing page renders in the preview with config values from the backend.
- Not checked: logged-in flows (signup, login, org create/join, upload, list,
  members, invites, settings) need real Supabase keys and migrations.
