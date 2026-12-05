// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// HDRI / image-based lighting pilot. Keeps the visible sky/background untouched;
// only scene.environment is managed, with a flat-lighting fallback.
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { bus } from './bus.js';

const HDRI_URL = new URL('../assets/hdri/studio_small_08_1k.hdr', import.meta.url).href;
const ENV_INTENSITY = 0.1; // subtle contribution; keeps the mineral palette intact
let instance = null;

export function initEnvironment({ THREE, scene, renderer, getQuality = () => 'high', onStatus = () => {} }) {
  if (instance) return instance;

  let disposed = false;
  let envTexture = null;
  let sourceTexture = null;
  let status = 'pending';
  let loading = false;
  let quality = getQuality();
  const baseExposure = renderer.toneMappingExposure;
  const originalIntensities = new Map();

  function setStatus(next) {
    // A late async callback must never overwrite the disposed state.
    if (disposed && next !== 'disposed') return;
    status = next;
    onStatus(next);
  }

  function trimMaterials() {
    if (disposed || !envTexture) return;
    scene.traverse((object) => {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material || typeof material !== 'object' || !('envMapIntensity' in material)) continue;
        if (!originalIntensities.has(material)) originalIntensities.set(material, material.envMapIntensity);
        material.envMapIntensity = ENV_INTENSITY;
      }
    });
  }

  function restoreMaterials() {
    originalIntensities.forEach((value, material) => { material.envMapIntensity = value; });
    originalIntensities.clear();
  }

  function disable() {
    if (scene.environment === envTexture) scene.environment = null;
    renderer.toneMappingExposure = baseExposure;
    restoreMaterials();
  }

  function applyOrDisable() {
    if (disposed) return;
    if (quality === 'low') {
      disable();
      setStatus('disabled-low');
      return;
    }
    if (envTexture) {
      scene.environment = envTexture;
      // Studio HDRIs carry more ambient energy than the original flat lights;
      // a small exposure trim plus per-material intensity keeps the identity.
      renderer.toneMappingExposure = baseExposure * 0.9;
      trimMaterials();
      setStatus('ready');
    }
  }

  const api = {
    get status() { return status; },
    get texture() { return envTexture; },
    // Manifest hook: idempotent at the manifest layer; the loader itself
    // remains the single owner of the HDRI request and PMREM resources.
    load() { startLoad(); return status; },
    setQuality(tier) { quality = tier; applyOrDisable(); },
    dispose() {
      if (disposed) return;
      disposed = true;
      loading = false;
      offLayout();
      offItem();
      disable();
      envTexture?.dispose?.();
      envTexture = null;
      sourceTexture?.dispose?.();
      sourceTexture = null;
      instance = null;
      setStatus('disposed');
    },
  };

  // New furniture creates new materials; reapply the subtle intensity after
  // layout changes without regenerating the environment map.
  const onSceneChange = () => { if (!disposed && quality !== 'low' && envTexture) trimMaterials(); };
  const offLayout = bus.on('layout', onSceneChange);
  const offItem = bus.on('itemchange', onSceneChange);

  function startLoad() {
    if (disposed || loading || envTexture) return;
    loading = true;
    try {
      const loader = new RGBELoader();
      loader.load(
        HDRI_URL,
        (hdr) => {
          if (disposed) { hdr?.dispose?.(); return; }
          loading = false;
          try {
            sourceTexture = hdr;
            const pmrem = new THREE.PMREMGenerator(renderer);
            pmrem.compileEquirectangularShader();
            envTexture = pmrem.fromEquirectangular(hdr).texture;
            pmrem.dispose();
            hdr?.dispose?.();
            sourceTexture = null;
            applyOrDisable();
          } catch (error) {
            if (disposed) return;
            console.warn('ZKR Atelier: HDRI PMREM generation failed; keeping existing lighting', error);
            disable();
            hdr?.dispose?.();
            sourceTexture = null;
            setStatus('fallback');
          }
        },
        undefined,
        (error) => {
          if (disposed) return;
          loading = false;
          console.warn('ZKR Atelier: HDRI could not be loaded; keeping existing lighting', error);
          disable();
          setStatus('fallback');
        },
      );
    } catch (error) {
      if (disposed) return;
      loading = false;
      console.warn('ZKR Atelier: HDRI initialization failed; keeping existing lighting', error);
      disable();
      setStatus('fallback');
    }
  }

  setStatus('loading');
  // Defer the request and PMREM work until after the first rendered frame so
  // environment lighting never blocks workspace initialization.
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(startLoad, 250));
  else setTimeout(startLoad, 250);

  instance = api;
  return api;
}
