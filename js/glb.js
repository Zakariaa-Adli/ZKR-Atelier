// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party models retain their own licenses; see assets/models/README.md.
// GLB furniture pilot. Visual meshes can be swapped in without changing the
// catalog IDs, collision footprints or editing behavior.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { bus } from './bus.js';

const MODEL_URLS = {
  chair: new URL('../assets/models/chair.glb', import.meta.url).href,
  rect_table: new URL('../assets/models/table.glb', import.meta.url).href,
};

// Fixed footprints match the existing procedural furniture exactly. Collision,
// analysis and undo/redo read these values, never the GLB visual geometry.
const TARGET_DIMS = {
  chair: { w: 0.424, d: 0.424, h: 0.935, cx: 0, cz: 0 },
  rect_table: { w: 1.616, d: 0.866, h: 0.774, cx: 0, cz: 0 },
};

let instance = null;
const cache = new Map();
const pending = new Map();
const liveInstances = new Set();

function normalizeModel(THREE, source, type) {
  const model = source.clone(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const target = TARGET_DIMS[type];
  // Fit every axis to the fixed catalog dimensions so the visual mesh matches
  // what collision and clearance analysis already use. The kit uses per-model
  // scales, so this fit is deliberately non-uniform; proportions are close to
  // but not identical to the source asset.
  const sx = target.w / Math.max(size.x, 0.001);
  const sy = target.h / Math.max(size.y, 0.001);
  const sz = target.d / Math.max(size.z, 0.001);
  model.scale.set(sx, sy, sz);
  model.position.set(-center.x * sx, -box.min.y * sy, -center.z * sz);
  model.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;
    child.userData.sharedGlb = true;
    if (child.material) {
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        if (material && 'envMapIntensity' in material) material.userData.pbrKind = 'wood';
      });
    }
  });
  return model;
}

// Procedural fallback furniture is built once by the group factory and is
// exclusively owned by the group it was created for. GLB clones carry
// sharedGlb on their meshes because their geometry/materials belong to the
// cached template, so they must never be disposed here.
//
// A quality change swaps the fallback meshes for the GLB model and back. The
// fallback children are detached, never disposed, so the swap reuses the same
// geometry objects both ways. Building a fresh fallback on every downgrade
// would allocate and upload new geometry each time, which made the renderer's
// geometry table depend on when an automatic downgrade happened to run.
function adoptFallback(group) {
  if (group.userData.glbFallbackChildren) return group.userData.glbFallbackChildren;
  const children = group.children.slice();
  children.forEach(child => group.remove(child));
  group.userData.glbFallbackChildren = children;
  return children;
}

function showChildren(group, children) {
  group.children.slice().forEach(child => group.remove(child));
  children.forEach(child => group.add(child));
}

function disposeNodes(nodes) {
  const geometries = new Set();
  const materials = new Set();
  nodes.forEach(node => node.traverse((child) => {
    if (child.userData?.sharedGlb) return;
    if (child.geometry) geometries.add(child.geometry);
    const list = Array.isArray(child.material) ? child.material : child.material ? [child.material] : [];
    list.forEach(material => materials.add(material));
  }));
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
}

