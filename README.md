# Internal Image Server

TypeScript/Express file server with PostgreSQL (Prisma), API-key auth, optional AES-256-GCM file encryption, and Cloudflare R2 storage. Dropbox and Google Drive clients exist in the codebase but are currently disabled.

Interactive docs:

- Swagger UI: `http://localhost:3000/api-docs`
- OpenAPI JSON: `http://localhost:3000/api-docs.json`

## Features

- **Cloudflare R2 storage** (active default)
- **SuperAdmin JWT API** for user/domain management and key recovery
- **User API keys** via `X-API-Key` (hashed at rest; recovery keys supported)
- **Folders per domain**, pagination, upload/update/delete/list/download/URL
- **Optional per-file encryption** (`isProtected`) with keys wrapped by a key derived from the API key
- **Docker Compose** stack: Postgres → Prisma migrate → app

## Quick start

### 1. Environment

```bash
cp env.example .env
```

Fill in at least database, JWT, SuperAdmin, and Cloudflare R2 values (see [Environment variables](#environment-variables)).

### 2. Run with Docker Compose (recommended)

```bash
docker compose up -d --build
```

This starts:

1. `postgres` — PostgreSQL 15
2. `migration` — `npx prisma migrate deploy`
3. `app` — Node server on `${PORT:-3000}`

Postgres is not published to the host; the app reaches it on the Compose network.

Useful commands:

```bash
docker compose ps
docker compose logs -f app
docker compose down          # keep volumes
docker compose down -v       # wipe DB data
```

### 3. Local development (without full Compose app)

```bash
# Start only Postgres (or use your own DATABASE_URL)
docker compose up -d postgres

# Point DATABASE_URL at the DB, then:
npm install
npx prisma generate
npx prisma migrate deploy   # or: npx prisma db push
npm run dev                 # http://localhost:3000
```

Production locally:

```bash
npm run build
npm start
```

## Storage

### Cloudflare R2 (active)

Required env:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_R2_ACCESS_KEY_ID`
- `CLOUDFLARE_R2_SECRET_ACCESS_KEY`
- `CLOUDFLARE_R2_BUCKET_NAME`

Default provider in upload logic is `CLOUDFLARE_R2`. Objects are stored under:

`/{userId}/{domainId}/{folderName}/{fileId}.{ext}`

### Dropbox / Google Drive

Implementations remain under `src/services/`, but `storageFactory` currently refuses to enable them. Schema enum still includes `DROPBOX` and `GOOGLE_DRIVE` for historical rows.

## Environment variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL URL | Yes (local/non-Compose) |
| `DB_USER` / `DB_PASS` / `DB_NAME` | Used by Compose to build `DATABASE_URL` | Yes (Compose) |
| `PORT` | HTTP port | No (default `3000`) |
| `NODE_ENV` | `development` / `production` | No |
| `JWT_SECRET` | Signs SuperAdmin JWTs | Yes |
| `SUPERADMIN_EMAIL` | SuperAdmin login email | Yes |
| `SUPERADMIN_PASS` | SuperAdmin login password | Yes |
| `CLOUDFLARE_ACCOUNT_ID` | R2 account ID | Yes* |
| `CLOUDFLARE_R2_ACCESS_KEY_ID` | R2 access key | Yes* |
| `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | R2 secret | Yes* |
| `CLOUDFLARE_R2_BUCKET_NAME` | R2 bucket | Yes* |
| `DEFAULT_STORAGE_PROVIDER` | Passed in Compose; upload default is hardcoded to R2 | No |

\*Required for file storage to work with the current factory.

## Authentication

### Users (`X-API-Key`)

File and profile endpoints authenticate with:

```http
X-API-Key: <user-api-key>
```

API keys are shown only at creation/recovery. Domains are attached to users; if a user has multiple domains, pass `domainId` (body or query) on upload/list/folder calls.

### SuperAdmin (`Authorization: Bearer`)

```bash
curl -X POST http://localhost:3000/api/superadmin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-password"}'
```

Use the returned JWT as `Authorization: Bearer <token>` for SuperAdmin routes.

## API overview

Base URL: `http://localhost:3000`

### Health

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| GET | `/` | None | `"API is up and running!"` |

### User

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| GET | `/api/user/profile` | `X-API-Key` | Safe profile + domains |

### Files (max upload **10MB**)

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| POST | `/api/files/upload` | `X-API-Key` | multipart: `file`; optional `isProtected`, `folder`, `domainId`, `storageProvider` |
| PUT | `/api/files/:fileId` | `X-API-Key` | Replace file; optional `isProtected` |
| DELETE | `/api/files/:fileId` | `X-API-Key` | Delete from storage + DB |
| GET | `/api/files/all` | `X-API-Key` | List folder files; query: `folder`, `domainId`, `page`, `limit` |
| GET | `/api/files/folders` | `X-API-Key` | List folders; query: `domainId`, `page`, `limit` |
| GET | `/api/files/:fileId/url` | Optional* | Temporary URL; API key required if `isProtected` |
| GET | `/api/files/:fileId/download` | `X-API-Key` | Streams file; decrypts protected files |

\*Unprotected files can obtain a URL without a key; protected files require a valid API key.

### SuperAdmin

| Method | Path | Auth | Notes |
|--------|------|------|-------|
| POST | `/api/superadmin/login` | None | Returns JWT |
| POST | `/api/superadmin/logout` | Bearer | Invalidate current session |
| POST | `/api/superadmin/logout-all` | Bearer | Invalidate all sessions |
| GET | `/api/superadmin/sessions` | Bearer | List active sessions |
| GET | `/api/superadmin/health` | Bearer | Auth check |
| POST | `/api/superadmin/users` | Bearer | Create user (`userName`, `domains[]`); returns `apiKey` + `recoveryKey` once |
| GET | `/api/superadmin/users` | Bearer | Paginated list; `page`, `limit`, `search` |
| GET | `/api/superadmin/users/:userId` | Bearer | User detail |
| POST | `/api/superadmin/users/:userId/domains` | Bearer | Add domains |
| POST | `/api/superadmin/recover-key` | Bearer | Body: `userId`, `recoveryKey`; regenerates API + recovery keys |

## Examples

### Create a user (SuperAdmin)

```bash
TOKEN=$(curl -s -X POST http://localhost:3000/api/superadmin/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"your-password"}' | jq -r .token)

curl -X POST http://localhost:3000/api/superadmin/users \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"userName":"acme","domains":["example.com"]}'
```

Store `apiKey` and `recoveryKey` securely; they are not retrievable later except via recover-key.

### Upload

```bash
curl -X POST http://localhost:3000/api/files/upload \
  -H "X-API-Key: YOUR_API_KEY" \
  -F "file=@./photo.jpg" \
  -F "folder=images" \
  -F "isProtected=false"
```

Multi-domain users must also send `-F "domainId=DOMAIN_UUID"`.

### List files

```bash
curl "http://localhost:3000/api/files/all?folder=images&page=1&limit=20" \
  -H "X-API-Key: YOUR_API_KEY"
```

### Download / URL

```bash
curl -OJ http://localhost:3000/api/files/FILE_ID/download \
  -H "X-API-Key: YOUR_API_KEY"

curl http://localhost:3000/api/files/FILE_ID/url \
  -H "X-API-Key: YOUR_API_KEY"
```

### Recover API key

```bash
curl -X POST http://localhost:3000/api/superadmin/recover-key \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"userId":"USER_UUID","recoveryKey":"RECOVERY_KEY"}'
```

Protected files are re-wrapped so they remain decryptable with the new API key.

## Security notes

- **AES-256-GCM** for protected uploads; per-file key encrypted with a master key derived from the API key
- API keys / recovery keys stored as salted hashes (plus a lookup hash for API keys)
- SuperAdmin sessions are JWTs tracked in `SuperAdminSession` and can be revoked
- Upload size limited to 10MB (multer + controller)

## Project layout

```
src/
  index.ts              # Express app, CORS, Swagger, route mounts
  controllers/          # File handlers
  routes/               # /api/user, /api/files, /api/superadmin
  services/             # Storage, users, SuperAdmin, R2 (and unused Dropbox/Drive)
  middleware/           # API key + SuperAdmin auth, errors
  utils/encryption.ts   # Hashing + AES-GCM
prisma/schema.prisma
docker-compose.yml
Dockerfile
scripts/start.sh
env.example
```

## Scripts

| Script | Command |
|--------|---------|
| Dev | `npm run dev` |
| Build | `npm run build` |
| Start | `npm start` |
| Prisma CLI | `npm run prisma -- <args>` |
| Google Drive OAuth helper | `npm run setup-google-drive` (legacy; Drive provider disabled) |

## License

See [LICENSE](LICENSE).
