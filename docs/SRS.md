# Kitabi: Software Requirements Specification (short form)

| | |
|---|---|
| Product | Kitabi (كتابي) |
| Version | Matches repository state at phase 10 (admin panel improvements) |
| Source of truth | `CONTRACT.md` (Arabic). Where this document and the code disagree, the code and `CONTRACT.md` win. |
| Status | Draft for review |

## 1. Purpose and scope

Kitabi is a web platform that combines a free online library with an in-browser PDF reader, a fixed-price book store, a peer-to-peer used-book marketplace, a reader community and a role-based admin panel. Payment is cash on delivery.

**In scope:** the static web frontend, the Express API (`server/`), the Supabase database (schema, RLS, RPC functions), image upload, real-time order notifications, transactional and weekly emails.

**Out of scope (current version):** online payment, paying sellers, native mobile apps, API endpoints for community/reviews/store/users (these still go directly to Supabase), automatic cleanup of uploaded images, email for order status changes, full personal-data erasure.

## 2. Definitions

| Term | Meaning |
|---|---|
| Listing | A used book offered by a reader in the marketplace. Needs admin approval before it is public. |
| Store book | A catalog book with an admin-set price (`kitabi_store`). |
| Book request | An order of kind `request` for a catalog book (price may be set later by an admin). |
| Market order | An order of kind `market` containing marketplace listings. |
| Perm | An admin permission: `orders`, `listings`, `catalog`, `community`, `reviews`, `users`, `settings`, `team`, `audit`. |
| RLS | Row Level Security in Postgres. |
| RPC | A Postgres function called through Supabase. |

## 3. Users and roles

| Role | Description |
|---|---|
| Visitor | Not signed in or continuing as guest. Read-only access. |
| User | Signed-in, not banned. |
| Banned user | Signed-in but blocked from all write actions. |
| Admin team member | Has `kitabi_admins` row with one or more perms. |
| Owner | Admin with all perms, including team management. |
| Cron caller | Automated caller holding the cron secret. |

## 4. Functional requirements

Priority: **M** must, **S** should, **C** could. Status reflects the current code: **Done**, **Partial**, **Planned**.

### 4.1 Accounts and access

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-001 | The system shall let a person register and sign in with email and password through Supabase Auth. | M | Done |
| FR-002 | The system shall support Google sign-in. | S | Done |
| FR-003 | The system shall let a person continue as a visitor with read-only access (browse, read, listen). | M | Done |
| FR-004 | When a visitor attempts a write action, the system shall ask them to sign in and return them to the same place afterwards. | M | Done |
| FR-005 | The system shall let an admin ban a user, with a reason and optional duration, and unban them. A banned user shall be unable to perform any write action. | M | Done |
| FR-006 | The system shall let a user delete their own content (`kitabi_delete_my_data`). | S | Partial (orders and listings are retained) |

### 4.2 Library and reader

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-010 | The system shall list free books by category with search. | M | Done |
| FR-011 | The system shall display book details, ratings and reviews. | M | Done |
| FR-012 | The system shall provide an in-browser PDF reader with page navigation and page-flip effect. | M | Done |
| FR-013 | The system shall provide text-to-speech listening with start position choice, speed, voice and a sleep timer. | S | Done |
| FR-014 | A signed-in user shall be able to add a review (rating 1 to 5 and text up to 1000 characters), one per book, and delete their own. | M | Done |
| FR-015 | A signed-in user shall be able to organize books into shelves: favorites, reading, read, want. | S | Done |
| FR-016 | The system shall let the user set a yearly reading goal (0 to 1000). | C | Done |

### 4.3 Store and orders

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-020 | The system shall display store books with admin-set prices and stock status; books without a price shall show "price set on confirmation". | M | Done |
| FR-021 | A signed-in, non-banned user shall be able to place an order for one to 20 approved listings. | M | Done |
| FR-022 | A signed-in, non-banned user shall be able to request a catalog book. | M | Done |
| FR-023 | The system shall compute prices, shipping fee and total on the server from the database and never from client input. | M | Done |
| FR-024 | The system shall validate contact data: name 2 to 80 characters; phone and WhatsApp 8 to 15 digits/plus; address 8 to 300 characters; governorate present in the shipping table. | M | Done |
| FR-025 | The system shall limit each user to 8 orders per hour. | M | Done |
| FR-026 | A user shall see their own orders and order details, never other users' orders. | M | Done |
| FR-027 | The system shall send an order confirmation email to the signed-in user when email is configured, without delaying the order response. | S | Done |
| FR-028 | Order statuses shall be `new`, `confirmed`, `shipped`, `delivered`, `cancelled`; `delivered` and `cancelled` shall be final. | M | Done |