export function initGlbModels({ THREE, getQuality = () => 'high', onStatus = () => {} }) {
  if (instance) return instance;

  let disposed = false;
  let status = 'pending';
  let quality = getQuality();
  // One outcome per model. The public status is derived from these outcomes,
  // so a successful model can never overwrite a failed one, regardless of the
  // order in which asynchronous loads complete.
  const outcomes = new Map();

  function publishStatus(next) {
    if (status === next) return;
    status = next;
    onStatus(next);
  }

  function deriveStatus() {
    if (disposed) return 'disposed';
    if (quality === 'low') return 'disabled-low';
    const values = Object.keys(MODEL_URLS).map(type => outcomes.get(type));
    if (values.length === 0 || values.every(value => value === undefined)) return 'pending';
    if (values.some(value => value === 'fallback')) return 'fallback';
    if (values.every(value => value === 'ready')) return 'ready';
    return 'loading';
  }

  function refreshStatus() {
    publishStatus(deriveStatus());
  }

  function applyAll() {
    if (disposed || quality === 'low') return;
    for (const group of liveInstances) {
      const template = cache.get(group.userData.glbType);
      if (!template) continue;
      adoptFallback(group);
      showChildren(group, [template.clone(true)]);
    }
    bus.emit('layout', { source: 'glb' });
  }

  function revertAll() {
    liveInstances.forEach(group => showChildren(group, adoptFallback(group)));
    bus.emit('layout', { source: 'glb' });
  }

  function loadModel(type) {
    if (disposed || quality === 'low') return Promise.resolve(null);
    if (cache.has(type)) {
      outcomes.set(type, 'ready');
      refreshStatus();
      return Promise.resolve(cache.get(type));
    }
    if (pending.has(type)) return pending.get(type);
    // A model that already failed keeps its procedural fallback; restoring
    // quality must not re-request it.
    if (outcomes.get(type) === 'fallback') {
      refreshStatus();
      return Promise.resolve(null);
    }
    outcomes.set(type, 'loading');
    refreshStatus();
    const promise = new Promise((resolve) => {
      const loader = new GLTFLoader();
      loader.load(MODEL_URLS[type], (gltf) => {
        if (disposed) { resolve(null); return; }
        try {
          const template = normalizeModel(THREE, gltf.scene, type);
          cache.set(type, template);
          pending.delete(type);
          outcomes.set(type, 'ready');
          applyAll();
          refreshStatus();
          resolve(template);
        } catch (error) {
          console.warn(`ZKR Atelier: ${type} GLB normalization failed; keeping procedural furniture`, error);
          pending.delete(type);
          outcomes.set(type, 'fallback');
          refreshStatus();
          resolve(null);
        }
      }, undefined, (error) => {
        console.warn(`ZKR Atelier: ${type} GLB could not be loaded; keeping procedural furniture`, error);
        pending.delete(type);
        outcomes.set(type, 'fallback');
        refreshStatus();
        resolve(null);
      });
    });
    pending.set(type, promise);
    return promise;
  }

  const api = {
    get status() { return status; },
    register(group, type, fallbackFactory) {
      if (!group || !MODEL_URLS[type]) return;
      group.userData.glbType = type;
      group.userData.glbFallbackFactory = fallbackFactory;
      liveInstances.add(group);
      if (cache.has(type) && quality !== 'low') {
        adoptFallback(group);
        showChildren(group, [cache.get(type).clone(true)]);
      }
    },
    // Geometry is uploaded only when a mesh is drawn. The prime render in
    // app.js uses this to show every detached fallback for one throwaway draw,
    // so both the fallback and the GLB model are uploaded before the user or a
    // test can read the renderer's geometry table. The returned function puts
    // the visible children back.
    revealFallbacks() {
      const restored = [];
      for (const group of liveInstances) {
        const fallback = group.userData.glbFallbackChildren;
        if (!fallback || fallback.every(node => group.children.includes(node))) continue;
        const shown = group.children.slice();
        shown.forEach(child => group.remove(child));
        fallback.forEach(node => group.add(node));
        restored.push({ group, shown });
      }
      return () => {
        for (const { group, shown } of restored) {
          group.children.slice().forEach(child => group.remove(child));
          shown.forEach(child => group.add(child));
        }
      };
    },
    unregister(group) {
      liveInstances.delete(group);
      // The detached fallback is not reachable from the scene, so the caller's
      // disposal pass cannot see it. Dispose it here when the item goes away;
      // children still attached to the group are disposed by the caller.
      const fallback = group.userData.glbFallbackChildren;
      if (fallback) {
        group.userData.glbFallbackChildren = null;
        disposeNodes(fallback.filter(node => !group.children.includes(node)));
      }
    },
    setQuality(tier) {
      if (disposed) return;
      quality = tier;
      if (tier === 'low') { revertAll(); refreshStatus(); return; }
      if (cache.size) applyAll();
      Object.keys(MODEL_URLS).forEach(loadModel);
      // Cached models return from loadModel without a load callback, so the
      // aggregate status must be recomputed here as well.
      refreshStatus();
    },
    load(type) { return loadModel(type); },
    dispose() {
      if (disposed) return;
      disposed = true;
      cache.forEach(template => {
        template.traverse(child => {
          child.geometry?.dispose?.();
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach(material => {
            if (material?.map && !material.userData?.pbrKind) material.map.dispose();
            material?.dispose?.();
          });
        });
      });
      cache.clear();
      pending.clear();
      liveInstances.clear();
      outcomes.clear();
      refreshStatus();
    },
  };

  if (quality !== 'low') Object.keys(MODEL_URLS).forEach(type => outcomes.set(type, 'loading'));
  refreshStatus();
  if (quality !== 'low') {
    const begin = () => { if (!disposed) Object.keys(MODEL_URLS).forEach(loadModel); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(begin, 250));
    else setTimeout(begin, 250);
  }

  instance = api;
  return api;
}

/** Wrap a procedural factory with an optional GLB visual upgrade. */
export function withGlb(type, fallbackFactory, dims) {
  return () => {
    const group = fallbackFactory();
    group.userData.glbType = type;
    group.userData.glbFallbackFactory = fallbackFactory;
    group.userData.fixedDims = dims || TARGET_DIMS[type];
    return group;
  };
}
