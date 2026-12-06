# Kitabi: Technical Report

*Structure with two paragraphs per section. Text is drafted from the repository (`CONTRACT.md`, code, migrations, CI). Items in [square brackets] need information that is not in the repository (measured results, names, dates) and must be filled in by the authors.*

**Title:** Kitabi (كتابي): A Free Online Library, Book Store, Reader Marketplace and Community Platform
**Authors:** [names]  **Supervisor:** [name]  **Date:** [date]

---

## 1. Abstract

Kitabi is a web platform that brings together four things that are usually separate: a free online library with an in-browser PDF reader, a fixed-price book store, a marketplace where readers sell used books, and a community where readers post, comment and review. It is aimed at Arabic-speaking readers and is available in Arabic, English and French. Orders are paid in cash on delivery, and a role-based admin panel lets a team manage orders, listings, prices, moderation and users.

The system is built from a build-free vanilla JavaScript frontend on Cloudflare Pages, an Express API on Render, and Supabase for authentication and the Postgres database, with Cloudinary for images and Resend for email. The design principle is that every write is checked on the server for identity, ban status and permission, and that prices are never trusted from the client. The project includes numbered migrations, a four-level automated test setup, and a CI pipeline; several parts remain unverified in a real environment, as described in the limitations section.

## 2. Introduction

Readers in the target market face three recurring problems: finding books that can be read legally and for free, buying books at predictable prices with cash payment, and passing on used books safely. Existing options tend to solve only one of these and rarely offer a community around the books. Kitabi addresses them in a single application with a consistent account, so a reader can read a free book, discuss it, buy a related one from the store, and sell their own copy afterwards.

The project goals were: (1) a complete and secure product that can be run on free hosting tiers, (2) clear separation between a thin client, an API for the sensitive flows, and a database that enforces its own rules, (3) a codebase that a small team can maintain without a build toolchain, and (4) documentation and tests that make each phase verifiable. The scope and the remaining gaps are recorded in `CONTRACT.md`, which is updated after every development phase. [Add motivation, target users and related systems if required by your course.]

## 3. Requirements

The functional requirements are grouped into accounts and access, library and reader, store and orders, reader marketplace, community, notifications, administration, reporting, and internationalization. Users are visitors (read-only), signed-in users, banned users, admin team members with permissions, owners, and an automated cron caller. Typical flows are: placing an order from approved listings, submitting a listing with photos for review, receiving a real-time notification when an order status changes, and an admin filtering and updating orders. The full list with identifiers and status is in `docs/SRS.md`.

Non-functional requirements concentrate on security (server-side checks, strict validation, row level security, strict content security policy), privacy (seller and customer contact data visible only to the owner and permitted admins), reliability under free-tier hosting (clean shutdown, reconnecting clients, retrying email), maintainability (no build step, numbered migrations, automated tests) and internationalization (RTL and three languages). Performance targets are modest and mostly expressed as design limits such as pagination caps and indexes; measured latency is [to be added after load testing].

## 4. System architecture

The frontend is a single-page application of plain JavaScript files with a hash-based router, served as static files by Cloudflare Pages together with two small Pages Functions (health check and an optional assistant proxy). Reads and community actions go from the browser to Supabase using the publishable key, protected by row level security and by `SECURITY DEFINER` functions. Orders, marketplace listings, image uploads and notifications go through a separate Express API on Render, which verifies the Supabase JWT, applies permissions, validates input, and uses the service role key to talk to the database.

The API also hosts a WebSocket endpoint that pushes notifications to the owner of an order, a small in-memory job queue for emails, and a scheduler for a weekly admin report. External services are Cloudinary (signed image uploads), Resend (email over HTTPS) and, optionally, an LLM provider. The deliberate split keeps simple flows cheap and fast while placing sensitive business logic where it can be tested and rate limited; the cost is that two enforcement points exist (database functions and API) and must stay consistent. The architecture diagram is in the repository `README.md`.

## 5. Database design

The schema is managed as five numbered Supabase migrations: base commerce tables, community and admin features, image URL columns, notifications, and an integrity migration that adds foreign keys, a junction table and indexes. There are seventeen tables including Supabase's `auth.users`. Orders and marketplace listings form a many-to-many relationship over time through `kitabi_order_items`, which stores the price at order time and is filled automatically by a trigger; the order's `items` column is retained as a snapshot for emails and history. The entity-relationship diagram is in `docs/ERD.md`.

