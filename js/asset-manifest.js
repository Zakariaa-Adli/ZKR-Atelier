// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code.
// Phase 1 Batch 4: lazy asset coordination layer. This module does NOT implement
// a second loader: existing HDRI/PBR/GLB modules remain the single owners of
// requests, caching, fallbacks and GPU resources. The manifest only records
// paths, deduplicates on-demand requests, reports status and invalidates
// callbacks after disposal.

export const ASSETS = Object.freeze({
  hdri: Object.freeze({
    type: 'hdri',
    paths: Object.freeze(['assets/hdri/studio_small_08_1k.hdr']),
  }),
  pbr: Object.freeze({
    type: 'textures',
    paths: Object.freeze([
      'assets/pbr/floor_tiles_02/floor_tiles_02_diff_1k.jpg',
      'assets/pbr/floor_tiles_02/floor_tiles_02_nor_gl_1k.jpg',
      'assets/pbr/floor_tiles_02/floor_tiles_02_rough_1k.jpg',
      'assets/pbr/floor_tiles_02/floor_tiles_02_ao_1k.jpg',
      'assets/pbr/oak_veneer_01/oak_veneer_01_diff_1k.jpg',
      'assets/pbr/oak_veneer_01/oak_veneer_01_nor_gl_1k.jpg',
      'assets/pbr/oak_veneer_01/oak_veneer_01_rough_1k.jpg',
      'assets/pbr/oak_veneer_01/oak_veneer_01_ao_1k.jpg',
    ]),
  }),
  glb_chair: Object.freeze({ type: 'glb', paths: Object.freeze(['assets/models/chair.glb']) }),
  glb_table: Object.freeze({ type: 'glb', paths: Object.freeze(['assets/models/table.glb']) }),
});

export function createAssetManifest() {
  const loaders = new Map();
  const inflight = new Map();
  const loaded = new Set();
  let generation = 0;
  let disposed = false;

  function register(id, loader) {
    if (disposed || !ASSETS[id] || !loader || typeof loader.load !== 'function' || typeof loader.status !== 'function') return false;
    loaders.set(id, loader);
    return true;
  }

  function load(id) {
    if (disposed || !loaders.has(id)) return Promise.resolve(null);
    if (loaded.has(id)) return Promise.resolve(id);
    if (inflight.has(id)) return inflight.get(id);

    const token = generation;
    const entry = loaders.get(id);
    const promise = Promise.resolve()
      .then(() => (disposed || token !== generation ? null : entry.load()))
      .then((result) => {
        if (disposed || token !== generation) return null;
        const current = entry.status();
        if (current !== 'fallback' && current !== 'disabled-low' && current !== 'loading' && current !== 'pending') {
          loaded.add(id);
        }
        return result ?? id;
      })
      .catch(() => (disposed || token !== generation ? null : null))
      .finally(() => { if (token === generation) inflight.delete(id); });
    inflight.set(id, promise);
    return promise;
  }

  function status(id) {
    const entry = loaders.get(id);
    if (!entry) return 'unregistered';
    return entry.status();
  }

  function state(id) {
    return {
      status: status(id),
      loaded: loaded.has(id),
      pending: inflight.has(id),
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    generation += 1;
    inflight.clear();
    loaded.clear();
    loaders.clear();
  }

  return {
    assets: ASSETS,
    register,
    load,
    status,
    state,
    dispose,
    get disposed() { return disposed; },
  };
}
