# Stage 2 Setup — Supabase Database, Auth, RLS, Storage

These steps need your free Supabase account. I cannot create the project for you.

## Step 1 — Create the Supabase project

1. Go to https://supabase.com and sign in.
2. Click **New project**.
3. Name: `campusdrive`. Region: closest to you (for example Mumbai or Singapore).
4. Set a database password and save it.
5. Wait 1 to 2 minutes until the project is ready.

## Step 2 — Run the SQL migrations

Open **SQL Editor** in the Supabase dashboard. Run these files in this exact order. Paste one file at a time and click **Run**.

1. `supabase/migrations/001_schema.sql` — tables, keys, indexes, constraints, triggers
2. `supabase/migrations/002_functions.sql` — membership helpers, `create_tenant`, `join_tenant`
3. `supabase/migrations/003_rls.sql` — Row Level Security on all 8 tables
4. `supabase/migrations/004_storage.sql` — private bucket `campusdrive` with no client access

File 001 creates tables, so a second run fails with "already exists". Files 002, 003 and 004 only replace functions, policies and grants, so you can re-run them safely.

**If you already ran an older copy of 002, 003 or 004:** run the current `002_functions.sql`, `003_rls.sql` and `004_storage.sql` again in the SQL Editor. No need to reset the project. The new 002 also drops the unused `storage_tenant_id` helper.

## Step 3 — Turn off email confirmation (for the hackathon demo)

1. Go to **Authentication > Sign In / Providers > Email**.
2. Turn **Confirm email** off and save.

Reason: the free built-in email service sends only a few emails per hour. With confirmation off, signup works at once. Turn it back on if you have a custom SMTP service.

Keep the minimum password length at 6 or more.

## Step 4 — Get the keys

Go to **Project Settings > API**. Copy:

| Value | Where it goes | Safe in frontend? |
|---|---|---|
| Project URL | `SUPABASE_URL` and `VITE_SUPABASE_URL` | Yes |
| `anon` public key | `SUPABASE_ANON_KEY` and `VITE_SUPABASE_ANON_KEY` | Yes |
| `service_role` secret key | `SUPABASE_SERVICE_ROLE_KEY` only | **No. Never.** |

New Supabase dashboards show keys under **API Keys** as "publishable" (anon) and "secret" (service_role). Use them in the same way.

## Step 5 — Fill backend env

```bash
cd backend
cp .env.example .env
```

Open `backend/.env` and fill:

```
PORT=4000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_STORAGE_BUCKET=campusdrive
ROLL_NO=YOUR_ROLL_NO
COMMIT=dev
```

`backend/.env` is in `.gitignore`. Do not commit it.

## Step 6 — Install backend packages

```bash
cd backend
npm install
```

## Step 7 — Verify the database

Run this in the SQL Editor. Every table must show `rowsecurity = true`, and the bucket must show `public = false`.

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

select id, public, file_size_limit
from storage.buckets
where id = 'campusdrive';

select proname
from pg_proc
where pronamespace = 'public'::regnamespace
order by proname;
```

Expected:

- Tables with RLS on: `activity_logs`, `file_versions`, `files`, `invite_codes`, `profiles`, `share_links`, `tenant_members`, `tenants`.
- Bucket: `campusdrive`, `public = false`, `file_size_limit = 15728640`.
- Functions: `create_tenant`, `handle_new_user`, `is_tenant_member`, `is_tenant_owner`, `join_tenant`, `set_updated_at`, `shares_tenant_with`.

Security check. Expect: 9 policies on the app tables (8 read + 1 own-profile update), 0 policies on `storage.objects` for `campusdrive`, and no table write privilege for `anon` or `authenticated`:

```sql
select tablename, count(*) as policies
from pg_policies
where schemaname = 'public'
  and tablename in ('profiles','tenants','tenant_members','invite_codes','files','file_versions','share_links','activity_logs')
group by tablename
order by tablename;