Deletion behavior is chosen per relationship: user-generated content and personal data cascade with the account, while orders and listings are kept with their user link set to `NULL` so that financial and delivery records survive. A listing that appears in an order cannot be deleted. Indexes support the main queries (by status, by user, by creation date, by book key), and sensitive tables used only by the API have row level security enabled with no policies. Some relations are intentionally not foreign keys (reports pointing at posts, comments or reviews; book keys referring to a static catalog). The last migration and the seed data have been reviewed but not yet executed against a real Postgres instance.

## 6. API design

The API is versioned under `/api/v1` and exposes orders, listings, uploads, notifications and one cron-protected job, documented in `docs/openapi.yaml`. Responses use a uniform envelope (`data`, and `meta` for paginated lists), errors use a single shape with stable machine-readable codes, and request bodies are validated with strict schemas that reject unknown fields. List endpoints share one pagination model and, since phase 10, optional filters and sorting that are backward compatible and always end with the id so pages remain stable.

Business rules that used to live only in SQL are re-implemented in the controllers: price and shipping are computed from the database, order and listing status transitions follow the same rules as the database functions, final order states cannot be changed, and per-user hourly limits apply to orders and listings. Because the database functions rely on `auth.uid()` and cannot be called with the service role, the API performs multi-step operations with conditional updates and manual rollback rather than a database transaction; this prevents double selling but leaves rare partial states, which are reported as `PARTIAL_UPDATE`. A stronger solution would be dedicated SQL functions that take the user id as a parameter.

## 7. Security design

Authentication relies on Supabase JWTs verified by the API against the project's published keys, accepting only asymmetric algorithms and checking issuer, audience, role and subject. Authorization is permission-based: admin routes require a row in the admins table with the specific permission or the owner role, and banned users are blocked from all write routes. Resources of other users return `404` instead of `403`, and unknown request fields, external image URLs and other users' images are rejected. The browser is protected by a strict content security policy with no inline code, HSTS and frame blocking, and the API by helmet, an allow-list CORS policy and layered rate limits.

Uploads are limited to 2 MB, inspected by content to allow only JPEG, PNG and WebP, and stored in a per-user folder through signed uploads. WebSocket connections authenticate with the first message, are checked against the allowed origins, are limited in number and message rate, and are closed when the token expires. Emails escape all user text, reject header injection, mask addresses in logs and use idempotency keys. Known weaknesses are listed in the limitations section: in-memory counters and queues, no transaction around multi-step updates, open WebSocket connections surviving a ban until token expiry, and retained personal data in orders after account deletion.

## 8. Frontend implementation

The frontend deliberately has no build step: scripts are loaded in a fixed order from `index.html`, each file owns a group of routes (home and library, shop and marketplace, community, profile, reader, admin), and a small core module provides escaping, formatting and safe image handling. Internationalization is handled by a dictionary per language with Arabic as the fallback, RTL layout for Arabic, and persistence in local storage that also syncs to the account. The PDF reader uses PDF.js with a page-flip view, a text-to-speech listener with a sleep timer, and 3D book visuals for the home shelf and book viewer.

The data layer (`api.js`) hides where data comes from: when an API address is configured, orders, listings and uploads go through the Express API; otherwise they use Supabase functions directly, and in demo mode everything runs locally in the visitor's browser. API errors are normalized into short codes that the interface translates. The admin panel, extended in phase 10, shows two SVG charts (orders by status, sales by category), real server-side pagination, and filter sets for orders and listings. The charts, pager and mobile layout were checked in Node logic tests but [have not yet been inspected in a real browser].

## 9. Real-time notifications and background jobs

When an admin changes an order's status, the API first stores a notification and then pushes it over WebSocket to every open connection of the order's owner, so an offline user still finds it through the REST endpoint. The browser client reconnects with exponential backoff and jitter, detects dead connections with ping and pong, renews the token on the same connection before it expires, and fetches unread notifications after each reconnect because missed messages are not replayed. Read state is broadcast so that several tabs stay in sync.

Emails are sent through Resend using HTTPS rather than SMTP, because the chosen host blocks outbound SMTP on its free plan. A small in-memory queue runs jobs with limited concurrency and three retries with backoff, so a slow or failing email provider never delays or fails an order. A weekly summary for admins runs from an internal scheduler or, more reliably on a host that sleeps when idle, from an external cron call to a secret-protected endpoint. Because the queue and the WebSocket rooms live in process memory, queued emails can be lost on restart and the design supports a single instance only; Redis and an outbox table are the planned remedies.

