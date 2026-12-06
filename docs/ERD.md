# Kitabi database ERD

Entity-relationship diagram of the Supabase Postgres schema (migrations `0001` to `0005`). Derived from `CONTRACT.md` §4 and checked against the `create table` statements in `supabase/migrations/`.

Conventions used below:

- `auth_users` is Supabase's `auth.users` table (shown only with its key; it is not owned by this project).
- All app tables are prefixed `kitabi_` and have Row Level Security enabled.
- `PK` primary key, `FK` foreign key, `UK` unique. Composite primary keys mark each column as `PK`.
- Relationship lines are real foreign keys unless labeled "no FK". The cascade behavior is listed in the table after the diagram.

## Diagram

```mermaid
erDiagram
    auth_users["auth.users"] {
        uuid id PK
    }

    %% ---------- Access control ----------
    kitabi_admins {
        uuid user_id PK, FK
        text role "default owner"
        text[] perms
        timestamptz created_at
    }
    kitabi_bans {
        uuid user_id PK, FK
        text reason
        timestamptz until
        timestamptz created_at
        uuid by_admin FK
    }
    kitabi_audit {
        bigint id PK
        timestamptz at
        uuid actor FK
        text actor_email
        text action
        text target
        jsonb meta
    }

    %% ---------- Commerce ----------
    kitabi_shipping {
        text gov PK
        int fee "gte 0"
    }
    kitabi_orders {
        bigint id PK
        timestamptz created_at
        timestamptz updated_at
        text status "new|confirmed|shipped|delivered|cancelled"
        text kind "market|request"
        text name
        text phone
        text whatsapp
        text gov "must exist in kitabi_shipping (no FK)"
        text address
        text notes
        int subtotal
        int ship_fee
        int total
        jsonb items "snapshot for emails and history"
        text admin_note
        uuid user_id FK
    }
    kitabi_listings {
        bigint id PK
        timestamptz created_at
        text status "pending|approved|reserved|sold|rejected"
        text title
        text author
        text category "nov|self|sci|study|kids|hist|faith|other"
        text cond "new|used"
        int price "1..100000"
        text descr
        text thumb "legacy base64"
        text photo "legacy base64"
        text photo2 "legacy base64"
        text thumb_url "Cloudinary"
        text photo_url "Cloudinary"
        text photo2_url "Cloudinary"
        text seller_name
        text seller_phone
        text seller_gov
        text seller_address
        text seller_whatsapp
        boolean picked_up
        uuid seller_uid FK
        bigint order_id FK "current order only"
    }
    kitabi_order_items {
        bigint order_id PK, FK
        bigint listing_id PK, FK
        int price "price at order time"
        timestamptz created_at
    }
    kitabi_store {
        bigint id PK
        text ref UK "catalog book ref (no FK)"
        boolean custom
        text title
        text author
        text category
        int price "nullable, 0..100000"
        boolean in_stock
        boolean hidden
        text thumb
        timestamptz updated_at
    }

    %% ---------- Reader profile ----------
    kitabi_profiles {
        uuid user_id PK, FK
        text display_name
        text bio
        text city
        text quote
        text avatar
        int goal "0..1000"
        boolean is_public
        timestamptz created_at
        timestamptz updated_at
    }
    kitabi_shelf {
        uuid user_id PK, FK
        text book_key PK "catalog key (no FK)"
        text shelf PK "fav|read|want|reading"
        timestamptz added_at
    }
    kitabi_userdata {
        uuid user_id PK, FK
        text k PK
        jsonb v "under 300KB"
        timestamptz updated_at
    }
    kitabi_reviews {
        bigint id PK
        timestamptz created_at
        text book_key "catalog key (no FK)"
        uuid user_id FK
        text user_name
        int rating "1..5"
        text body
    }

    %% ---------- Community ----------
    kitabi_posts {
        bigint id PK
        timestamptz created_at
        timestamptz edited_at
        uuid user_id FK
        text user_name
        text book_key "nullable, no FK"
        text book_title
        int rating "1..5"
        text body "10..2000"
        text status "ok|hidden"
    }
    kitabi_comments {
        bigint id PK
        bigint post_id FK
        timestamptz created_at
        uuid user_id FK
        text user_name
        text body "1..500"
        text status "ok|hidden"
    }
    kitabi_likes {
        bigint post_id PK, FK
        uuid user_id PK, FK
        timestamptz created_at
    }
    kitabi_reports {
        bigint id PK
        timestamptz created_at
        uuid reporter FK
        text kind "post|comment|review"
        bigint target_id "polymorphic (no FK)"
        text reason
        text status "open|done"
    }

    %% ---------- Platform ----------
    kitabi_settings {
        text k PK
        jsonb v
        timestamptz updated_at
    }
    kitabi_notifications {
        bigint id PK
        uuid user_id FK
        text kind "order_status"
        text title
        text body
        jsonb data
        timestamptz read_at "NULL = unread"
        timestamptz created_at
    }

    %% ---------- Relationships: auth.users ----------
    auth_users ||--o| kitabi_admins : "is admin (CASCADE)"
    auth_users ||--o| kitabi_bans : "is banned (CASCADE)"
    auth_users |o--o{ kitabi_bans : "banned by (SET NULL)"
    auth_users |o--o{ kitabi_audit : "actor (SET NULL)"
    auth_users ||--o| kitabi_profiles : "has (CASCADE)"
    auth_users ||--o{ kitabi_shelf : "shelves (CASCADE)"
    auth_users ||--o{ kitabi_userdata : "settings (CASCADE)"
    auth_users ||--o{ kitabi_reviews : "writes (CASCADE)"
    auth_users ||--o{ kitabi_posts : "writes (CASCADE)"
    auth_users ||--o{ kitabi_comments : "writes (CASCADE)"
    auth_users ||--o{ kitabi_likes : "gives (CASCADE)"
    auth_users ||--o{ kitabi_reports : "files (CASCADE)"
    auth_users ||--o{ kitabi_notifications : "receives (CASCADE)"
    auth_users |o--o{ kitabi_orders : "places (SET NULL)"
    auth_users |o--o{ kitabi_listings : "sells (SET NULL)"

    %% ---------- Relationships: commerce ----------
    kitabi_orders |o--o{ kitabi_listings : "current order (SET NULL)"
    kitabi_orders ||--o{ kitabi_order_items : "contains (CASCADE)"
    kitabi_listings ||--o{ kitabi_order_items : "ordered in (RESTRICT)"
    kitabi_shipping ||..o{ kitabi_orders : "gov validated, no FK"

    %% ---------- Relationships: community ----------
    kitabi_posts ||--o{ kitabi_comments : "has (CASCADE)"
    kitabi_posts ||--o{ kitabi_likes : "has (CASCADE)"
    kitabi_posts ||..o{ kitabi_reports : "target when kind=post, no FK"
    kitabi_comments ||..o{ kitabi_reports : "target when kind=comment, no FK"
    kitabi_reviews ||..o{ kitabi_reports : "target when kind=review, no FK"
```