select policyname from pg_policies
where schemaname = 'storage' and tablename = 'objects' and policyname like 'campusdrive_%';

select table_name, privilege_type
from information_schema.role_table_grants
where grantee = 'authenticated'
  and table_schema = 'public'
  and privilege_type <> 'SELECT'
order by table_name, privilege_type;

select table_name, column_name, privilege_type
from information_schema.role_column_grants
where grantee = 'authenticated'
  and table_schema = 'public'
order by table_name, column_name;
```

Expected policy counts: `profiles` 2 (select + update own), `tenants` 1, `tenant_members` 1, `invite_codes` 1, `files` 1, `file_versions` 1, `share_links` 1, `activity_logs` 1. Storage list empty. The table-grant query returns no rows. The column-grant query shows `UPDATE` only on `profiles.full_name` and `profiles.avatar_url`; all other rows are read-only `SELECT`.

## Security model after hardening

- Clients (anon key + user token) can only READ rows allowed by RLS.
- Clients have no INSERT or DELETE privilege on app tables, and UPDATE only on `profiles.full_name` and `profiles.avatar_url`.
- The backend writes everything else with the service-role key after checking membership and role. The service role is granted access only to the 8 app tables and the `activity_logs` id sequence.
- `create_tenant` and `join_tenant` are the only write RPCs open to clients. Both validate input, use `auth.uid()`, and run with an empty search path.
- `storage.objects` has no client policy for this bucket. Uploads, downloads and deletes are backend-only.
- So an owner cannot reset `storage_used_bytes`, a member cannot insert a share link with a custom `expires_at`, and nobody can write `files` or `file_versions` directly.

## Step 8 — Test signup and the owner flow

1. Go to **Authentication > Users > Add user > Create new user**.
2. Email: `owner@test.com`, password: `test1234`, turn **Auto Confirm User** on, and set user metadata `{"full_name": "Owner One"}`.
3. Run this in the SQL Editor:

```sql
-- Check the profile trigger made a row
select id, full_name from public.profiles;
```

4. To test RPC calls as the user, you can use the REST API from a terminal. In the SQL Editor, `auth.uid()` is null, so `create_tenant` will return `NOT_AUTHENTICATED`. That is expected. Full API tests run on Stage 3 once the backend exists.

## How the schema fits together

```
auth.users (Supabase Auth)
   | 1:1 (trigger on_auth_user_created)
   v
profiles
   | 1:N (owner_id)             | N:M via tenant_members (role: owner | member)
   v                            v
tenants -----------------> tenant_members
   | 1:N (tenant_id)
   +--> invite_codes
   +--> files ----1:N----> file_versions
   |      |                    ^
   |      +--1:N--> share_links (file_id + version_id, expires_at)
   +--> activity_logs
```

- A **tenant** is one organization. Its `storage_used_bytes` column holds the quota used.
- **tenant_members** links users to tenants. One row per user per tenant. One owner only, enforced by a unique index.
- **files** is one row per file name in a tenant. `current_version_id` points to the active version.
- **file_versions** keeps each stored copy. Max 3 versions per file, enforced by backend logic in Stage 6.
- **share_links** points to one file version and has an expiry time.
- **activity_logs** records every important action with user, action, file name and time.

## Files created in Stage 2

- `.gitignore`
- `backend/package.json`
- `backend/.env.example`
- `backend/src/config/system.js` — all system parameters in one place
- `backend/src/config/env.js` — reads environment variables
- `supabase/migrations/001_schema.sql`
- `supabase/migrations/002_functions.sql`
- `supabase/migrations/003_rls.sql`
- `supabase/migrations/004_storage.sql`
- `docs/STAGE-2-SETUP.md`

## What I need from you after these steps

Send me: "SQL done" and tell me if any statement failed. Do not send your service-role key in chat.

Stage 3 will add the Express server, auth middleware, tenant and member APIs, and file upload, list, download and delete.
