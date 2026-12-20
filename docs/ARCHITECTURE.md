# CampusDrive Architecture

## 1. System diagram

```mermaid
flowchart LR
    subgraph Browser["Browser (Vercel static site)"]
        UI["React + Vite + Tailwind SPA"]
        SDK["supabase-js (anon key only)"]
    end

    subgraph Render["Render web service"]
        API["Express API"]
        MW["Auth + membership + role checks"]
        SVC["Services: files, quota, shares, activity"]
    end

    subgraph Supabase["Supabase project"]
        AUTH["Auth (email + password, JWT)"]
        DB[("PostgreSQL + RLS")]
        ST["Storage: private bucket campusdrive"]
    end

    UI -->|"/api/* with Bearer access token"| API
    UI -->|"public /s/:token fetch"| API
    UI -->|"login / signup / refresh"| SDK
    SDK --> AUTH
    API --> MW --> SVC
    MW -->|"verify JWT"| AUTH
    SVC -->|"service-role key"| DB
    SVC -->|"service-role key"| ST
    SVC -->|"verify user JWT"| AUTH
```

ASCII view:

```text
React SPA (Vercel)
   |  /api/*  + Bearer token          /s/:token (public)
   v                                        v
Express API (Render) ------------------> auth.getUser(token)
   |  membership + role check (tenant_members)
   |  validation: type, magic bytes, quota, versions, share expiry
   +--> PostgreSQL (service role)   tables: profiles, tenants, tenant_members,
   |                                          invite_codes, files, file_versions,
   |                                          share_links, activity_logs
   +--> Storage (service role)       private bucket: <tenant>/<file>/<version>.<ext>
   +--> Supabase Auth                verify JWT, signup/login/logout
```

## 2. Upload flow

```mermaid
flowchart TD
    A["POST /api/files (multipart)"] --> B["Verify JWT"]
    B --> C["Check membership in tenant_id"]
    C --> D["Validate extension + magic bytes + size > 0"]
    D --> E["Find existing file by name (case-insensitive)"]
    E --> F["Compute SHA-256; look for same hash in tenant"]
    F --> G{"Upload fits quota? (old pruned bytes counted as freed)"}
    G -- no --> H["413 QUOTA_EXCEEDED with limit/used/remaining/requested bytes"]
    G -- yes --> I{"Same SHA-256 already stored in tenant?"}
    I -- yes --> J["Reuse existing storage_path (deduplicated = true)"]
    I -- no --> K["Upload new object to private bucket"]
    J --> L["Insert file row (new file only) and version row"]
    K --> L
    L --> M["Update files: current_version_id, size, SHA-256, mime"]
    M --> N["Prune versions above 3; keep object if another version uses it"]
    N --> O["Recompute usage; sync tenants.storage_used_bytes"]
    O --> P["Write file.upload activity log"]
    P --> Q["201 { file, version, is_new_version, pruned_versions, deduplicated, usage }"]
```

Failure handling: if the database step fails after a new object upload, the object and inserted rows are removed. A reused dedup object is never removed by a failed upload.

## 3. Share flow

```mermaid
sequenceDiagram
    participant U as Member browser
    participant A as Express API
    participant D as PostgreSQL (service role)
    participant S as Storage
    participant P as Public visitor

    U->>A: POST /api/files/:id/share (Bearer token)
    A->>D: Check membership + file in tenant
    A->>D: Insert share_links (token 43 chars, expires_at = now + 10 min)
    A-->>U: 201 { share: { token, expires_at } }
    U->>P: Send URL https://frontend/s/<token>

    P->>A: GET /s/<token> (no login)
    A->>D: Look up share_links by token
    alt revoked_at is set
        A-->>P: 403 SHARE_REVOKED
    else expires_at is in the past
        A-->>P: 410 SHARE_EXPIRED
    else active
        A->>D: Load file + version in share tenant
        A->>S: Download version object
        A->>D: Insert file.download log (user_id null, via share_link)
        A-->>P: 200 file bytes (attachment, no-store)
    end
```

## 4. Version restore flow

```mermaid
flowchart LR
    A["POST /api/files/:id/versions/:versionId/restore"] --> B["Check JWT + membership + file in tenant"]
    B --> C["Load version belonging to this file and tenant"]
    C --> D{"Already current?"}
    D -- yes --> E["409 VERSION_ALREADY_CURRENT"]
    D -- no --> F["Update files.current_version_id, ext, mime, size, sha256"]
    F --> G["Write file.restore log"]
    G --> H["Recompute usage (unchanged)"]
    H --> I["200 { file, version, usage }"]
```

## 5. Data model

```mermaid
erDiagram
    profiles ||--o{ tenant_members : has
    profiles ||--o{ tenants : owns
    tenants ||--o{ tenant_members : has
    tenants ||--o{ invite_codes : has
    tenants ||--o{ files : has
    files ||--o{ file_versions : has
    files ||--o{ share_links : has
    file_versions ||--o{ share_links : points_to
    tenants ||--o{ activity_logs : records

    profiles {
        uuid id PK
        text full_name
        text avatar_url
    }
    tenants {
        uuid id PK
        text name
        text slug
        uuid owner_id
        bigint storage_used_bytes
    }
    tenant_members {
        uuid tenant_id PK
        uuid user_id PK
        text role
    }
    invite_codes {
        uuid id PK
        uuid tenant_id
        text code
        timestamptz expires_at
        int max_uses
        int uses
        timestamptz revoked_at
    }
    files {
        uuid id PK
        uuid tenant_id
        text name
        text ext
        uuid current_version_id
        bigint size_bytes
        text latest_sha256
    }
    file_versions {
        uuid id PK
        uuid file_id
        uuid tenant_id
        int version_no
        text storage_path
        bigint size_bytes
        text sha256
        uuid uploaded_by
    }
    share_links {
        uuid id PK
        text token
        uuid tenant_id
        uuid file_id
        uuid version_id
        timestamptz expires_at
        timestamptz revoked_at
    }
    activity_logs {
        bigint id PK
        uuid tenant_id
        uuid user_id
        text action
        uuid file_id
        text file_name
        jsonb metadata
        timestamptz created_at
    }
```

Notes:

- `file_versions.storage_path` is not unique after migration 006, so versions with the same SHA-256 in one tenant can share one stored object.
- `activity_logs.action` allows: `file.upload`, `file.download`, `file.share`, `file.restore`, `file.delete`, `member.join`, `invite.create`.
- Row Level Security is enabled on all app tables. Clients can read only rows in their tenants. Writes use the backend service role, except validated `create_tenant`/`join_tenant` RPCs and profile name/avatar columns.

## 6. Frontend routing in production

- Vercel serves the Vite build. All paths rewrite to `/index.html` so React Router handles `/app/*`, `/login`, `/s/:token` and other routes.
- The app reads `VITE_API_URL` (Render backend origin) for all API calls, downloads and public share fetches.
- The public share page is loaded from the Vercel origin, then fetches `${VITE_API_URL}/s/<token>`. CORS allows the Vercel origin and exposes `Content-Disposition` so the file name can be read.
- Locally `VITE_API_URL` is empty. Vite proxies `/api`, `/health` and `/s/` (non-HTML fetches only) to `http://127.0.0.1:4000`, so the same-origin setup works without CORS.
