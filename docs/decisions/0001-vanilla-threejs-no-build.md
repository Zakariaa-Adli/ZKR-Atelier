# 0001 — Keep vanilla JavaScript and Three.js, with no build step

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

ZKR Atelier is a browser workspace for interior and egress planning. It runs as
static files. The first version had no framework and no bundler, and it still
works that way. The repository has no `src/` tree with a compiler step. The
browser loads `app.html`, which loads `js/app.js` as an ES module.

A framework or a bundler would add a toolchain: a build command, a dev server,
a lockstep upgrade path for dependencies, and a second way for the same file to
be read (source and bundle). The project is a single large scene with one
render loop. Most of its complexity is geometry and state, not component
plumbing.

## Decision

Keep plain ES modules and Three.js. Do not add a framework, a bundler or a
compile step for application code. A tool may read the code — TypeScript with
`checkJs`, ESLint, Prettier, Node's test runner — but it must not produce the
code that ships.

## Consequences

- Deployment is a static file copy. A CDN or `vercel.json` can serve it as is.
- A change is visible after a browser reload. There is no build cache to clear.
- Every module must be valid browser JavaScript. New syntax needs a browser
  baseline check, not a transpiler.
- Tooling must stay read-only over `js/`. `npm run check:types` uses
  `tsc --noEmit` and JSDoc types for this reason.
- There is no tree shaking or minification for our own files. The cost is
  accepted because the payload is small compared with the vendored Three.js
  build and the assets.