### 4.4 Reader marketplace

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-030 | A signed-in, non-banned user shall be able to upload one image (JPEG, PNG or WebP, up to 2 MB), limited to 20 per hour. | M | Done |
| FR-031 | A signed-in, non-banned user shall be able to submit a listing with title, condition, price (1 to 100000), category, up to two photos and seller contact data. It shall start as `pending`. | M | Done |
| FR-032 | The system shall accept only photo URLs that were produced by the upload endpoint for the same user. | M | Done |
| FR-033 | The system shall limit each seller to 5 submissions per hour. | M | Done |
| FR-034 | The public marketplace shall show only approved listings and never expose seller contact data. | M | Done |
| FR-035 | A seller shall be able to see their own listings in all statuses. | M | Done |
| FR-036 | Reserving shall happen when an order is placed; `delivered` shall mark listings `sold`; `cancelled` shall return them to `approved`. | M | Done |
| FR-037 | Seller payout (paying the seller the book price). | C | Planned |

### 4.5 Community

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-040 | A user shall be able to create, edit and delete posts (body 10 to 2000 characters, optional rating and book). | M | Done |
| FR-041 | A user shall be able to comment (1 to 500 characters), like and unlike, and delete their own comments. | M | Done |
| FR-042 | A user shall be able to report a post, comment or review with a reason. | M | Done |
| FR-043 | The system shall let users set a public or private profile and show public profiles to others. | S | Done |
| FR-044 | The feed shall support sorting, search, and filtering by book or user, and a sidebar of most-discussed books. | S | Done |

### 4.6 Notifications

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-050 | When an order's status changes, the system shall store a notification for the order's owner and push it in real time to all of the owner's open connections. | M | Done |
| FR-051 | A user shall be able to list notifications (with unread count), mark one as read, and mark all as read. | M | Done |
| FR-052 | Read state shall be synchronized across the user's open tabs and devices. | S | Done |
| FR-053 | Notifications for listing status changes or reservations. | C | Planned |

### 4.7 Administration

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-060 | The system shall restrict each admin area to users holding the matching permission, with `owner` allowed everywhere. | M | Done |
| FR-061 | An admin with `orders` shall list all orders with search, status, kind, governorate, total range, date range and sorting, paginated. | M | Done |
| FR-062 | An admin with `orders` shall change order status, set the price of request orders, and add an internal note. | M | Done |
| FR-063 | An admin with `listings` shall list all listings with filters and sorting, and approve, reject or reset a listing. | M | Done |
| FR-064 | An admin with `listings` shall see counters by status and sales by category. | S | Done |
| FR-065 | An admin with `catalog` shall add, edit, hide and price store books, including bulk pricing. | M | Done |
| FR-066 | An admin with `community` or `reviews` shall hide or restore posts, comments and reviews, and resolve reports. | M | Done |
| FR-067 | An admin with `users` shall search users and ban or unban them. | M | Done |
| FR-068 | An admin with `team` shall add and remove team members and set their role and permissions. | M | Done |
| FR-069 | An admin with `settings` shall edit site announcements, contact information and shipping fees per governorate. | M | Done |
| FR-070 | An admin with `audit` shall view the activity log. Order status/price changes, listing status changes and other admin actions shall be recorded. | M | Done |
| FR-071 | The admin overview shall show key figures and charts (orders by status, sales by category). | S | Done |
| FR-072 | An admin shall be able to export orders as CSV. | S | Done |

### 4.8 Reporting and operations

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-080 | The system shall email a weekly summary (orders, value, status split, top governorates, pending work) to configured admin addresses, once per day at most. | S | Done (real delivery untested) |
| FR-081 | The weekly report shall be triggerable by an authenticated external cron call. | S | Done |
| FR-082 | The system shall expose a health endpoint for the hosting platform. | M | Done |

