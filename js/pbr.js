// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party textures retain their own licenses; see assets/pbr/README.md.
// Small PBR pilot: concrete/stone floor and warm wood. Integrates with the
// existing MATERIALS factories; no parallel material system.
import { bus } from './bus.js';

const asset = (path) => new URL(`../assets/pbr/${path}`, import.meta.url).href;

const SETS = {
  stone: {
    diffuse: asset('floor_tiles_02/floor_tiles_02_diff_1k.jpg'),
    normal: asset('floor_tiles_02/floor_tiles_02_nor_gl_1k.jpg'),
    rough: asset('floor_tiles_02/floor_tiles_02_rough_1k.jpg'),
    ao: asset('floor_tiles_02/floor_tiles_02_ao_1k.jpg'),
    repeat: 2,
  },
  wood: {
    diffuse: asset('oak_veneer_01/oak_veneer_01_diff_1k.jpg'),
    normal: asset('oak_veneer_01/oak_veneer_01_nor_gl_1k.jpg'),
    rough: asset('oak_veneer_01/oak_veneer_01_rough_1k.jpg'),
    ao: asset('oak_veneer_01/oak_veneer_01_ao_1k.jpg'),
    repeat: 2,
  },
};

export const pbrState = {
  initialized: false,
  started: false,
  disposed: false,
  enabled: false,
  loading: false,
  loaded: false,
  quality: 'high',
  status: 'pending',
  THREE: null,
  scene: null,
  maps: { stone: null, wood: null },
};

const originalColors = new Map();

function applyMaps(material, kind) {
  const maps = pbrState.maps[kind];
  if (!maps || !pbrState.enabled || pbrState.quality === 'low') return;
  if (kind === 'stone' && material.color) {
    if (!originalColors.has(material)) originalColors.set(material, material.color.getHex());
    // Template floor tints are warm and multiply the texture too strongly;
    // neutralise only the mapped stone floor, keeping the mineral palette.
    material.color.set(0xF5F1EA);
  }
  material.map = maps.diffuse;
  material.normalMap = maps.normal;
  material.roughnessMap = maps.rough;
  material.aoMap = maps.ao;
  material.needsUpdate = true;
}

/** Mark a material as belonging to a PBR category and apply maps if ready. */
export function applyPbr(material, kind) {
  if (!material || typeof material !== 'object') return material;
  material.userData.pbrKind = kind;
  applyMaps(material, kind);
  return material;
}

function setFloorSeams(hidden) {
  if (!pbrState.scene) return;
  pbrState.scene.traverse((object) => {
    if (object.userData?.floorSeams) object.visible = !hidden;
  });
}

function detachMaps() {
  if (!pbrState.scene) return;
  setFloorSeams(false);
  pbrState.scene.traverse((object) => {
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material || typeof material !== 'object' || !material.userData?.pbrKind) continue;
      material.map = null;
      material.normalMap = null;
      material.roughnessMap = null;
      material.aoMap = null;
      material.needsUpdate = true;
    }
  });
  originalColors.forEach((hex, material) => material.color?.setHex(hex));
  originalColors.clear();
}

function applyToScene() {
  if (!pbrState.scene || !pbrState.enabled) return;
  pbrState.scene.traverse((object) => {
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material?.userData?.pbrKind) applyMaps(material, material.userData.pbrKind);
    }
  });
  if (pbrState.maps.stone) setFloorSeams(true);
}

function configureTexture(texture, slot, kind) {
  const THREE = pbrState.THREE;
  texture.colorSpace = slot === 'diffuse' ? THREE.SRGBColorSpace : (THREE.NoColorSpace ?? '');
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(SETS[kind].repeat, SETS[kind].repeat);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
}

function disposeMaps() {
  for (const kind of Object.keys(pbrState.maps)) {
    const set = pbrState.maps[kind];
    if (set) Object.values(set).forEach(texture => texture.dispose?.());
    pbrState.maps[kind] = null;
  }
}

let instance = null;
let loadGeneration = 0;

