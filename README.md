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
10. [Contributing](#contributing)

Documentation:

| Document | Purpose |
|---|---|
| [`CONTRACT.md`](CONTRACT.md) | Source of truth for the project, updated every phase (Arabic) |
| [`docs/ERD.md`](docs/ERD.md) | Database entity-relationship diagram and deletion rules |
| [`docs/openapi.yaml`](docs/openapi.yaml) | OpenAPI 3.0 specification of the Render API (`/api/v1`) |
| [`docs/SRS.md`](docs/SRS.md) | Short software requirements specification (functional and non-functional) |
| [`docs/TECHNICAL_REPORT.md`](docs/TECHNICAL_REPORT.md) | Technical report with two paragraphs per section |
| [`docs/WIREFRAMES.md`](docs/WIREFRAMES.md) | Low-fidelity wireframes (SVG) of login, library, store, cart, orders and the admin panel at 375 px and 1440 px |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Branch naming, commit format, one pull request per member, checks before review |
| [`DEPLOY.md`](DEPLOY.md) | How Git, Cloudflare Pages and Render fit together, and why the order matters (Arabic) |
| [`docs/DEPLOYMENT_CHECKLIST.md`](docs/DEPLOYMENT_CHECKLIST.md) | Ordered deployment steps to run by hand (Cloudflare Pages + Render) |
| [`docs/RLS_AND_RBAC.md`](docs/RLS_AND_RBAC.md) | Row Level Security and role-based access, read from the migrations and API code (Arabic) |
| [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) | Accessibility check results (axe-core, demo mode) (Arabic) |
| [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md) | Database performance analysis and measurement scripts (Arabic) |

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

- **Frontend (published):** `frontend/` is the Cloudflare Pages project (root directory `frontend`, build `npm ci && npm run build`, output `dist`). It is Vue 3 + Vue Router + Pinia + Vite (needs Node 20.19+); the Vue pages are written in separate work streams (until then the routes show placeholders). The build also copies the **legacy** Vanilla JavaScript site (RTL-first, `ar` / `en` / `fr`, hash-based router, PDF.js reader in `lib/`) into `dist/` byte for byte, with its `index.html` published as `/legacy`, so the pages that are not rewritten in Vue (reader, community, profile, sell, old home) keep working with the same look. The legacy sources stay at the repository root.
- **API:** Node.js + Express 5 (ES modules), `zod` validation, `ws`, `multer`, `jose`. Hosted on Render. Lives in `server/`.
- **Backend services:** Supabase (Auth, Postgres, Row Level Security, RPC functions), Cloudinary (images), Resend (email). Cloudflare Pages Functions in `functions/api/` (`/api/health`, and `/api/chat` for the optional assistant).
- **Quality tooling:** ESLint + Prettier configured in `server/` and `frontend/`; `node:test`, Vitest + supertest, Vitest + jsdom and Playwright for tests (see [Tests](#tests)); GitHub Actions for CI.
- **Demo mode:** if `config.js` has no Supabase keys, the frontend runs entirely on the visitor's device (local storage).

> Language note: the UI and `CONTRACT.md` are in Arabic/Egyptian dialect; this README and the other engineering documents are in English.

---

## Live URLs

The repository and the Supabase project are filled in. The site and the API have not been deployed yet, so those rows say so; fill in the **URL** and **Last verified** columns after each deployment.

| Service | URL | Branch / source | Last verified |
|---|---|---|---|
| Production site (Cloudflare Pages) | Not deployed yet | `main` | n/a |
| Preview site (Cloudflare Pages) | Not deployed yet | `develop` | n/a |
| API (Render) | Not deployed yet | `server/` via `render.yaml` | n/a |
| API health check | Not deployed yet | `<API URL>/api/health` | n/a |
| Supabase project | `https://txfzrjlvbqgfktyictgz.supabase.co` | | n/a |
| Repository | `https://github.com/martinmichael2000006-ai/kitabi` | `main` | 2026-12-09 |

---

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser"]
        SPA["Vue 3 app + legacy JS pages<br/>(ar/en/fr)"]
    end

    subgraph CF["Cloudflare Pages"]
        STATIC["Static site<br/>index.html, JS, CSS, PDFs"]
        FN["Pages Functions<br/>/api/health, /api/chat"]
    end

    subgraph Render["Render (Node 22 + Express)"]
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
index.html, *.js, *.css     legacy frontend (no build; copied unchanged into frontend/dist, index.html becomes /legacy)
lang/                       ar.js en.js fr.js
functions/api/              Cloudflare Pages Functions (health, chat); frontend/functions/api/ is an identical copy that Pages deploys (checked by frontend tests)
lib/                        third-party browser libraries (PDF.js reader, page-flip, orb)
server/                     Express API (src/, test/, vitest/, testing/)
scripts/                    smoke.sh (post-deploy checks), publish.mjs (checks, then commit + push) and Windows .bat helpers (publish, redeploy, check-all), build-all-in-one.mjs
supabase/                   migrations/ (0001..0007), seed.sql, all-in-one.sql, test/ (plain-Postgres shim, run.sh, run-migration-tests.sh, 0007 SQL test, perf/)
tests/                      frontend unit (Vitest + jsdom) and E2E (Playwright)
docs/                       ERD, SRS, OpenAPI, technical report, wireframes (docs/wireframes/*.svg)
frontend/                   Cloudflare Pages project: Vue 3 + Vite + Pinia (reads ../lang, ../config.js, ../theme-init.js; build/legacyStatic.js copies the legacy site into dist; public/_headers, public/_redirects)
.github/                    workflows/ci.yml (CI), workflows/keepalive.yml (Render free-tier ping) and pull_request_template.md
render.yaml                 Render Blueprint
CONTRACT.md, DEPLOY.md, CONTRIBUTING.md, CHANGES.md   project documents
```

---

## Roles

| Role | How it is determined | Can do |
|---|---|---|
| **Visitor (guest)** | "Continue as guest" in the UI (an anonymous Supabase session or no session) | Browse, read, listen. Any like, comment, order, listing or shelf action prompts sign-in. |
| **User** | Signed-in Supabase account, not banned | Everything a visitor can, plus: profile and shelves, posts/comments/likes/reviews/reports, place orders and book requests, submit listings, upload images, see own orders and notifications. |
| **Banned user** | Row in `kitabi_bans` (optionally with an expiry) | Read-only. Write endpoints return `403 BANNED`, and open WebSocket connections are closed with code `4423`. |
| **Admin team member** | Row in `kitabi_admins` with a list of `perms` | Only the areas covered by their permissions (see below). |
| **Owner** | `kitabi_admins.role = 'owner'` | All permissions, including `team`. |
| **Cron caller** | Header `x-cron-secret` equals `CRON_SECRET` | Only `POST /api/v1/jobs/weekly-report`. |

**Permissions** (`kitabi_admins.perms`): `orders`, `listings`, `catalog`, `community`, `reviews`, `users`, `settings`, `team`, `audit`. An owner passes every check; any other admin needs the specific permission. Permission lookups are cached for `ADMIN_CACHE_TTL_MS` (default 30 s), so a revoked permission can take up to that long to take effect on the API.

The admin UI offers preset team roles (admin, community moderator, orders manager, store manager, owner) that map to these permissions. Checks are enforced on the server (SQL RPCs and API middleware), not only in the UI.

For review and testing the project uses three accounts, **Admin**, **Staff** and **User**, which map onto these roles as described in [Test credentials](#test-credentials).

---

## Test credentials

Three roles are used for review and testing. They map onto the roles in [Roles](#roles):

| Test role | App role (`kitabi_admins`) | Permissions | What it can reach |
|---|---|---|---|
| **Admin** | `owner` | All nine, including `team` (stored as an empty `perms` list; an owner passes every check) | Every admin section: orders, sell requests, store prices, community, reviews, users, team, settings, activity log. |
| **Staff** | `moderator` (community moderator) | `community`, `reviews` | The Overview, Community and Reviews sections only. Orders, listings and the other sections are not shown in the UI, and `GET /api/v1/orders?scope=all` is rejected by `requireRole('orders')` with `403 FORBIDDEN`. |
| **User** | none (no row in `kitabi_admins`) | none | Everything a signed-in reader can do (profile, shelves, posts, orders, listings). `#admin` shows "No access". |

### Live environments

No credentials for a live environment are published in this repository, and none should be: it is a public repository, so never commit real emails or passwords here. Share live test accounts with reviewers privately. For local development use the seed accounts in the next section.

To create the three roles on a real project, sign up the three emails through the site, then run this in the Supabase SQL editor (the User account needs nothing more):

```sql
-- Admin: role defaults to 'owner', so no perms are needed.
insert into kitabi_admins (user_id)
select id from auth.users where lower(email) = lower('admin@example.com')
on conflict do nothing;

-- Staff: community moderator.
insert into kitabi_admins (user_id, role, perms)
select id, 'moderator', array['community', 'reviews'] from auth.users where lower(email) = lower('staff@example.com')
on conflict (user_id) do update set role = excluded.role, perms = excluded.perms;
```

An existing Owner can also add Staff from the admin panel (Team & permissions). Use a strong, unique password for every live account.

### Local development (seed data)

`supabase db reset` runs `supabase/seed.sql`, which creates eight confirmed demo accounts on the `@kitabi.test` domain that all share one password. Three of them cover the roles above:

| Role | Email | Password | Seeded as |
|---|---|---|---|
| Admin | `ahmed.hassan@kitabi.test` | `Kitabi@123` | `kitabi_admins` row with role `owner` and empty `perms` |
| Staff | `sara.mahmoud@kitabi.test` | `Kitabi@123` | `kitabi_admins` row with role `moderator` and perms `community`, `reviews` |
| User | `youssef.elsherif@kitabi.test` | `Kitabi@123` | No admin row. Has a confirmed market order (#2), a new store request (#10), one unread order notification, and two listings of his own |

The other five accounts in the seed (see `seed_people` in `supabase/seed.sql`) are regular users with the same password. These accounts and this password are for **local development only**: never run the seed against a real project, and never reuse the password.

---

## Setup

### Prerequisites

- Node.js **20.6+** for the API (the Vue frontend needs **20.19+**; the CI uses Node 22)
- [Supabase CLI](https://supabase.com/docs/guides/cli) (for the database)
- A Supabase project (or the local stack via the CLI)
- Optional: Cloudinary account (image upload), Resend account with a verified domain (email), `wrangler` for serving the site locally with Pages Functions

### 1. Database

Local development:

```bash
supabase start
supabase db reset        # applies migrations 0001..0007, then seed.sql
```

Real project:

```bash
supabase link --project-ref <ref>
supabase db push         # applies pending migrations only; seed.sql is NOT applied
```

Notes:

- `supabase db reset` also loads the demo accounts and sample data from `seed.sql` (see [Test credentials](#test-credentials)). `supabase db push` never does.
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

`config.js` stays at the repository root and is the single source: the build copies it to `dist/config.js` unchanged, and both the Vue app and the legacy pages read it.

Serve the built site as Cloudflare Pages would (static files, `_headers`, `_redirects` and `functions/`):

```bash
cd frontend
npm ci
npm run build                                   # vite build, then build/checkDist.js verifies dist/
npx wrangler pages dev dist --port 8788         # matches the default CORS_ORIGINS in .env.example
```

For day-to-day Vue work use `npm run dev` (http://localhost:5173); the legacy site is served in dev too, at `/legacy`. The legacy site alone can still be served from the repository root (`npx wrangler pages dev . --port 8788`, as the E2E tests do).

Open `/check.html` to verify the Supabase connection.

**How the legacy pages open from the new navigation.** The pages that are not rewritten in Vue live in the legacy router, which uses `#` routes: `/legacy` (old home), `/legacy#community`, `/legacy#sell`, `/legacy#profile`, `/legacy#read/<id>`, `/legacy#u/<id>`. In Vue components link to them with a plain `<a href="/legacy#community">` (a full page load), not `<router-link>`. Direct visits to `/community`, `/sell`, `/profile`, `/read/..` and `/u/..` are redirected to the matching `/legacy#...` by `frontend/public/_redirects`. Vue and legacy share the same origin and the same storage keys, so the session carries over. Links inside the legacy header (library, store, market) stay inside the legacy site.

If your API runs on a different domain, update `connect-src` (both `https://` and `wss://`) in **all** of: `frontend/public/_headers` (keep it identical to the root `_headers`), the `<meta http-equiv="Content-Security-Policy">` tag in the root `index.html` (published as `legacy.html`), and the `CSP` constant in `frontend/build/legacyPlugin.js` (the `<meta>` of the Vue `index.html`); then set `API_URL` in `config.js`. `npm run build` fails if `API_URL` is set and its domain is missing from `connect-src`, or if the three policies disagree.

### 5. Deploy

- **Cloudflare Pages:** connect the repo; production branch `main`, preview branch `develop`; framework preset None; **root directory `frontend`**; **build command `npm ci && npm run build`**; **build output directory `dist`**; environment variable `NODE_VERSION=22`. Only `dist/` is published, so `server/`, `supabase/`, `docs/` and the other project files are never served (the old `rm -rf ...` build command is no longer needed). `dist/_headers` carries the CSP and security headers, `dist/_redirects` the legacy redirects. Pages Functions come from `frontend/functions/`. Optional variables for the assistant and health function: `SUPABASE_URL`, `SUPABASE_KEY`, `LLM_URL`, `LLM_KEY` (secret), `LLM_MODEL`. Details and order of steps in DEPLOY.md.
- **Render:** create a Blueprint from `render.yaml` (root directory `server`, health check `/api/health`, auto-deploy after CI checks pass via `autoDeployTrigger: checksPass`). See DEPLOY.md and docs/DEPLOYMENT_CHECKLIST.md; verify with `scripts/smoke.sh`. Enter secrets in the Render dashboard only.
- **Weekly report on Render's free plan:** the service sleeps after about 15 minutes idle, so the internal scheduler is not reliable. Use an external cron calling `POST /api/v1/jobs/weekly-report` with `x-cron-secret`, and set `REPORT_SCHEDULE_ENABLED=false`.

---

## Tests

| Suite | Location | Command | Notes |
|---|---|---|---|
| API integration (`node:test`) | `server/test/` | `cd server && npm test` | 136 tests: orders, listings, admin filters, uploads, notifications, WebSocket, email, frontend `api.js` client. Uses an in-memory fake PostgREST, fake Cloudinary and fake Resend. |
| API (Vitest + supertest) | `server/vitest/` | `cd server && npm run test:vitest` | 10 tests: 401/403/400 paths, pagination, rate limits, error shape, DB failure handling. |
| Both API suites | | `cd server && npm run test:all` | |
| Frontend unit (Vitest + jsdom) | `tests/unit/` | `cd tests && npm test` | 6 tests for `core.js` and `i18n.js`, including en/fr key parity with ar. |
| End-to-end (Playwright) | `tests/e2e/` | `cd tests && npm run test:e2e` | 39 tests in demo mode (no Supabase, no API): site, admin, health, validation, XSS and accessibility checks. First run: `npx playwright install chromium`. |
| Vue + build (`node:test`) | `frontend/tests/` | `cd frontend && npm test` | 129 tests: auth, router guards, language, API client, and the legacy copy plugin / `dist` checker (byte-identical copy, CSP consistency, redirects, `functions/` and `_headers` parity). `npm run build` also runs `build/checkDist.js` on the real `dist/`. |
| Lint (ESLint) | `server/`, `frontend/` | `npm run lint` in each | Flat config with `eslint-config-prettier`. Run by CI for the backend and frontend-vue jobs. |
| Database scripts | `supabase/test/` | `DATABASE_URL=postgres://user:pass@localhost:5432/kitabi_test supabase/test/run.sh` | Applies a small Supabase shim, all migrations (`0001`..`0007`) and `seed.sql` to an **empty** plain-Postgres database and stops at the first error. `supabase/test/run-migration-tests.sh` does the same and then runs the SQL tests (`test/*.test.sql`, currently the `0007` ban check). Not run by CI. |

Current status and gaps:

- The server, Vitest, frontend unit and Vue counts above were measured by running the suites on Node 22 (all passing), and the E2E count comes from `npx playwright test --list`. The earlier results recorded in [`CHANGES.md`](CHANGES.md) (Phase 1 report) predate later additions to the suites. Re-run the commands to refresh the numbers on your machine.
- No external service is contacted by any test (all mocked). There is no E2E coverage against a real Supabase or API, and the real Resend/Cloudinary integrations have not been exercised. The API tests use a fake PostgREST, so the controllers are not tested against the real SQL.
- The database check runs on plain PostgreSQL with a shim, not on Supabase itself, so GoTrue behavior and the grants Supabase adds automatically are not covered.
- ESLint covers `server/` and `frontend/` only (not the root `*.js` files, `functions/` or `tests/`). Prettier is configured but not enforced: `format:check` reports files that do not match, so run `npm run format` in its own commit.
- There is no coverage report.

---

## CI/CD

**Continuous integration** (`.github/workflows/ci.yml`): runs on every push to `main`/`master` and on every pull request, with four parallel jobs on Node 22 and no secrets required.

| Job | Working dir | Runs |
|---|---|---|
| `backend` | `server/` | `npm ci`, `npm run lint`, `npm test`, `npm run test:vitest` |
| `frontend-unit` | `tests/` | `npm ci`, `npm test` |
| `e2e` | `tests/` | `npm ci`, install Chromium, `npm run test:e2e`; uploads `playwright-report` on failure |
| `frontend-vue` | `frontend/` | `npm ci`, `npm run lint`, `npm test`, `npm run build` (includes the `dist/` checks: legacy files byte-identical, CSP, redirects) |

`npm ci` requires committed `package-lock.json` files in `server/` and `tests/`. The workflow was validated as YAML before the repository was published; check the **Actions** tab on GitHub for the result of its first run, which may expose environment issues (for example Playwright browser setup).

**Continuous deployment**

| Target | Trigger | Mechanism |
|---|---|---|
| Frontend | Push to `main` (production) or `develop` (preview) | Cloudflare Pages git integration (root `frontend`, `npm ci && npm run build`, output `dist`); `_headers` and `_redirects` come from `frontend/public/` |
| API | Push to the branch Render tracks | Render Blueprint (`render.yaml`, `autoDeployTrigger: checksPass`) |
| Database | Manual | `supabase db push` from a trusted machine |

Gaps to be aware of: deployments are not gated on CI status (add branch protection and required checks), and no job applies migrations to a throwaway database (running `supabase/test/run.sh` against a Postgres service container in CI would close that gap).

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
- Enable CAPTCHA on Supabase Auth. Cloudflare Pages publishes only `frontend/dist`, so `server/`, `supabase/` and documentation are not served; do not enable Cloudflare Web Analytics auto-injection without adding its script host to the CSP (`script-src 'self'` would block it).

---

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md). In short: work on a `feature/*` branch, open one pull request per team member into `develop`, run the checks for the folders you touched, and fill in the pull request template.
