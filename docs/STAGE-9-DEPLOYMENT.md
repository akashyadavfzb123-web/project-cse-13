# Stage 9: Deployment to Render and Vercel

Deployment configs are ready in the repo. Nothing is deployed yet. Follow these
steps in order. Deploy Render first, then Vercel, then set the final URLs back on
Render and Supabase.

## 0. Files already prepared

| File | What it does |
| --- | --- |
| `render.yaml` | Render Blueprint for the backend: Node 22 web service, root `backend`, build `npm ci --omit=dev`, start `npm start`, health check `/health`, free plan, auto deploy on new commits |
| `vercel.json` | Vercel config for deploying from repo root: builds `frontend`, outputs `frontend/dist`, rewrites every path to `/index.html` for React Router routes such as `/app/*` and `/s/:token` |
| `frontend/vercel.json` | Same Vite + SPA rewrite config if you set Vercel Root Directory to `frontend` |
| `.gitignore` | Keeps `.env` files, `node_modules`, `dist` and local tool folders out of git |
| `backend/src/app.js` | CORS allows origins from `FRONTEND_URL` and exposes `Content-Disposition` so cross-origin downloads keep the file name |

## 1. Put the code on GitHub

Render and Vercel deploy from a git repository. The workspace is not a git repo yet.

```bash
git init
git add .
git status          # check that no .env file is staged
git commit -m "CampusDrive: full app with share links, logs, restore, dedup and deployment config"
# create an empty repo on GitHub, then:
git branch -M main
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

Important: `backend/.env` and `frontend/.env` must not be committed. They are in
`.gitignore`. Confirm with `git status` before the commit.

## 2. Supabase settings for the deployed app

1. **Migrations:** confirm all six files ran in order in SQL Editor:
   `001_schema.sql`, `002_functions.sql`, `003_rls.sql`, `004_storage.sql`,
   `005_share_revocation.sql`, `006_file_dedup.sql`.
2. **Auth URLs:** Supabase Dashboard → Authentication → URL Configuration:
   - **Site URL:** `https://<your-vercel-app>.vercel.app`
   - **Redirect URLs:** add `https://<your-vercel-app>.vercel.app/**`
   - Add any Vercel preview URL only if you need previews to log in.
3. **Email confirmation:** either keep it on (new users click the email link
   before login) or turn it off under Authentication → Sign In / Providers →
   Email for a smooth demo. Free-tier email sending has a small rate limit.
4. **Keys:** copy Project URL, publishable/anon key, and secret/service-role key.
   The secret key goes to Render only.

## 3. Deploy the backend on Render

### Option A: Blueprint (uses `render.yaml`)

1. Render Dashboard → **New +** → **Blueprint**.
2. Connect GitHub and pick this repo.
3. Render reads `render.yaml`. It creates the free web service `campusdrive-api`.
4. Fill the variables marked `sync: false` (see table below). `FRONTEND_URL` is
   not known yet if Vercel is not deployed. Put a placeholder such as
   `http://localhost:5173` for now and update it in step 5.
5. Click **Apply**.

### Option B: Manual web service

1. Render Dashboard → **New +** → **Web Service** → connect the repo.
2. Settings:
   - Runtime: **Node**
   - Root Directory: `backend`
   - Build Command: `npm ci --omit=dev`
   - Start Command: `npm start`
   - Health Check Path: `/health`
   - Instance Type: **Free**
3. Add the environment variables from the table below.
4. Create the web service.

### Render environment variables

| Key | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `22` (pins the Node version on Render; `render.yaml` sets this) |
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `SUPABASE_ANON_KEY` | Publishable / anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret / service-role key (secret) |
| `SUPABASE_STORAGE_BUCKET` | `campusdrive` |
| `FRONTEND_URL` | Vercel URL with no trailing slash, e.g. `https://campusdrive.vercel.app`. Separate multiple origins with commas. Update after step 4. |
| `ROLL_NO` | `2500320100128` |
| `COMMIT` | short commit hash of the deployed commit, or `dev` |

Do not set `PORT`. Render sets it. `HOST` is not needed: the server binds
`0.0.0.0` when `NODE_ENV=production`.

### Check the backend

Open `https://<render-service>.onrender.com/health`. It must return HTTP 200:

```json
{"status":"ok","roll_no":"2500320100128","problem":3,"commit":"dev"}
```

Free Render services sleep when idle. The first request after a pause can take
20–60 seconds. Wait and try again.

## 4. Deploy the frontend on Vercel