### 4.9 Internationalization

| ID | Requirement | Pri | Status |
|---|---|---|---|
| FR-090 | The UI shall be available in Arabic, English and French, with RTL for Arabic, and the choice shall persist and sync with the account. | M | Done |
| FR-091 | Privacy policy and terms shall be available in all UI languages. | C | Planned (Arabic only) |

## 5. Non-functional requirements

Numeric targets marked *(proposed)* are not yet measured in this project and should be validated before being treated as commitments.

### 5.1 Security

| ID | Requirement |
|---|---|
| NFR-S1 | All write operations shall verify authentication, ban status and permission on the server. UI hiding is not a control. |
| NFR-S2 | The API shall verify Supabase JWTs against the project JWKS, accepting asymmetric algorithms only and checking issuer, audience, role and subject. |
| NFR-S3 | The `service_role` key shall exist only in the API's environment and never in the repository or the browser. |
| NFR-S4 | Every database table shall have RLS enabled. API-only tables shall have no policies and no `anon`/`authenticated` grants. |
| NFR-S5 | API inputs shall be validated by strict schemas; unknown fields shall be rejected. |
| NFR-S6 | The site shall ship a strict Content Security Policy without inline scripts or styles, plus HSTS and frame blocking. |
| NFR-S7 | Rate limits shall apply: 300 requests / 15 min general and 60 / 15 min for writes per IP, 20 uploads / hour per user. |
| NFR-S8 | Uploaded files shall be type-checked by content (not only by declared MIME type), size-limited, and stored under a per-user folder. |
| NFR-S9 | User-supplied text shall be escaped in HTML emails; email headers shall reject CR/LF. |
| NFR-S10 | Existence of other users' resources shall not be revealed (respond `404`, not `403`). |
| NFR-S11 | Administrative changes to orders and listings shall be recorded in an audit log that survives deletion of the admin account. |

### 5.2 Privacy and data protection

| ID | Requirement |
|---|---|
| NFR-P1 | Seller and customer contact data shall be visible only to the owner and to admins with the relevant permission. |
| NFR-P2 | Deleting an account shall delete the user's personal content; orders and listings shall be retained for accounting with the user link cleared. A decision on full anonymization of those records is pending. |
| NFR-P3 | Emails shall be masked in logs. |

### 5.3 Performance and scalability

| ID | Requirement |
|---|---|
| NFR-F1 | List endpoints shall be paginated (default 20; max 100 for orders, 50 for listings and notifications). |
| NFR-F2 | Frequent queries shall be served by indexes (status, user, created date, book key). |
| NFR-F3 | Sending email shall never block an API response. |
| NFR-F4 | API p95 latency under normal load: below 500 ms for reads *(proposed)*. |
| NFR-F5 | The system shall run on a single API instance. Rate-limit counters, WebSocket rooms and the email queue are in memory; horizontal scaling requires a shared store (for example Redis) *(known constraint)*. |

### 5.4 Reliability and availability

| ID | Requirement |
|---|---|
| NFR-R1 | A health endpoint shall report liveness; the platform shall use it for restarts. |
| NFR-R2 | The API shall shut down cleanly on SIGTERM, closing WebSocket connections with code 1001 and finishing in-flight email for up to 5 seconds. |
| NFR-R3 | The WebSocket client shall reconnect automatically with exponential backoff and jitter, and re-sync unread items over REST after each connection. |
| NFR-R4 | Email sending shall retry up to 3 times with backoff and use idempotency keys to avoid duplicates. Emails still queued at process exit may be lost *(known constraint)*. |
| NFR-R5 | Multi-step API operations shall use conditional updates to prevent double-selling; they are not wrapped in a database transaction *(known constraint)*. |
| NFR-R6 | Availability target *(proposed)*: best-effort on free hosting tiers (the API may sleep after idle time). |

### 5.5 Usability, accessibility, internationalization

