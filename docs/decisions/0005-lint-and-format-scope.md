# 0005 — Add ESLint and Prettier checks with a limited format scope

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

The repository had no linter and no formatter. Syntax and types were checked,
but a typo in a global name, an unused import or a loose `==` could reach
`main`. Code style was consistent by habit only, not by a tool.

The application files are long and hand-laid-out, and several lines are written
to stay readable next to their data (tier tables, geometry builders, inline
event handlers). Running Prettier over all of `js/` would rewrite thousands of
lines in one change. That diff would hide real changes and make review harder.

## Decision

Add ESLint 9 (flat config) and Prettier 3 as dev dependencies.

- `npm run lint` runs ESLint over `js/`, `tests/`, `scripts/` and the config.
  The rule set is small: recommended rules plus `eqeqeq`, `no-empty` and
  `no-constant-condition`. `no-unused-vars` is a warning, so it reports without
  failing the build. Vendored code is ignored.
- `npm run format:check` runs Prettier over `package.json`, `scripts/`,
  `docs/decisions/` and `.github/workflows/`. `npm run format` writes the same
  files.
- `.prettierignore` keeps `js/`, `tests/`, `css/`, `*.html` and the long
  project documents out of the format check until they are formatted as their
  own focused change.
- CI runs `lint` and `format:check` after `npm ci` and before the tests.

The Prettier settings record the style the code already uses: single quotes,
semicolons, trailing commas, 120 column width.

## Consequences

- A real error (undefined name, empty block, loose equality) fails CI.
- Style drift in the checked folders fails CI, so those files stay consistent.
- Formatting `js/` stays a separate, reviewable task. When it happens, remove
  the ignore entry and add the reformat as one change with no logic edits.
- A new dependency in the toolchain means `npm ci` must stay reproducible;
  `package-lock.json` is committed.