## 10. Testing and quality assurance

The backend has two suites: a broad `node:test` suite exercising orders, listings, filters, uploads, notifications, WebSocket behavior, email and the frontend API client against an in-memory PostgREST fake, and a Vitest and supertest suite focused on authentication, authorization, validation, pagination, rate limiting and error shape. The frontend has jsdom unit tests for the core and internationalization modules (including a check that English and French keys exist in Arabic) and a small Playwright end-to-end suite running the site in demo mode. All external services are mocked, so no secrets are needed to run tests.

The current status is: [fill in pass counts after running `npm test` in `server/` and `tests/`]. The eight tests added in phase 10 for the new filters had not been run when this report was drafted. Gaps worth stating honestly are the lack of end-to-end tests against real Supabase, Cloudinary and Resend, the lack of a coverage report and lint step, no test applying the migrations to a real Postgres, and thin automated coverage of most frontend files. A manual browser review of the admin panel is still pending.

## 11. Deployment and CI/CD

The frontend is deployed with Cloudflare Pages from Git (`main` for production, `develop` for preview), with a build command that removes server code, migrations and documentation so they are not published. The API is deployed with a Render Blueprint using the `server/` root directory, a health check and automatic deploys, and its secrets are entered only in the Render dashboard. Database changes are applied manually with the Supabase CLI (`supabase db push`), and the seed file is for local development only.

Continuous integration runs on every push to the main branches and on every pull request, with three parallel jobs for the backend suites, the frontend unit tests and the end-to-end tests. Deployments are not yet gated on CI results, no job applies migrations to a throwaway database, and the workflow had not yet run on GitHub at the time of writing. Operational notes include the need for asymmetric JWT signing keys in Supabase, keeping the content security policy in sync between the headers file and the HTML meta tag, and using an external cron because the free API tier sleeps.

## 12. Results and evaluation

Functionally, the delivered system covers the full scope of the requirements document except the items marked as planned (seller payout, translated legal pages, notifications for listing changes). Phase 10 moved admin lists from loading everything at once to real pagination with server-side filters, and added a counters endpoint and two charts. [Add measurements here: response times of the main endpoints, page weight, Lighthouse scores, test counts, number of tables and lines of code, user feedback if any.]

The evaluation of non-functional goals is currently by design review rather than measurement: security controls are implemented and tested with mocks, scalability is limited by design to one instance, and availability depends on free hosting tiers. A meaningful evaluation would add load tests on the order and listing endpoints, a review of the content security policy in a real browser, a real email delivery test with a verified domain, and a trial run of the migrations from an empty database.

## 13. Limitations and future work

The main limitations are architectural and operational. The API cannot run on more than one instance without a shared store for rate limits, WebSocket delivery and email queueing. Multi-step operations are not atomic, community, reviews, store and user management still rely on direct database access protected only by row level security and functions, and account deletion leaves order and listing records with personal contact fields. There is no cleanup of unused uploaded images, no email for order status changes, and the legal pages are available only in Arabic.

Future work, in suggested order: run and fix the pending verification steps (tests, migrations, CI, manual browser review); add dedicated SQL functions or a transaction to make order placement atomic; introduce Redis and an outbox table; add API endpoints and tests for the remaining domains so there is one enforcement point; implement seller payouts and a privacy-compliant anonymization policy; add listing-status notifications; and extend monitoring with structured logs, error tracking and uptime alerts.

## 14. Conclusion

Kitabi demonstrates that a complete reading, buying, selling and discussion platform can be delivered with a small, build-free frontend, a thin and well-tested API, and a database that enforces its own rules, while remaining deployable on free tiers. The explicit contract document, numbered migrations, strict validation and automated tests give the project a base that can be extended phase by phase.

The most valuable next step is not new features but verification in real environments: running the migrations on a real database, running the pipeline on GitHub, and reviewing the admin panel in real browsers on mobile and desktop. Once these checks pass, the remaining items are scaling and compliance improvements rather than structural changes.

## References

- Project contract: `CONTRACT.md`
- Requirements: `docs/SRS.md`
- Database diagram: `docs/ERD.md`
- API specification: `docs/openapi.yaml`
- Supabase documentation (Auth, Row Level Security, CLI): https://supabase.com/docs
- Express 5, zod, jose, ws, multer: package documentation
- Cloudinary signed uploads; Resend API: provider documentation
- [Add any papers, books or sites cited by the authors]