| ID | Requirement |
|---|---|
| NFR-U1 | The UI shall be responsive and usable on mobile screens, including the admin panel. |
| NFR-U2 | The UI shall support RTL and LTR layouts and three languages, with fallback to Arabic strings for missing keys. |
| NFR-U3 | The UI shall offer light/dark themes, adjustable reader font size and a reduced-motion option. |
| NFR-U4 | API errors shall be mapped to user-friendly localized messages. |

### 5.6 Maintainability and portability

| ID | Requirement |
|---|---|
| NFR-M1 | The frontend shall require no build step. |
| NFR-M2 | The database shall be managed by numbered, repeatable Supabase CLI migrations. |
| NFR-M3 | The API shall use ES modules, Node.js 20.6 or later, and keep all configuration in environment variables. |
| NFR-M4 | A single contract document (`CONTRACT.md`) shall be updated after each development phase. |
| NFR-M5 | Automated tests shall run on every push and pull request, using mocks for all external services. |
| NFR-M6 | The API shall be framework-agnostic so that another frontend can reuse it unchanged. |

### 5.7 Compatibility

| ID | Requirement |
|---|---|
| NFR-C1 | The site shall work in current evergreen browsers (Chromium-based, Firefox, Safari). Verified browser matrix: not yet recorded. |
| NFR-C2 | Demo mode shall let the site run without Supabase or API, using only local storage. |

## 6. External interfaces

| Interface | Direction | Notes |
|---|---|---|
| Supabase Auth | Frontend and API | Sign-in, JWT issuance, JWKS for verification. |
| Supabase Postgres (PostgREST, RPC) | Frontend (publishable key) and API (service role) | RLS protects direct access. |
| Kitabi REST API `/api/v1` | Frontend to API | See [`openapi.yaml`](openapi.yaml). |
| Kitabi WebSocket `/ws` | Frontend to API | Notification push. |
| Cloudinary | API | Signed uploads; browser loads images over HTTPS. |
| Resend | API | Transactional and weekly emails over HTTPS. |
| LLM provider | Cloudflare Function | Optional assistant proxy. |

## 7. Constraints and assumptions

- Hosting: Cloudflare Pages (frontend) and Render (API), with Supabase as the backend; free tiers are assumed.
- The sending domain must be verified in Resend for email to work.
- The Supabase project must use asymmetric JWT signing keys; otherwise the API rejects all tokens.
- Cloudinary on-the-fly transformations must be enabled for generated thumbnails (or the thumbnail transform left empty).
- The shipping table is the authoritative list of valid governorates.

## 8. Open items

- Run the migrations `0005` and `seed.sql` against a real Postgres (not yet done).
- Run the CI workflow on GitHub for the first time; run the 8 new filter tests.
- Decide on anonymization of retained order and listing records after account deletion.
- Add API endpoints for the parts that still use Supabase directly, if a single enforcement point is wanted.
- Provide a shared store for rate limits, WebSocket fan-out and the email queue before running more than one API instance.
- Translate the privacy policy and terms.

## 9. Traceability

| Area | Requirements | Main code | Main tests |
|---|---|---|---|
| Orders | FR-020 to FR-028, FR-061, FR-062 | `server/src/controllers/orders.js`, `schemas/orders.js` | `server/test/orders.test.js`, `admin-filters.test.js`, `vitest/api.spec.js` |
| Marketplace | FR-030 to FR-037, FR-063, FR-064 | `controllers/listings.js`, `controllers/uploads.js` | `listings.test.js`, `uploads.test.js`, `admin-filters.test.js` |
| Notifications | FR-050 to FR-052 | `controllers/notifications.js`, `ws/hub.js`, `realtime.js` | `notifications.test.js`, `ws.test.js`, `client.test.js` |
| Email and jobs | FR-027, FR-080, FR-081 | `services/mailer.js`, `emailJobs.js`, `scheduler.js` | `email.test.js` |
| Auth and security | NFR-S1 to NFR-S11 | `middleware/*`, `supabase/migrations/*` | `middleware.test.js`, `app.test.js`, `vitest/api.spec.js` |
| Frontend core | FR-090, NFR-U2 | `core.js`, `i18n.js`, `lang/*` | `tests/unit/*`, `tests/e2e/site.spec.js` |
