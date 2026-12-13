# 0004 — The code that creates a GPU resource disposes it

- **Status:** Accepted
- **Date:** 2026-12-13

## Context

Three.js does not free GPU memory when an object leaves the scene graph. A
geometry, material or texture stays in `renderer.info.memory` until someone
calls `dispose()`. Long sessions add and remove furniture, rebuild the egress
overlay and toggle overlays many times, so a missing dispose is a slow memory
leak that tests can measure.

The opposite mistake is also real: disposing a shared resource (a cached GLB
material, a PBR map, the shared overlay plane) breaks every other object that
uses it.

## Decision

The module that creates a resource owns it and disposes it.

- **Per-build scene content** disposes on rebuild or hide. The egress overlay
  (`hideEgressPaths` in `js/app.js`), the spatial overlay (`clear()` in
  `js/spatial-overlay.js`) and the measurement tool (`dispose()` in
  `js/measure.js`) remove their objects and dispose their geometries and
  materials.
- **Shared geometry** that a module reuses across rebuilds (for example the
  overlay plane and ring geometry) is kept and is not disposed on rebuild.
- **Cached assets** are shared and must not be disposed per instance.
  `js/glb.js` marks cached meshes with `userData.sharedGlb`, and
  `disposePlacedMesh` in `js/app.js` skips those nodes.
- **Loader singletons** (`initEnvironment`, `initPbrMaterials`, `initGlbModels`)
  expose `dispose()`. They clear their event listeners, release their textures
  and set their status to `disposed`. A late async callback must not overwrite
  that status.
- **Scene-level singletons** that `app.js` creates (selection marker, ghost
  item, egress group) are disposed by their own `dispose*` function.

## Consequences

- A new mesh builder must ship a matching dispose path in the same change.
- A new cache must mark its shared nodes so instance removal skips them.
- The browser test for the egress overlay asserts that the geometry count
  returns to the same value after toggling, so a regression fails the suite.
- Async loaders must check a `disposed` flag before they apply a result.
