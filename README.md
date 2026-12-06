# Kitabi (كتابي)

A free online library with an in-browser PDF reader, plus a fixed-price book store, a peer-to-peer used-book marketplace, a reader community, and a role-based admin panel. Payment is cash on delivery.

## Table of contents

1. [Overview](#overview)
2. [Live URLs](#live-urls)
3. [Architecture](#architecture)
4. [Roles](#roles)
5. [Test credentials](#test-credentials)
6. [Setup](#setup)
7. [Tests](#tests)
8. [CI/CD](#cicd)
9. [Security](#security)

Documentation:

| Document | Purpose |
|---|---|
| [`CONTRACT.md`](CONTRACT.md) | Source of truth for the project, updated every phase (Arabic) |
| [`docs/ERD.md`](docs/ERD.md) | Database entity-relationship diagram and deletion rules |
| [`docs/openapi.yaml`](docs/openapi.yaml) | OpenAPI 3.0 specification of the Render API (`/api/v1`) |
| [`docs/SRS.md`](docs/SRS.md) | Short software requirements specification (functional and non-functional) |
| [`docs/TECHNICAL_REPORT.md`](docs/TECHNICAL_REPORT.md) | Technical report with two paragraphs per section |

---

## Overview

| Area | What it does |
|---|---|
| **Free library** | Browse and read public-domain/free PDFs online (PDF.js reader with page-flip, text-to-speech, bookmarks). |
| **Store** | Catalog books with fixed prices set by admins; orders and "request a book" flow. |
| **Reader marketplace** | Users list used books (with photos); admins approve; buyers order; sellers' contact data stays private. |
| **Community** | Posts, comments, likes, reviews, reports, public reader profiles and shelves (favorites / reading / read / want). |
| **Admin panel** | Orders, listings, store prices, moderation, reviews, users (ban), team and permissions, site settings, shipping fees, audit log, KPIs and charts. |
| **Realtime** | Order-status notifications pushed over WebSocket, with REST fallback. |
| **Email** | Order confirmation and a weekly admin report via Resend. |

**Stack**

- **Frontend:** Vanilla JavaScript, no build step, RTL-first, `ar` / `en` / `fr`, hash-based router. Hosted on Cloudflare Pages.
- **API:** Node.js + Express 5 (ES modules), `zod` validation, `ws`, `multer`, `jose`. Hosted on Render. Lives in `server/`.
- **Backend services:** Supabase (Auth, Postgres, Row Level Security, RPC functions), Cloudinary (images), Resend (email).
- **Demo mode:** if `config.js` has no Supabase keys, the frontend runs entirely on the visitor's device (local storage).

> Language note: the UI and `CONTRACT.md` are in Arabic/Egyptian dialect; this README and the other engineering documents are in English.

---

## Live URLs

| Service | URL |
|---|---|
| Production site (Cloudflare Pages, `main`) | |
| Preview site (Cloudflare Pages, `develop`) | |
| API (Render) | |
| API health check | |
| Supabase project | |
| Repository | |

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser"]
        SPA["Vanilla JS SPA<br/>(hash router, ar/en/fr)"]
    end

    subgraph CF["Cloudflare Pages"]
        STATIC["Static site<br/>index.html, JS, CSS, PDFs"]
        FN["Pages Functions<br/>/api/health, /api/chat"]
    end

    subgraph Render["Render (Node 20 + Express)"]
        API["REST /api/v1<br/>orders, listings, uploads,<br/>notifications, jobs"]
        WS["WebSocket /ws<br/>(per-user rooms)"]
        Q["In-memory job queue<br/>+ weekly scheduler"]
    end

    subgraph SB["Supabase"]
        AUTH["Auth (JWT, JWKS)"]
        PG[("Postgres + RLS<br/>+ RPC functions")]
    end

    CLD["Cloudinary<br/>(signed uploads)"]
    MAIL["Resend<br/>(email)"]
    LLM["LLM provider<br/>(optional)"]
    CRON["External cron<br/>(optional)"]

    SPA -->|load| STATIC
    SPA -->|"sign in / RPC / PostgREST<br/>(publishable key + RLS)"| SB
    SPA -->|"Bearer JWT"| API
    SPA <-->|"auth + notifications"| WS
    SPA -.->|"images (https)"| CLD
    SPA -->|assistant| FN
    FN -.-> LLM

    API -->|"verify JWT (JWKS)"| AUTH
    API -->|"service_role queries"| PG
    API -->|"signed upload"| CLD
    API --> Q
    Q -->|"order confirmation,<br/>weekly report"| MAIL
    WS --- API
    CRON -.->|"POST /jobs/weekly-report<br/>x-cron-secret"| API
```

**How requests flow**

- **Reads and community writes** (shelves, profile, posts, comments, likes, reviews, store prices, settings, admin lists) go from the browser straight to Supabase. Security there is enforced by RLS and by `SECURITY DEFINER` RPC functions that check login, ban status and permission.
- **Orders, marketplace listings, image uploads and notifications** go through the Render API (enabled when `API_URL` is set in `config.js`). The API verifies the Supabase JWT, applies permissions, validates input strictly, and talks to the database with the `service_role` key. Prices and shipping fees are always computed server-side from the database.
- **Order status changes** (`PATCH /orders/:id/status`) store a notification first and then push it over WebSocket to every open connection of the order's owner.
- **Admin list pages** read one page at a time from `GET /orders?scope=all` and `GET /listings?scope=all`, with filters and sorting; charts use `kitabi_admin_stats()` and `GET /listings/stats?include=sales`.

**Repository layout (short)**

```
index.html, *.js, *.css     frontend (no build)
lang/                       ar.js en.js fr.js
functions/api/              Cloudflare Pages Functions (health, chat)
server/                     Express API (src/, test/, vitest/, testing/)
supabase/                   migrations/ (0001..0005) + seed.sql
tests/                      frontend unit (Vitest + jsdom) and E2E (Playwright)
frontend/                   new Vue 3 + Vite + Pinia frontend (phase 1: foundation only; reads ../lang, ../config.js, ../theme-init.js)
.github/workflows/ci.yml    CI
render.yaml                 Render Blueprint
```

---

## Roles

| Role | How it is determined | Can do |
|---|---|---|
| **Visitor (guest)** | "Continue as guest" in the UI (an anonymous Supabase session or no session) | Browse, read, listen. Any like, comment, order, listing or shelf action prompts sign-in. |
| **User** | Signed-in Supabase account, not banned | Everything a visitor can, plus: profile and shelves, posts/comments/likes/reviews/reports, place orders and book requests, submit listings, upload images, see own orders and notifications. |
| **Banned user** | Row in `kitabi_bans` (optionally with an expiry) | Read-only. Write endpoints return `403 BANNED`. |
| **Admin team member** | Row in `kitabi_admins` with a list of `perms` | Only the areas covered by their permissions (see below). |
| **Owner** | `kitabi_admins.role = 'owner'` | All permissions, including `team`. |
| **Cron caller** | Header `x-cron-secret` equals `CRON_SECRET` | Only `POST /api/v1/jobs/weekly-report`. |

**Permissions** (`kitabi_admins.perms`): `orders`, `listings`, `catalog`, `community`, `reviews`, `users`, `settings`, `team`, `audit`. An owner passes every check; any other admin needs the specific permission. Permission lookups are cached for `ADMIN_CACHE_TTL_MS` (default 30 s), so a revoked permission can take up to that long to take effect on the API.

The admin UI offers preset team roles (admin, community moderator, orders manager, store manager, owner) that map to these permissions. Checks are enforced on the server (SQL RPCs and API middleware), not only in the UI.

---

## Test credentials

No shared credentials are published for the live environments. Fill this table in for your deployment.

| Role | Email | Password | Environment | Notes |
|---|---|---|---|---|
| | | | | |
| | | | | |
| | | | | |

For **local development only**, `supabase/seed.sql` creates demo accounts (for example `ahmed.hassan@kitabi.test`, an Owner) that share one development password documented in `supabase/seed.sql` and `اقرأني_خطوات_التشغيل.md`. Never run the seed against a real project.

---

## Setup

### Prerequisites

- Node.js **20.6+** (the CI uses Node 22)
- [Supabase CLI](https://supabase.com/docs/guides/cli) (for the database)
- A Supabase project (or the local stack via the CLI)
- Optional: Cloudinary account (image upload), Resend account with a verified domain (email), `wrangler` for serving the site locally with Pages Functions

### 1. Database

Local development:

```bash
supabase start
supabase db reset        # applies migrations 0001..0005, then seed.sql
```

Real project:

```bash
supabase link --project-ref <ref>
supabase db push         # applies pending migrations only; seed.sql is NOT applied
```

Notes:

- Apply at least `0003_listing_image_urls.sql` before deploying the API, otherwise `POST /listings` fails with `500 DB_ERROR`.
- `0005` deletes orphaned rows (rows whose `user_id` no longer exists in `auth.users`) before adding foreign keys. Back up first on real data.
- If you previously ran the old setup SQL by hand, mark those migrations as applied first with `supabase migration repair --status applied <versions>`.

Create the first admin after signing up through the site:

```sql
insert into kitabi_admins (user_id)
select id from auth.users where lower(email) = lower('you@example.com')
on conflict do nothing;
```

### 2. Supabase project settings

- Authentication → Providers → Email enabled; decide on "Confirm email".
- URL Configuration: set Site URL and add it (and `<url>/**`) to Redirect URLs.
- Enable CAPTCHA (Cloudflare Turnstile) under Attack Protection to limit fake sign-ups.
- The project must use asymmetric JWT signing keys. Open `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`: if it returns `{"keys":[]}`, migrate to JWT Signing Keys, otherwise the API rejects every token (HS256 is rejected on purpose).

### 3. API (`server/`)

```bash
cd server
cp .env.example .env     # fill in values
npm install
npm run dev              # node --watch --env-file=.env src/server.js
```

Key environment variables (full list in `server/.env.example` and `CONTRACT.md` §7):

| Variable | Required | Purpose |
|---|---|---|
| `SUPABASE_URL` | yes | Project URL, no path. Used for JWKS verification and DB access. |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **Secret.** Bypasses RLS. Server only, never in Git or the frontend. |
| `CORS_ORIGINS` | yes (browser use) | Comma-separated allowed origins. Also checked on WebSocket `Origin`. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | all three or none | Image upload. Without them uploads and `POST /listings` return 500. |
| `RESEND_API_KEY`, `MAIL_FROM` | both or none | Email. Without them everything works but no email is sent. |
| `SITE_URL` | no | Frontend origin, used for the button in emails. |
| `ADMIN_REPORT_EMAILS` | no | Up to 10 recipients for the weekly report. |
| `CRON_SECRET` | no | 24+ characters. Enables `POST /api/v1/jobs/weekly-report`. |
| `PORT`, `NODE_ENV` | no | Defaults: `3000`, `development`. |
| `RATE_LIMIT_*`, `ADMIN_CACHE_TTL_MS` | no | Tuning knobs with safe defaults. |

Check it: `GET http://localhost:3000/api/health` should return `{"status":"ok", ...}`.

### 4. Frontend

The site is static. Edit `config.js`:

```js
window.KITABI_CONFIG = {
  SUPABASE_URL: "https://<ref>.supabase.co",
  SUPABASE_KEY: "<publishable key>",   // safe to expose; RLS protects data
  ADMIN_WHATSAPP: "",
  API_URL: "http://localhost:3000",    // no trailing slash; empty = Supabase-only, no realtime
  CHAT_ENDPOINT: ""                    // "/api/chat" to enable the optional LLM assistant
};
```

Serve it, for example:

```bash
npx wrangler pages dev . --port 8788   # matches the default CORS_ORIGINS in .env.example
```

Then open `/check.html` to verify the Supabase connection.

If your API runs on a different domain, update `connect-src` (both `https://` and `wss://`) in **both** `_headers` and the `<meta http-equiv="Content-Security-Policy">` tag in `index.html`, and set `API_URL`.

### 5. Deploy

- **Cloudflare Pages:** connect the repo; production branch `main`, preview branch `develop`. Set the build command to
  `rm -rf server supabase tests docs frontend render.yaml CONTRACT.md README.md CHANGES.md`
  so backend code and documentation are not published as static files. Optional variables for the assistant and health function: `SUPABASE_URL`, `SUPABASE_KEY`, `LLM_URL`, `LLM_KEY` (secret), `LLM_MODEL`.
- **Render:** create a Blueprint from `render.yaml` (root directory `server`, health check `/api/health`, auto-deploy). Enter secrets in the Render dashboard only.
- **Weekly report on Render's free plan:** the service sleeps after about 15 minutes idle, so the internal scheduler is not reliable. Use an external cron calling `POST /api/v1/jobs/weekly-report` with `x-cron-secret`, and set `REPORT_SCHEDULE_ENABLED=false`.

---

## Tests

| Suite | Location | Command | Notes |
|---|---|---|---|
| API integration (`node:test`) | `server/test/` | `cd server && npm test` | Orders, listings, admin filters, uploads, notifications, WebSocket, email, frontend `api.js` client. Uses an in-memory fake PostgREST, fake Cloudinary and fake Resend. |
| API (Vitest + supertest) | `server/vitest/` | `cd server && npm run test:vitest` | 10 tests: 401/403/400 paths, pagination, rate limits, error shape, DB failure handling. |
| Both API suites | | `cd server && npm run test:all` | |
| Frontend unit (Vitest + jsdom) | `tests/unit/` | `cd tests && npm test` | 6 tests for `core.js` and `i18n.js`, including en/fr key parity with ar. |
| End-to-end (Playwright) | `tests/e2e/` | `cd tests && npm run test:e2e` | 4 tests in demo mode (no Supabase, no API). First run: `npx playwright install chromium`. |

Current status and gaps:

- `server/test/admin-filters.test.js` (8 tests added in v14) has not been run yet; run `cd server && npm test` first and report failures.
- No external service is contacted by any test (all mocked). There is no E2E coverage against a real Supabase or API, and the real Resend/Cloudinary integrations have not been exercised.
- There is no coverage report, no lint step, and no test that applies the migrations to a real Postgres (`0005` and `seed.sql` have only been reviewed by reading).

---

## CI/CD

**Continuous integration** (`.github/workflows/ci.yml`): runs on every push to `main`/`master` and on every pull request, with four parallel jobs on Node 22 and no secrets required.

| Job | Working dir | Runs |
|---|---|---|
| `backend` | `server/` | `npm ci`, `npm test`, `npm run test:vitest` |
| `frontend-unit` | `tests/` | `npm ci`, `npm test` |
| `e2e` | `tests/` | `npm ci`, install Chromium, `npm run test:e2e`; uploads `playwright-report` on failure |
| `frontend-vue` | `frontend/` | `npm install`, `npm test`, `npm run build` |

`npm ci` requires committed `package-lock.json` files in `server/` and `tests/`. The workflow has been validated as YAML but has not yet run on GitHub, so the first push may expose environment issues (for example Playwright browser setup).

**Continuous deployment**

| Target | Trigger | Mechanism |
|---|---|---|
| Frontend | Push to `main` (production) or `develop` (preview) | Cloudflare Pages git integration; `_headers` applied automatically |
| API | Push to the branch Render tracks | Render Blueprint (`render.yaml`, `autoDeploy: true`) |
| Database | Manual | `supabase db push` from a trusted machine |

Gaps to be aware of: deployments are not gated on CI status (add branch protection and required checks), and no job applies migrations to a throwaway database (`supabase db reset` in CI would close that gap).

---

## Security

**Authentication and authorization**

- The API verifies Supabase JWTs with `jose` against the project's JWKS. Only asymmetric algorithms (ES256, RS256, EdDSA) are accepted. It checks `iss`, `aud = authenticated`, `role`, and that `sub` is a UUID. The same verifier authenticates WebSocket connections.
- `requireRole(...perms)` mirrors the SQL `kitabi_perm()` logic; `requireNotBanned` replaces the SQL ban check (which cannot see `auth.uid()` when called with `service_role`).
- Resource access never leaks existence: another user's order returns `404`, not `403`.
- Prices, shipping fees and totals are computed from the database. Request bodies are validated with strict `zod` schemas, so unexpected fields (such as `status` or `total`) are rejected with `400`.

**Data layer**

- Every Supabase table has Row Level Security enabled. Writes go through `SECURITY DEFINER` RPC functions that verify sign-in, ban status and permission, plus per-hour limits (for example 8 orders and 5 listings per user per hour).
- `kitabi_notifications` and `kitabi_order_items` have RLS enabled with no policies and revoked `anon`/`authenticated` grants, so only the API (service role) can reach them.
- Foreign keys define the deletion behavior: user content cascades with the account, while orders and listings keep their records with `user_id`/`seller_uid` set to `NULL`. See [`docs/ERD.md`](docs/ERD.md).
- The `service_role` key exists only in the API's environment (Render dashboard); it must never be committed or shipped to the browser. Only the publishable key lives in `config.js`.
- Admin actions that change order status/price and listing status are recorded in `kitabi_audit`.

**Transport and browser hardening**

- `_headers` sets a strict CSP (no inline scripts or styles; all JS/CSS are external files), HSTS, frame blocking, and Referrer/Permissions policies. The CSP is duplicated in a `<meta>` tag in `index.html`; keep both in sync.
- The API uses `helmet` (CSP `default-src 'none'; frame-ancestors 'none'`), an allow-list CORS policy (`CORS_ORIGINS`, no credentials), JSON body limit 100 KB, and `trust proxy = 1`.
- Rate limiting: a general limit (300 requests / 15 min / IP), a write limit (60 / 15 min / IP), and an upload limit (20 images / hour / user). Responses are `429 RATE_LIMITED` with `Retry-After`.

**Uploads**

- Images only: 2 MB limit, in-memory buffering, and the file's bytes are inspected (JPEG/PNG/WebP only; SVG and GIF are rejected even if labeled `image/*`).
- Uploads go to a per-user Cloudinary folder via signed upload with an allow-listed format list. `POST /listings` accepts only image URLs that exactly match what the API itself returned for that same user, so external URLs and other users' images are rejected.

**WebSocket**

- First-message `auth` is preferred over `?token=` (query tokens appear in proxy logs). Authentication must complete within 5 s. Origin is checked against `CORS_ORIGINS`. Each user can only receive their own notifications. Limits: 10 connections per user, 30 messages per 10 s, 4 KB per message. The server closes the connection when the token expires.

**Email and background jobs**

- All user-supplied text is HTML-escaped in email templates; `MAIL_FROM` and subjects reject CR/LF (header injection). Recipient addresses are validated strictly and masked in logs. Each email carries an idempotency key.
- `POST /jobs/weekly-report` requires `x-cron-secret` (24+ characters); the route is disabled (404) when `CRON_SECRET` is not set.

**Known limitations**

- Rate-limit counters, WebSocket rooms and the email queue live in process memory: they assume a single API instance and are lost on restart (Redis or a database outbox would be needed to scale).
- The API performs multi-step operations without a database transaction (it uses conditional updates and manual rollback). A crash between steps can leave a listing `reserved` without an order, or return `PARTIAL_UPDATE`.
- Banning a user or revoking permissions does not close an already-open WebSocket until the token expires (up to one hour); API permission changes can lag by the admin cache TTL.
- Deleting a user's data (`kitabi_delete_my_data`) removes their content but keeps orders and listings (name, phone and address remain, with `user_id` set to `NULL`). Full personal-data erasure needs a legal/accounting decision and extra code.
- Some features (community, reviews, store, users, settings) still go directly from the browser to Supabase and rely solely on RLS and RPC checks, not on the API.
- Enable CAPTCHA on Supabase Auth, and keep Cloudflare Pages from publishing `server/`, `supabase/` and documentation (see the build command above).
