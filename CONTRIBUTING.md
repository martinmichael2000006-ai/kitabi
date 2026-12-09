# Contributing to Kitabi

How the team works on this repository. Setup, architecture and deployment are in [`README.md`](README.md); this file covers branches, commits, pull requests and the checks to run before asking for a review.

## 1. Before you start

- The site that is published is the Vanilla JavaScript one at the repository root (`index.html`, `*.js`, `*.css`). `server/` is the API, `supabase/` the database, `tests/` the frontend tests and `docs/` the documentation. `frontend/` is the Vue foundation and is not deployed; leave it alone unless your task is about it.
- Take one task at a time and keep it small. If two tasks touch the same file, agree on the order with the other member first.
- Do not edit a file that belongs to someone else's task without telling them.

## 2. Branches

| Branch | Purpose |
|---|---|
| `main` | Production. Deployed to Cloudflare Pages. |
| `develop` | Integration and preview. Deployed as the preview site. |
| `feature/*` | One branch per task, created from the latest `develop`. |

Name feature branches `feature/<area>-<short-description>`: lowercase, words separated by hyphens, no spaces.

| Area | Use for | Example |
|---|---|---|
| `ui` | Root HTML, JS and CSS | `feature/ui-cart-validation` |
| `server` | `server/` API | `feature/server-order-filters` |
| `db` | `supabase/` migrations and seed | `feature/db-order-index` |
| `tests` | `tests/` and test helpers | `feature/tests-login-e2e` |
| `docs` | `docs/`, README, this file | `feature/docs-wireframes` |
| `ci` | `.github/` and deployment config | `feature/ci-postgres-job` |

Fixes and documentation use `feature/*` too. Do not push directly to `main` or `develop`. Delete your branch after it is merged. Turn on branch protection in the GitHub repository settings (require a pull request, one approval and passing CI for `main` and `develop`); the README lists the missing protection as a known gap.

## 3. Commits

Format:

```text
<type>(<scope>): <summary>

<optional body: what changed and why, wrapped at about 72 characters>

Refs: <task or issue, if any>
```

- **type**: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`, or `style` (formatting only).
- **scope**: the area from the table above (`ui`, `server`, `db`, `tests`, `docs`, `ci`) or a more specific part such as `orders`.
- **summary**: imperative mood, at most 72 characters, no trailing period.

Examples:

```text
feat(server): add date filter to GET /orders
fix(ui): keep cart badge in sync after removing an item
docs(docs): add login and cart wireframes
```

To get the template in your editor, save the block above as `.gitmessage` outside the repository (or inside, if the team agrees) and run `git config commit.template <path>`.

Keep commits small and focused. Put formatting-only changes in their own commit, and do not run a repository-wide `npm run format` inside a feature branch, because it rewrites many files and hides the real change.

Never commit secrets: `.env` files, the Supabase `service_role` key, API keys, or real passwords. Only the `.env.example` files belong in Git.

## 4. Pull requests

- **One pull request per member per task.** Each member opens their own PR from their own `feature/*` branch. Do not share a branch between members and do not bundle several members' work into one PR.
- Open it against `develop`. A release is a separate PR from `develop` to `main`.
- The title follows the commit format (`type(scope): summary`).
- Fill in the template in `.github/pull_request_template.md`. Write the real results of the checks you ran, and say plainly what you did not run.
- Show screenshots for any visible change. Do not change the look, colors, layout or visible text of the site unless the task asks for it.
- Someone other than the author reviews it. CI must pass (it runs on every pull request), and review comments must be resolved before merging.
- Prefer **squash and merge**, so each pull request becomes one commit on `develop`.

## 5. Checks before you open a PR

Run the ones for the folders you changed.

| You changed | Run |
|---|---|
| `server/` | `cd server && npm ci && npm run lint && npm test && npm run test:vitest` |
| Root HTML, JS, CSS, `lang/` | `cd tests && npm ci && npm test`, then `npm run test:e2e` (first run: `npx playwright install chromium`) |
| `supabase/` | `DATABASE_URL=postgres://user:pass@localhost:5432/kitabi_test supabase/test/run.sh` against an **empty** test database |
| `frontend/` | `cd frontend && npm install && npm run lint && npm test && npm run build` |
| `docs/` or Markdown | Open the file and click every link and image |

## 6. Project rules

- **Text and languages.** Every visible string lives in `lang/ar.js`, `lang/en.js` and `lang/fr.js` with the same keys. The unit tests check that `en` and `fr` match `ar`. The UI and `CONTRACT.md` are in Arabic; the other engineering documents are in English.
- **No inline scripts or styles.** The Content Security Policy forbids them. If you change an allowed origin (for example the API in `connect-src`), update both `_headers` and the `<meta http-equiv="Content-Security-Policy">` tag in `index.html`.
- **Database changes are new migrations.** Add the next free numbered file in `supabase/migrations/` (the current ones run up to `0005`). Do not edit a migration that has already been applied. Keep migrations safe to run twice, and try them on a throwaway database.
- **Seed data is for local development only.** If you change `supabase/seed.sql`, keep the counts in its header correct and keep the demo accounts consistent with the `kitabi_admins` table.
- **Trust the server, not the browser.** Prices, shipping fees and permissions are checked on the server and in SQL. Do not rely on hiding something in the UI.
- **Keep the documents in step.** If your change alters an API route, the schema or a permission, update `docs/openapi.yaml`, `docs/ERD.md` or `CONTRACT.md` in the same pull request.

## 7. Reviewing

When you review a pull request, check that:

1. The change matches the task and nothing unrelated is included.
2. The checks listed in the PR were actually run, and CI is green.
3. No secrets, debug output or commented-out code were added.
4. New visible text exists in all three language files.
5. Documentation was updated where behavior changed.