export function initPbrMaterials({ THREE, scene, getQuality = () => 'high', onStatus = () => {} }) {
  if (instance) return instance;

  loadGeneration += 1;
  pbrState.initialized = true;
  pbrState.started = false;
  pbrState.disposed = false;
  pbrState.enabled = false;
  pbrState.loading = false;
  pbrState.loaded = false;
  pbrState.THREE = THREE;
  pbrState.scene = scene;
  pbrState.quality = getQuality();

  function setStatus(next) {
    if (pbrState.disposed && next !== 'disposed') return;
    pbrState.status = next;
    onStatus(next);
  }

  function finishLoad(results, token) {
    if (pbrState.disposed || token !== loadGeneration) {
      Object.values(results).forEach(set => { if (set) Object.values(set).forEach(texture => texture.dispose?.()); });
      return;
    }
    const values = Object.values(results);
    if (values.some(value => !value)) {
      Object.values(results).forEach(set => { if (set) Object.values(set).forEach(texture => texture.dispose?.()); });
      disposeMaps();
      pbrState.loading = false;
      setStatus('fallback');
      return;
    }
    disposeMaps();
    pbrState.maps = results;
    pbrState.loaded = true;
    pbrState.loading = false;
    if (pbrState.quality !== 'low') {
      pbrState.enabled = true;
      applyToScene();
      setStatus('ready');
    } else {
      pbrState.enabled = false;
      setStatus('disabled-low');
    }
  }

  function loadSet(kind, token, done) {
    const loader = new THREE.TextureLoader();
    const files = SETS[kind];
    const maps = {};
    let remaining = 4;
    let failed = false;
    for (const slot of ['diffuse', 'normal', 'rough', 'ao']) {
      loader.load(files[slot], (texture) => {
        if (failed || pbrState.disposed || token !== loadGeneration) { texture.dispose?.(); return; }
        configureTexture(texture, slot, kind);
        maps[slot] = texture;
        remaining--;
        if (remaining === 0) done(maps);
      }, undefined, (error) => {
        if (failed) return;
        failed = true;
        console.warn(`ZKR Atelier: ${kind} PBR textures could not be loaded; keeping flat materials`, error);
        Object.values(maps).forEach(texture => texture.dispose?.());
        done(null);
      });
    }
  }

  function ensureLoaded() {
    if (!pbrState.started || pbrState.disposed || pbrState.loaded || pbrState.loading || pbrState.quality === 'low') return;
    pbrState.loading = true;
    setStatus('loading');
    const token = loadGeneration;
    const results = {};
    let completed = 0;
    for (const kind of ['stone', 'wood']) {
      loadSet(kind, token, (maps) => {
        if (pbrState.disposed || token !== loadGeneration) {
          if (maps) Object.values(maps).forEach(texture => texture.dispose?.());
          return;
        }
        results[kind] = maps;
        completed++;
        if (completed === 2) finishLoad(results, token);
      });
    }
  }

  const onSceneChange = () => { if (!pbrState.disposed && pbrState.enabled) applyToScene(); };
  const offLayout = bus.on('layout', onSceneChange);
  const offItem = bus.on('itemchange', onSceneChange);

  const api = {
    get status() { return pbrState.status; },
    // Manifest hook: starts the existing guarded loader without creating a
    // second texture pipeline.
    load() { pbrState.started = true; ensureLoaded(); return pbrState.status; },
    setQuality(tier) {
      if (pbrState.disposed) return;
      pbrState.quality = tier;
      if (tier === 'low') {
        pbrState.enabled = false;
        detachMaps();
        setStatus('disabled-low');
        return;
      }
      if (pbrState.loaded) {
        pbrState.enabled = true;
        applyToScene();
        setStatus('ready');
        return;
      }
      ensureLoaded();
    },
    dispose() {
      if (pbrState.disposed) return;
      loadGeneration += 1;
      offLayout();
      offItem();
      pbrState.enabled = false;
      detachMaps();
      disposeMaps();
      pbrState.loaded = false;
      pbrState.loading = false;
      pbrState.started = false;
      pbrState.disposed = true;
      pbrState.THREE = null;
      pbrState.scene = null;
      instance = null;
      setStatus('disposed');
    },
  };

  setStatus(pbrState.quality === 'low' ? 'disabled-low' : 'loading');
  const begin = () => {
    if (pbrState.disposed) return;
    pbrState.started = true;
    ensureLoaded();
    if (pbrState.quality === 'low') setStatus('disabled-low');
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(begin, 250));
  else setTimeout(begin, 250);

  instance = api;
  return api;
}