> If your Markdown viewer does not render the `auth_users["auth.users"]` alias, change that entity to plain `auth_users`. The diagram is syntactically valid Mermaid, but it has not been rendered in this environment, so open it once in GitHub or the [Mermaid Live Editor](https://mermaid.live) to confirm.

## Foreign keys and deletion behavior

| Column | References | ON DELETE | Why |
|---|---|---|---|
| `kitabi_admins.user_id`, `kitabi_bans.user_id` | `auth.users(id)` | CASCADE | Permission/ban rows are meaningless without the account |
| `kitabi_profiles.user_id`, `kitabi_shelf.user_id`, `kitabi_userdata.user_id` | `auth.users(id)` | CASCADE | Personal data |
| `kitabi_reviews.user_id`, `kitabi_posts.user_id`, `kitabi_comments.user_id`, `kitabi_likes.user_id` | `auth.users(id)` | CASCADE | User-generated content |
| `kitabi_reports.reporter`, `kitabi_notifications.user_id` | `auth.users(id)` | CASCADE | |
| `kitabi_orders.user_id` | `auth.users(id)` | **SET NULL** | The order is a financial and delivery record and must outlive the account |
| `kitabi_listings.seller_uid` | `auth.users(id)` | **SET NULL** | A listing may be part of an order |
| `kitabi_audit.actor`, `kitabi_bans.by_admin` | `auth.users(id)` | SET NULL | Audit trail stays (`actor_email` is stored separately) |
| `kitabi_comments.post_id`, `kitabi_likes.post_id` | `kitabi_posts(id)` | CASCADE | Deleting a post removes its comments and likes |
| `kitabi_listings.order_id` | `kitabi_orders(id)` | SET NULL | |
| `kitabi_order_items.order_id` | `kitabi_orders(id)` | CASCADE | |
| `kitabi_order_items.listing_id` | `kitabi_listings(id)` | **RESTRICT** | A listing that has orders cannot be deleted |

## Design notes

- **Orders and listings are many-to-many over time.** One order can contain many listings, and a listing can appear in several orders (an order is cancelled, the listing returns to `approved`, and someone else orders it). `kitabi_order_items` is the junction table and stores the listing price at order time. `kitabi_listings.order_id` is only the *current* order. `kitabi_orders.items` (jsonb) remains a snapshot used by emails and history.
- **The junction table is filled by a trigger.** `kitabi_listings_order_items_t` fires after `order_id` is set to a non-null, changed value and calls `kitabi_sync_order_items()`. No application code writes to it. Nothing in the API or UI reads from it yet.
- **Requests have no listings.** Orders with `kind = 'request'` (book requests from the catalog) have no rows in `kitabi_order_items`.
- **Relationships intentionally left without a foreign key:**
  - `kitabi_reports.target_id` is polymorphic: it points to a post, comment or review depending on `kind`.
  - `book_key` (shelves, posts, reviews) and `kitabi_store.ref` refer to a static catalog in `data.js`/`catalog.js`, not to a table. `book_key` matches `^[fkl][0-9]{1,6}$` (`f` free, `k` store, `l` market).
  - `kitabi_orders.gov` and `kitabi_listings.seller_gov` are validated against `kitabi_shipping` by the RPC functions and API, not by a constraint.
- **Standalone tables:** `kitabi_settings` (key/value site settings, publicly readable) and `kitabi_shipping` (fee per governorate, publicly readable).
- **API-only tables:** `kitabi_notifications` and `kitabi_order_items` have RLS enabled with no policies and revoked `anon`/`authenticated` privileges, so only the service role (the API, or `SECURITY DEFINER` functions) can access them.
- **Legacy image columns:** `thumb`, `photo`, `photo2` hold base64 images from the old flow (up to 120 KB / 400 KB). New listings created through the API use the `*_url` columns (Cloudinary) and leave the base64 columns `NULL`. A check constraint, `kitabi_listings_has_photo_chk` (`NOT VALID`, applies to new rows only), requires either `photo` or `photo_url`.
- **Indexes** (beyond primary and unique keys): listings `(status, id desc)`, `(seller_uid, id desc)` partial, `(order_id)` partial; orders `(user_id, id desc)`, `(status, id desc)`, `(created_at desc)`; reviews `(book_key, id desc)`, `(user_id, created_at desc)`; shelf `(user_id, added_at desc)`; posts `(status, id desc)`, `(user_id, id desc)`, `(book_key, id desc)` partial on `status = 'ok'`; comments `(post_id, id)`, `(user_id, created_at desc)`; likes `(user_id, created_at desc)`; reports open partial and `(kind, target_id)`; audit `(id desc)` plus partial actor index; bans partial `by_admin` index; notifications `(user_id, id desc)` and unread partial; order items `(listing_id)`.
- **Verification status:** migrations `0001`-`0004` were exercised earlier on a local Postgres 16 with stubs; `0005` (foreign keys, junction table, indexes) and `seed.sql` have been reviewed but not run against a real Postgres. The first `supabase db reset` is the real test.
