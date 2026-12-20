# CampusDrive — Stage 1 Plan

Cloud Hackathon 2026, ABES Engineering College
Problem 3: Multi-Tenant SaaS File Vault

Workspace status: the folder is empty (only `.freebuff/`). No existing code to keep.

---

## 1. Requirement Breakdown

### System parameters (one source of truth)

File: `backend/src/config/system.js` (and a copy the frontend reads from `GET /api/config`).

| Parameter | Value | Used by |
|---|---|---|
| Storage quota per tenant | 15 MB (15 * 1024 * 1024 bytes) | upload check, usage API, progress bar |
| Share link expiry | 10 minutes | share creation, `/s/:token` check |
| Max versions per file | 3 | version create, prune |
| Allowed types | PDF, PNG, JPG, DOCX | upload validation, UI accept list |
| Health values | `ROLL_NO`, `COMMIT` from env | `/health` |

Rule: no other file hardcodes these numbers. The frontend shows them from `/api/config`.

### Mandatory features mapped to stages

| Area | Feature | Stage |
|---|---|---|
| Auth | Signup, login, logout, session | 2 |
| Tenants | Create tenant (creator = owner), invite code, join, owner/member roles, multi-tenant per user | 2, 3 |
| Files | Upload, list, search, filter, download, delete, metadata | 3 |
| Isolation | Backend membership check on every request + RLS + private bucket | 2, 3 |
| Quota | 15 MB, used/remaining, reject over quota with exact numbers, free on delete, all versions count | 6 |
| Versioning | Same name = new version, keep 3, history, restore | 6 |
| Sharing | Token, 10 min expiry, public download, 410/403 | 6 |
| Logs | upload, download, share, restore, delete; user, action, file, time, tenant | 6 |
| APIs | `POST /api/files`, `GET /api/files`, `POST /api/files/:id/share`, `GET /s/:token`, `GET /api/tenants/:id/usage`, `GET /health` + support APIs | 3, 6 |
| UI | 15 pages, owner and member views | 4, 5 |
| Bonus | SHA-256 dedup, usage chart, PDF/image preview, optional AI tags | 8 |

### Role matrix

| Action | Owner | Member |
|---|---|---|
| Upload, download, share, restore, delete own tenant files | Yes | Yes |
| View tenant files, usage, activity | Yes | Yes |
| Generate / revoke invite codes | Yes | No |
| View member list | Yes | Yes |
| Remove members, change roles | Yes | No |
| Rename tenant, delete tenant | Yes | No |
| View all activity logs | Yes | Own actions + tenant file events (read-only) |

Decision: members can delete and share files in their tenant. The problem statement says members "upload and manage permitted files" and "share files". Both roles work on the same tenant file space. Only organization management is owner-only.

---

## 2. Cloud Architecture

```
            +---------------------------+
            |        Browser            |
            |  React + Vite + Tailwind  |
            +------+-------------+------+
                   |             |
       login/signup|             | REST /api/* , /s/:token
                   v             v
      +-------------------+   +------------------------+
      | Supabase Auth     |   | Render (Node/Express)  |
      | JWT (access token)|<--| verifies JWT with      |
      +---------+---------+   | Supabase Auth          |
                |             | checks membership      |
                |             | quota, versions, share |
                +------+------+----+-------------------+
                       |           |           |
                       v           v           v
              +-------------+ +----------+ +-------------------+
              | Supabase    | | Supabase | | Supabase Storage  |
              | PostgreSQL  | | Auth     | | private bucket    |
              | + RLS       | | (users)  | | tenant_id/path    |
              +-------------+ +----------+ +-------------------+
```

| Part | Service | Free tier | Notes |
|---|---|---|---|
| Frontend | Vercel | Hobby, no card | Static Vite build, SPA rewrites |
| Backend | Render | Free web service | Sleeps after idle; cold start is acceptable |
| Auth | Supabase Auth | Free | Email + password, JWT |
| Database | Supabase PostgreSQL | Free | RLS on every table |
| Storage | Supabase Storage | Free (1 GB) | Private bucket, never local disk |

Stateless backend: no files on disk, no in-memory sessions. After a restart, all data is still in Supabase.

CORS: backend allows only the frontend origin from `FRONTEND_URL` (comma-separated list for local and deployed).

Secrets: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` exist only in backend env. Frontend gets only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for auth calls.

Security decision: clients get read-only access through RLS. All writes go through the backend, which checks login, membership, role, file type, quota, versions and share expiry, then writes with the service-role key. The only direct client writes are the validated `create_tenant` and `join_tenant` RPCs. The backend uses the user's JWT for membership reads.

---

## 3. Database Schema

Migration files will live in `supabase/migrations/` as numbered SQL files.

```
auth.users (Supabase)
   | 1:1
