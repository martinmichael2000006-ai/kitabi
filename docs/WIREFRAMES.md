# Kitabi wireframes

Low-fidelity wireframes of the **published Vanilla JS site** (the files at the repository root, not `frontend/`), for six screens at two viewport widths: **375 px** (phone) and **1440 px** (desktop).

| Screen | 375 px | 1440 px |
|---|---|---|
| Login | [`login-375.svg`](wireframes/login-375.svg) | [`login-1440.svg`](wireframes/login-1440.svg) |
| Library (free books) | [`library-375.svg`](wireframes/library-375.svg) | [`library-1440.svg`](wireframes/library-1440.svg) |
| Store | [`store-375.svg`](wireframes/store-375.svg) | [`store-1440.svg`](wireframes/store-1440.svg) |
| Cart | [`cart-375.svg`](wireframes/cart-375.svg) | [`cart-1440.svg`](wireframes/cart-1440.svg) |
| Orders | [`orders-375.svg`](wireframes/orders-375.svg) | [`orders-1440.svg`](wireframes/orders-1440.svg) |
| Admin panel (Overview) | [`admin-375.svg`](wireframes/admin-375.svg) | [`admin-1440.svg`](wireframes/admin-1440.svg) |

## How to read them

- **Right-to-left.** The site is RTL-first, so every layout is mirrored: the logo and the first navigation link sit on the right, and the cart button and account button on the left. In a two-column grid the first column is the right one.
- **English labels.** Text comes from `lang/en.js` so the files are readable for the whole team. The real UI defaults to Arabic (`lang/ar.js`); `en` and `fr` have the same keys. Labels such as `Book title`, `Author`, `000 EGP` and `Governorate · Full address` are placeholders, not real data.
- **Grey boxes with a cross** are images (book covers, thumbnails). **Dashed outlines** are elements that only appear in some states. **`LOGO`** stands for the brand mark and text.
- Colours, fonts and exact spacing are intentionally not reproduced. These files show structure, order and breakpoints only.

## Where each wireframe comes from

| Screen | Markup | Layout CSS | Notes drawn from the code |
|---|---|---|---|
| Login | `index.html` (`#login-view`) · `app.js` | `app.css` (`.shell`, `.side`, `.auth`) | Two columns from 800 px (brand panel + form); below that only the form. **Back to browsing** appears only when the login screen is opened as an overlay (`login-close` is hidden otherwise). The **Name** field appears only on the sign-up tab, and **Forgot your password?** is hidden there. The brand panel has seven decorative book spines (`login-mini`). |
| Library | `app.js` (`pageLibrary`, `freeCard`) | `app.css` (`.grid`, `.chips`, `.card`) | Search, category chips (`All` plus eight categories), then every matching book. There is no pager. Grid: 5 columns at 1440 px, 2 columns at 375 px. |
| Store | `shop.js` (`pageStore`, `scard`) | `app.css`, `shop.css` | Search and sort, chips, then catalog cards. Three card variants are drawn: priced, **Price confirmed on order** (no price set yet), and **Out of stock** (badge and **Details** instead of **Order**). **Show more** appears only above 24 matches. |
| Cart | `shop.js` (`pageCart`, `deliveryFields`) | `shop.css` (`.cartgrid`) | Two columns from 900 px (books and summary on the right, delivery form on the left); one column below that. Shipping shows **Choose governorate** until a governorate is picked. The Readers market link is the active one in the header, as in `app.js` (`HOME_NAV`). |
| Orders | `shop.js` (`pageOrders`, `track`) | `shop.css` (`.track`) | One card per order with a four-step tracker (Sent, Confirmed, Out for delivery, Delivered). Two order kinds are drawn: a priced **Market** order and a **Store** request whose price is not confirmed yet. Cancelled, empty and signed-out states are described in a dashed note on the wireframe. |
| Admin panel | `admin.js` (`page`, `R.overview`) | `ui.css` (`.adm`, `.admnav`, `.kpis`) | Drawn as the **Owner** sees it (all ten sections). Other roles see only the sections their permissions allow; Overview is always shown. At 900 px and below the side navigation becomes a horizontally scrolling strip whose first cell is the name and role. |

## Breakpoints used

| Width | What changes |
|---|---|
| ≤ 940 px | Header navigation collapses behind the menu button. |
| ≥ 800 px | Login shows the brand panel next to the form. |
| ≥ 900 px | Cart switches to two columns. |
| ≤ 900 px | Admin side navigation becomes a top strip. |
| ≥ 760 px | Admin chart and list panels sit two per row. |
| ≤ 700 px | Footer columns stack. |
| ≤ 480 px | Card grid is fixed at two columns. |

## What is not covered

- Home page, book detail pages, the PDF reader, the community feed, profile, sell-a-book form, and the other admin sections (orders list, sell requests, store prices, team, settings, activity log).
- Dialogs (settings, confirmations), toasts, the chat assistant, and the optional demo-mode banner that appears when Supabase is not configured.
- Dark theme and the `en` / `fr` layouts. Only the structure at the two widths above is shown.

## Accuracy and limits

- These were drawn by reading `index.html`, the page scripts and the CSS, **not** by measuring the running site. Column counts and widths are computed from the CSS rules above (for example 5 cards per row at 1440 px comes from `minmax(190px, 1fr)` inside an 1180 px wrapper). Compare against a screenshot of the live site before using them as a design reference.
- Each SVG was checked as valid XML and rendered in headless Chromium to look for overlapping or clipped elements. They have not been opened in Figma, Safari or Firefox.
- The SVGs were produced by a one-off generator script that is not part of the repository, so edit the SVG files directly if the layout changes.
