# 0002 — Vendor Three.js r160 locally and load it with an import map

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

The application imports `three` and `three/addons/...` as bare module names.
A browser cannot resolve a bare name without help. The two usual ways are a
bundler, which this project does not use (see ADR 0001), or an import map.

The scene is sensitive to renderer behaviour: tone mapping, colour space,
postprocessing pass order and vendor shader files all depend on the Three.js
version. A floating CDN version can change the image or break a pass without a
code change in this repository.

## Decision

Vendor Three.js r160 under `js/vendor/three/` and declare it in `app.html`:

```html
<script type="importmap">
  {
    "imports": {
      "three": "./js/vendor/three/three.module.min.js",
      "three/addons/": "./js/vendor/three/jsm/"
    }
  }
</script>
```

Application code imports only `three` and `three/addons/`. It never imports a
CDN URL and never imports a relative path into `js/vendor/`.

## Consequences

- The renderer version is pinned by the files in the repository. A version
  change is a visible, reviewable diff.
- The app works offline and from `file://`-style static hosting with no CDN
  dependency for the 3D layer.
- The import map is the single place that maps module names. A new addon path
  must exist under `js/vendor/three/jsm/`.
- Upgrading Three.js means replacing the vendored build and the addons
  together, then re-running the browser suite. The upgrade is not a
  `package.json` bump.
- `tsconfig.json` needs no `paths` entry because type checking only covers
  `js/`, and the vendored files are excluded.