1. Vercel Dashboard → **Add New** → **Project** → import the GitHub repo.
2. Keep **Root Directory** as the repo root (default). The root `vercel.json`
   runs `npm ci` and `npm run build` in `frontend` and publishes `frontend/dist`.
   If you prefer setting Root Directory to `frontend`, `frontend/vercel.json`
   handles the build and SPA rewrites instead.
3. Add environment variables for Production (and Preview if wanted):

| Key | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Publishable / anon key (same as backend) |
| `VITE_API_URL` | `https://<render-service>.onrender.com` (no trailing slash) |

4. Click **Deploy**.
5. Copy the production URL, e.g. `https://campusdrive.vercel.app`.

`VITE_*` values are baked in at build time. If you change `VITE_API_URL` or the
Supabase keys later, trigger a new deployment.

Do not put `SUPABASE_SERVICE_ROLE_KEY` in Vercel.

## 5. Connect Render, Vercel and Supabase

1. Render Dashboard → `campusdrive-api` → **Environment** → set `FRONTEND_URL`
   to the Vercel production URL with no trailing slash:
   `https://campusdrive.vercel.app`. Save; Render redeploys automatically.
2. Supabase Dashboard → Authentication → **URL Configuration**:
   - Site URL: `https://campusdrive.vercel.app`
   - Redirect URLs: `https://campusdrive.vercel.app/**`
3. If the Vercel domain is different from the one used in step 3, update
   `FRONTEND_URL` on Render again and redeploy.

## 6. Post-deploy checks

Run these in order. If one fails, check the troubleshooting table.

1. `curl https://<render-service>.onrender.com/health` → 200 and correct `roll_no`, `problem: 3`, `commit`.
2. `curl https://<render-service>.onrender.com/api/config` → quota 15 MB, expiry 10 min, 3 versions, allowed types.
3. Open `https://<vercel-app>.vercel.app` → Landing page loads.
4. Sign up or log in. After login the app opens `/app` or onboarding.
5. Create an organization, or join with an invite code.
6. Upload a PDF. Upload the same file name again; version becomes 2.
7. Download the file; file name is correct.
8. Create a share link. Open the link in a private window: the public page loads from Vercel, shows the file and downloads it.
9. Open `/app/shared`, `/app/activity`, `/app/storage`, `/app/files/:id` preview.
10. Refresh the page on `/app/files` and on `/s/<token>`: both must load (SPA rewrites), not show a 404.
11. In the browser Network tab, confirm API calls go to the Render URL and no request contains the service-role key.

## 7. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Browser console has `CORS_NOT_ALLOWED` or CORS error | `FRONTEND_URL` on Render does not match the Vercel origin | Set `FRONTEND_URL` to the exact origin, no trailing slash, then redeploy |
| Frontend calls its own domain `/api/...` and gets 404 | `VITE_API_URL` missing or empty in Vercel build | Add `VITE_API_URL=https://<render-service>.onrender.com`, then redeploy Vercel |
| Refresh on `/app/...` or `/s/<token>` shows Vercel 404 | Rewrites not applied | Use root `vercel.json` with the default Root Directory, or set Root Directory to `frontend` with its `vercel.json` |
| Login succeeds but redirects to localhost or fails | Supabase Site URL still localhost | Set Supabase Site URL and Redirect URLs to the Vercel URL |
| Signup returns 429 `RATE_LIMITED` | Supabase email send limit | Wait, turn off Confirm email for the demo, or confirm users in the Supabase dashboard |
| Signup returns 503 `AUTH_UNAVAILABLE` | Backend missing or wrong Supabase env values | Check `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` on Render |
| Share endpoints return 500 | Migration 005 not applied | Run `005_share_revocation.sql` in SQL Editor |
| Duplicate upload returns 409 or fails | Migration 006 not applied | Run `006_file_dedup.sql` in SQL Editor |
| Shared download page shows generic file name | CORS `exposedHeaders` missing | Code in `backend/src/app.js` exposes `Content-Disposition`; redeploy backend with the latest code |
| First request after a break is slow | Render free service is asleep | Wait 20–60 seconds and retry |
| `Missing required environment variables` in Render logs | Env vars not saved | Add them on Render and redeploy |

## 8. Notes

- Render free tier has no persistent disk. This app stores nothing on local disk, so it works as designed.
- Supabase free tier has a 1 GB storage limit and a 500 MB database limit. The app quota is 15 MB per organization.
- No secrets are stored in `render.yaml`, `vercel.json` or the repo. Fill them in the dashboards.
- After deploy, copy the live URLs and `/health` output into the README and your submission form.
