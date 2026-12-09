<!--
One pull request per team member per task. Title format: type(scope): summary
Example: feat(server): add date filter to GET /orders
Target branch: develop (releases go from develop to main).
-->

## Team member

<!-- Your name, and the branch you opened this from (feature/<area>-<short-description>). -->

## Summary

<!-- What does this change do, and why? A few sentences. -->

## Type of change

- [ ] feat: new behavior
- [ ] fix: bug fix
- [ ] docs: documentation only
- [ ] test: tests only
- [ ] refactor / chore / ci / style

## Changes

<!-- Files or areas touched, one bullet each. -->

-

## How it was tested

<!--
Paste the commands you ran and the real results (for example "107 passed, 0 failed").
Say plainly what you did NOT run or could not run. Do not write "works" for something you did not try.
-->

| Check | Command | Result |
|---|---|---|
| | | |

## Screenshots

<!-- Required for any visible change: before and after, phone (375 px) and desktop (1440 px). Write "n/a" if nothing visible changed. -->

## Checklist

- [ ] Branch is `feature/*` and was created from the latest `develop`
- [ ] The title follows `type(scope): summary`
- [ ] I ran the checks for the folders I changed (see `CONTRIBUTING.md`, section 5)
- [ ] No secrets, `.env` files, real passwords or `node_modules` in the diff
- [ ] No unrelated changes or repository-wide reformatting
- [ ] Visible text added or changed exists in `lang/ar.js`, `lang/en.js` and `lang/fr.js`
- [ ] If an API route, the schema or a permission changed: `docs/openapi.yaml`, `docs/ERD.md` or `CONTRACT.md` is updated
- [ ] If the database changed: a new numbered migration was added (no existing one edited) and tried on an empty database
- [ ] If an allowed origin changed: `_headers` and the CSP `<meta>` tag in `index.html` were both updated
- [ ] I did not change the look, colors, layout or visible text of the site, unless this task asks for it

## Notes for the reviewer

<!-- Anything that needs attention: risks, follow-ups, things you want a second opinion on. -->