profiles
   | 1:N owner
tenants ----< tenant_members >---- profiles
   | 1:N
invite_codes
   |
   +--< files --< file_versions
   |       |
   |       +--< share_links
   |
   +--< activity_logs
```

### Tables

**profiles** — public user data, one row per auth user.
- `id uuid PK REFERENCES auth.users(id) ON DELETE CASCADE`
- `full_name text NOT NULL`
- `avatar_url text`
- `created_at timestamptz DEFAULT now()`, `updated_at timestamptz DEFAULT now()`
- Trigger: create a profile row on new `auth.users` row.

**tenants** — one row per organization.
- `id uuid PK DEFAULT gen_random_uuid()`
- `name text NOT NULL CHECK (length(name) BETWEEN 2 AND 80)`
- `slug text UNIQUE NOT NULL`
- `owner_id uuid NOT NULL REFERENCES profiles(id)`
- `storage_used_bytes bigint NOT NULL DEFAULT 0 CHECK (storage_used_bytes >= 0)`
- `created_at`, `updated_at`

**tenant_members** — link table between users and tenants.
- `tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE`
- `user_id uuid REFERENCES profiles(id) ON DELETE CASCADE`
- `role text NOT NULL CHECK (role IN ('owner','member'))`
- `joined_at timestamptz DEFAULT now()`
- `PRIMARY KEY (tenant_id, user_id)`
- Index on `user_id` (list my tenants).
- Constraint: exactly one owner per tenant (`UNIQUE (tenant_id) WHERE role = 'owner'`).

**invite_codes** — join codes created by owners.
- `id uuid PK`
- `tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`
- `code text UNIQUE NOT NULL` (8 chars, uppercase, random)
- `created_by uuid REFERENCES profiles(id)`
- `expires_at timestamptz` (default 7 days)
- `max_uses int DEFAULT 50 CHECK (max_uses > 0)`
- `uses int NOT NULL DEFAULT 0 CHECK (uses >= 0)`
- `revoked_at timestamptz`
- `created_at`

**files** — one logical file per (tenant, name).
- `id uuid PK`
- `tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`
- `name text NOT NULL CHECK (length(name) BETWEEN 1 AND 200)` (normalized: trimmed; keep original case, uniqueness on lower(name))
- `ext text NOT NULL CHECK (ext IN ('pdf','png','jpg','docx'))`
- `mime_type text NOT NULL`
- `current_version_id uuid` (FK to file_versions, added after that table)
- `size_bytes bigint NOT NULL` (size of current version)
- `latest_sha256 text`
- `uploaded_by uuid REFERENCES profiles(id)`
- `created_at`, `updated_at`
- `UNIQUE (tenant_id, lower(name))` via unique index. No soft delete; delete removes rows and storage objects.

**file_versions** — every stored version of a file.
- `id uuid PK`
- `file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE`
- `tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`
- `version_no int NOT NULL`
- `storage_path text NOT NULL` (e.g. `tenant_id/file_id/version-uuid.ext`)
- `size_bytes bigint NOT NULL CHECK (size_bytes > 0)`
- `sha256 text NOT NULL`
- `uploaded_by uuid REFERENCES profiles(id)`
- `created_at`
- `UNIQUE (file_id, version_no)`, index on `tenant_id`, index on `sha256`.

**share_links** — expiring public links.
- `id uuid PK`
- `token text UNIQUE NOT NULL` (32 random bytes, base64url, 43 chars)
- `tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`
- `file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE`
- `version_id uuid NOT NULL REFERENCES file_versions(id) ON DELETE CASCADE`
- `created_by uuid REFERENCES profiles(id)`
- `expires_at timestamptz NOT NULL` (`now() + interval '10 minutes'` set by backend from config)
- `created_at`
- Index on `file_id` (list shares per file), index on `expires_at`.

**activity_logs** — append-only tenant audit trail.
- `id bigint GENERATED ALWAYS AS IDENTITY PK`
- `tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`
- `user_id uuid REFERENCES profiles(id)`
- `action text NOT NULL CHECK (action IN ('file.upload','file.download','file.share','file.restore','file.delete','file.version_create','member.join','invite.create'))`
- `file_id uuid REFERENCES files(id) ON DELETE SET NULL`
- `file_name text`
- `metadata jsonb DEFAULT '{}'`
- `created_at timestamptz DEFAULT now()`
- Index on `(tenant_id, created_at DESC)`.

### RLS policies (summary)

Helper: `is_tenant_member(tid uuid)` and `is_tenant_owner(tid uuid)` as `SECURITY DEFINER` SQL functions using `auth.uid()`.

| Table | Client SELECT | Client INSERT / UPDATE / DELETE |
|---|---|---|
| profiles | own row + profiles of users in shared tenants | update own `full_name` and `avatar_url` only (column grants) |
| tenants | members | none (backend only; quota and owner cannot be changed by clients) |
| tenant_members | same tenant | none (RPC `create_tenant` / `join_tenant`; owner actions via backend) |
| invite_codes | owner only | none (backend only) |
| files | tenant members | none (backend only, with type and quota checks) |
| file_versions | tenant members | none (backend only, with version limit) |
| share_links | tenant members | none (backend only, sets token and 10 minute expiry) |
| activity_logs | tenant members | none (backend only, append-only) |

Privileges: `anon` has no privilege on app tables. `authenticated` has SELECT only (plus the two profile columns). All INSERT, UPDATE and DELETE go through the backend with the service-role key after its checks.

Storage bucket `campusdrive` is private. Object path starts with `tenant_id/`. There are no storage policies for `anon` or `authenticated`, so RLS denies every direct client access. Only the backend service role reads or writes objects. Public share downloads go through the backend.

---

## 4. API Design

All `/api/*` routes need `Authorization: Bearer <supabase access token>`. The backend checks the JWT with Supabase Auth. Every tenant-scoped route also checks that the user is a member of `tenant_id`. The backend never trusts a tenant ID without this check.

### Core mandatory endpoints

| Method | Path | Who | Purpose |
|---|---|---|---|
| POST | `/api/files` | member | Upload file as multipart form (`tenant_id`, `file`). Same name -> new version. Checks type, size, quota. |
| GET | `/api/files` | member | List files. Query: `tenant_id`, `search`, `type`, `sort`. |
| POST | `/api/files/:id/share` | member | Create 10-minute link. Returns token and URL. |
| GET | `/s/:token` | public | Download shared file. 404 invalid, 410 expired, 403 revoked. |
| GET | `/api/tenants/:id/usage` | member | Quota: limit, used, remaining, percent, per-file breakdown. |
| GET | `/health` | public | `{ roll_no, problem: 3, commit }` |

### Support endpoints

**Auth / profile**
- `GET /api/me` — profile and list of tenants with role.
- `POST /api/auth/signup` — creates auth user and profile. (Frontend may also call Supabase Auth directly; backend route keeps validation and error format in one place.)
- `POST /api/auth/login` — returns access and refresh token.
- `POST /api/auth/logout` — revokes session.
- `PATCH /api/me` — update full name.

**Tenants**
- `POST /api/tenants` — create tenant, creator becomes owner.
- `GET /api/tenants` — my tenants.
- `GET /api/tenants/:id` — tenant details and my role.
- `PATCH /api/tenants/:id` — owner: rename.
- `DELETE /api/tenants/:id` — owner: delete tenant, files and storage objects.

**Members and invites**
- `GET /api/tenants/:id/members` — list members.
- `PATCH /api/tenants/:id/members/:userId` — owner: change role.
- `DELETE /api/tenants/:id/members/:userId` — owner: remove member.
- `POST /api/tenants/:id/invites` — owner: create code.
- `GET /api/tenants/:id/invites` — owner: list codes.
- `DELETE /api/tenants/:id/invites/:inviteId` — owner: revoke code.
- `POST /api/tenants/join` — body `{ code }`; adds caller as member.

**Files and versions**
- `GET /api/files/recent` — query `tenant_id`; latest 20 files in the tenant.
- `GET /api/files/:id` — file details with current version and uploader.
- `GET /api/files/:id/download` — backend streams file from Supabase Storage. Logs download.
- `DELETE /api/files/:id` — delete file, all versions and storage objects. Frees quota.
- `GET /api/files/:id/versions` — version history.
- `POST /api/files/:id/versions/:versionId/restore` — restore old version (keeps at most 3).

**Shares**
- `GET /api/shares` — query `tenant_id`; active and expired share links in tenant.
- `DELETE /api/shares/:id` — revoke link.

**Activity and config**
- `GET /api/tenants/:id/activity` — query `action`, `limit`, `offset`.
- `GET /api/config` — public system parameters for the UI.

### Status codes

| Case | Code |
|---|---|
| Success create | 201 |
| Validation error / bad file type | 400 |
| Missing or bad token | 401 |
| Not a member / member trying owner action | 403 |
| Not found or belongs to another tenant | 404 |
| Duplicate / conflict | 409 |
| Share link expired | 410 |
| Quota exceeded | 413 (body has used, remaining, requested, limit) |
| Server error | 500 |

Cross-tenant access returns 404 when the resource ID is not in a tenant of the caller. This leaks no information about other tenants.

### Quota error body example

```json
{
  "error": "QUOTA_EXCEEDED",
  "message": "Upload of 5.20 MB exceeds quota. Used 12.40 MB, remaining 2.60 MB, limit 15.00 MB.",
  "limit_bytes": 15728640,
  "used_bytes": 13002342,
  "remaining_bytes": 2726302,
  "requested_bytes": 5452595
}
```

---

## 5. Frontend Page Structure

```
frontend/src/
  main.jsx
  App.jsx                 (routes)
  index.css               (Tailwind)
  lib/
    supabase.js           (auth client, anon key only)
    api.js                (fetch wrapper, adds JWT, error handling)
    format.js             (bytes, dates)
  context/
    AuthContext.jsx       (session, profile)
    TenantContext.jsx     (active tenant, role, refresh)
    ToastContext.jsx      (success and error notifications)
  components/
    layout/  AppShell, Sidebar, Topbar, OrgSwitcher, ProtectedRoute
    ui/      Button, Input, Modal, Card, Badge, Spinner, EmptyState, ErrorState, ProgressBar, ConfirmDialog
    files/   FileTable, UploadButton, FileIcon, ShareDialog, VersionList
  pages/
    Landing.jsx
    Login.jsx
    Signup.jsx
    CreateOrganization.jsx
    Dashboard.jsx
    AllFiles.jsx
    RecentFiles.jsx
    SharedFiles.jsx
    FileDetails.jsx
    VersionHistory.jsx
    StorageUsage.jsx
    ActivityLogs.jsx
    Members.jsx
    OrganizationSettings.jsx
    ProfileSettings.jsx
    ShareDownload.jsx     (public /s/:token page)
    JoinOrganization.jsx  (enter invite code)
    NotFound.jsx
```

### Routes

| Path | Page | Access |
|---|---|---|
| `/` | Landing | Public |
| `/login`, `/signup` | Login, Signup | Public (redirect if logged in) |
| `/join` | JoinOrganization | Logged in |
| `/onboarding` | CreateOrganization | Logged in, no tenant or wants a new one |
| `/app` | Dashboard | Logged in, tenant selected |
| `/app/files` | All Files | Member |
| `/app/recent` | Recent Files | Member |
| `/app/shared` | Shared Files | Member |
| `/app/files/:id` | File Details | Member |
| `/app/files/:id/versions` | Version History | Member |
| `/app/storage` | Storage Usage | Member |
| `/app/activity` | Activity Logs | Member (all logs shown read-only; owner sees invite/member events too) |
| `/app/members` | Members | Member view; owner gets invite and manage controls |
| `/app/settings` | Organization Settings | Owner only |
| `/app/profile` | Profile Settings | Logged in |
| `/s/:token` | Share Download | Public |

### UI rules

- Light theme, white and light grey surfaces, blue accent, one font family (Inter).
- Sidebar collapses on mobile; top bar has profile menu and organization selector.
- Every list has loading, empty and error states.
- Every action shows a success or error toast.
- Delete, restore, revoke and remove use a confirm dialog.
- Owner-only buttons are hidden for members. Member pages have no dead buttons.
- Share dialog shows a countdown to expiry and a copy button.
- Storage bar turns orange above 80 percent and red at 100 percent.

---

## 6. Backend Folder Structure

```
backend/
  package.json
  .env.example
  src/
    server.js             (start server, listen on PORT)
    app.js                (express app, CORS, helmet, routes, error handler)
    config/
      env.js              (read and check env vars)
      system.js           (quota, expiry, max versions, allowed types)
    lib/
      supabase.js         (service client and per-request user client)
      httpError.js        (error class with status code)
      tokens.js           (invite codes, share tokens)
    middleware/
      requireAuth.js      (verify JWT, attach user)
      requireTenant.js    (check membership, attach role; owner check)
      upload.js           (multer memory storage, size and type check)
      errorHandler.js     (one JSON error format)
    services/
      fileService.js      (upload, version, delete, restore)
      quotaService.js     (used, remaining, atomic reserve and release)
      storageService.js   (upload, signed URL, remove objects)
      activityService.js  (write and list logs)
      tenantService.js
      shareService.js
    routes/
      health.routes.js
      config.routes.js
      auth.routes.js
      tenant.routes.js
      member.routes.js
      file.routes.js
      share.routes.js
      activity.routes.js
  supabase/  (not here; see root supabase/)
supabase/
  migrations/
    001_schema.sql
    002_functions.sql
    003_rls.sql
    004_storage.sql
frontend/
  ... (see section 5)
docs/
  STAGE-1-PLAN.md
  README.md
  ARCHITECTURE.md
```

Uploads use `multer` with `memoryStorage()`. The file buffer goes straight to Supabase Storage. Nothing is written to the Render disk. DOCX and PDF magic bytes are checked, not only the file extension.

---

## 7. Security and Tenant-Isolation Strategy

1. **Login check.** `requireAuth` reads the Bearer token and calls `supabase.auth.getUser(token)`. No valid user means 401.
2. **Membership check.** For every tenant-scoped request, the backend loads `tenant_members` for `(tenant_id, user.id)`. No row means 403. For owner routes, role must be `owner`.
3. **Never trust the client.** A tenant ID from the body, query or URL is only an input to the membership check. File, version, invite and share IDs are always looked up together with `tenant_id` from the verified membership. An ID from another tenant gives 404.
4. **RLS and grants as a second wall.** If the backend check has a bug, RLS still stops reads that cross tenants. Clients have no write privilege on app tables, so the public anon key plus a user token cannot change quota, create share links with a custom expiry, or write files and versions. Only the validated `create_tenant` and `join_tenant` RPCs and profile name/avatar updates are direct client writes.
5. **Storage isolation.** Bucket is private. Path is `tenant_id/file_id/version.ext`. There are no client storage policies; all uploads, downloads and deletes use the backend service role after its checks. The frontend never receives a storage path or a permanent public URL.
6. **Share links.** 32 random bytes from `crypto.randomBytes`. Only the token hash or token is looked up. Expiry is checked on the server against `expires_at`. Expired links return 410. Deleting a file deletes its share links.
7. **Secrets.** Service-role key stays in backend env. `.env` is gitignored. `.env.example` has names only.
8. **Input checks.** File type and extension allow list, size above zero, name length, tenant name length, invite code format. Error messages never include SQL or stack traces.
9. **Rate limits.** Basic limit per IP on auth and public share routes.
10. **Total tests planned:** cross-tenant file read, download, delete, share, versions, usage, logs, member list.

---

## 8. Development Roadmap

| Stage | Work | Done when |
|---|---|---|
| 1 | Plan (this document) | You approve |
| 2 | Project skeleton, Supabase project, migrations, trigger, RLS, storage bucket and policies | Tables and policies exist in Supabase |
| 3 | Express app, auth middleware, tenant and member APIs, file upload/list/download/delete, validation, error format | API calls work from curl or Postman |
| 4 | React app, Tailwind, layout, all 15 pages with states | Pages render with real API data from stage 3 |
| 5 | Frontend-backend-Supabase integration, auth flow, org switcher, protected routes | Full login to file list flow works |
| 6 | Quota logic, versioning, restore, share links, activity logs | All mandatory features complete |
| 7 | Manual test checklist from section 8 of the prompt, bug fixes | Every mandatory test passes and is recorded |
| 8 | Bonus: dedup, usage chart, preview, optional AI tags | Only after stage 7 passes |
| 9 | Render and Vercel deploy, README, architecture diagram, viva notes | Public URLs work, README complete |

### Test checklist for Stage 7

1. Signup and login.
2. Create tenant, owner role set.
3. Create invite, second user joins as member.
4. Owner-only action blocked for member (403).
5. Upload PDF, PNG, JPG, DOCX.
6. Upload TXT rejected (400).
7. Upload above remaining quota rejected (413 with exact sizes).
8. Delete file frees storage right away.
9. Same name upload creates version 2; version 4 removes version 1.
10. Restore older version; quota stays correct.
11. Share link downloads before 10 minutes.
12. Share link returns 410 after 10 minutes.
13. User A of tenant 1 tries file, version, share, usage, logs of tenant 2: all blocked or 404.
14. Activity logs contain the five required actions with all fields.
15. `/health` returns `roll_no`, `problem: 3`, `commit`.
16. Backend restart keeps all data.

### What you must give me before Stage 2

- Create a free Supabase project and give me: project URL, anon key, service-role key. Put them in `backend/.env`, not in chat if you prefer.
- `ROLL_NO` value for the health API.
- `COMMIT` value for the health API (git commit short hash, or `dev`).
- Free Render and Vercel accounts for Stage 9.
