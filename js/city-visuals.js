// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code.
// Phase 1 Batch 4: procedural facade materials + instanced city greenery.
// Everything here is generated locally at runtime: no network assets, no new
// dependencies, and no change to the vanilla Three.js r160 architecture.
//
// Lifecycle contract: the city district is built once per session at startup.
// This module owns only the cached procedural facade materials/textures it
// creates and the instanced greenery group/geometries/materials. Disposal
// detaches the greenery group from its parent before releasing owned GPU
// resources and is safe to call repeatedly.

const FACADE_KINDS = new Set(['stone', 'brick', 'plaster', 'timber']);

const materialCache = new Map();
const ownedResources = new Set();
const greeneryResources = new Set();
let activeGreeneryGroup = null;
let greeneryInstances = 0;

/** Map loose catalog type labels to a small, coherent facade family. */
export function facadeKindFor(type = '') {
  const key = String(type).toLowerCase();
  if (/civic|library|culture|gallery|museum|school|education|exchange/.test(key)) return 'stone';
  if (/workshop|industrial|foundry|forge|warehouse|maker/.test(key)) return 'brick';
  if (/retail|market|shop|store|hospitality|restaurant|hotel|cafe/.test(key)) return 'timber';
  if (/resident|apartment|terrace|house/.test(key)) return 'plaster';
  return 'stone';
}

function seeded(seed) {
  const n = Math.sin(seed * 12.9898) * 43758.5453;
  return n - Math.floor(n);
}

function hex(color) {
  return typeof color === 'number' ? `#${color.toString(16).padStart(6, '0')}` : String(color);
}

/**
 * Paint a deterministic facade pattern into an existing 2D canvas context.
 * Used both by makeWindowTexture (behind the windows) and by facadeMaterialFor
 * (roof/setback faces), so a building reads as one material family.
 */
export function drawFacadeBase(ctx, size, kind, color, seed = 0) {
  const family = FACADE_KINDS.has(kind) ? kind : 'stone';
  const base = hex(color);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const rand = (i) => seeded(seed * 97 + i);

  if (family === 'brick' || family === 'stone') {
    const rows = family === 'brick' ? 10 : 6;
    const rowH = size / rows;
    const cols = family === 'brick' ? 4 : 3;
    const colW = size / cols;
    for (let row = 0; row < rows; row++) {
      const shift = (row % 2) * colW * 0.5;
      for (let col = -1; col <= cols; col++) {
        const x = col * colW + shift;
        const y = row * rowH;
        const shade = rand(row * 31 + col * 7);
        ctx.fillStyle = `rgba(255,255,255,${(0.02 + shade * 0.06).toFixed(3)})`;
        ctx.fillRect(x + 0.7, y + 0.7, colW - 1.4, rowH - 1.4);
        ctx.fillStyle = 'rgba(0,0,0,0.10)';
        ctx.fillRect(x, y + rowH - 1, colW, 1);
        ctx.fillRect(x + colW - 1, y, 1, rowH);
      }
    }
  } else if (family === 'timber') {
    const slats = 8;
    const width = size / slats;
    for (let i = 0; i < slats; i++) {
      ctx.fillStyle = `rgba(0,0,0,${(0.03 + rand(i) * 0.07).toFixed(3)})`;
      ctx.fillRect(i * width + width - 2, 0, 2, size);
      ctx.fillStyle = `rgba(255,255,255,${(0.02 + rand(i + 40) * 0.05).toFixed(3)})`;
      ctx.fillRect(i * width + 1, 0, 1, size);
    }
  } else {
    // Plaster: fine correlated speckle, no hard grid.
    for (let i = 0; i < 260; i++) {
      const x = rand(i * 2) * size, y = rand(i * 2 + 1) * size;
      const light = rand(i + 700) < 0.5;
      ctx.fillStyle = `rgba(${light ? '255,255,255' : '0,0,0'},${(0.015 + rand(i + 900) * 0.035).toFixed(3)})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
}

/** Cached facade material. Key includes colour family and a coarse seed bucket. */
export function facadeMaterialFor({ THREE, color, kind = 'stone', seed = 0 }) {
  const family = FACADE_KINDS.has(kind) ? kind : 'stone';
  const bucket = Math.floor(seeded(seed) * 4);
  const key = `${family}-${typeof color === 'number' ? color : String(color)}-${bucket}`;
  if (materialCache.has(key)) return materialCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  drawFacadeBase(ctx, 128, family, color, bucket);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  if ('colorSpace' in map && THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
  ownedResources.add(map);

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, map, roughness: family === 'stone' ? 0.96 : 0.88, metalness: 0,
  });
  ownedResources.add(material);
  materialCache.set(key, material);
  return material;
}

function disposeGreenery() {
  if (activeGreeneryGroup) {
    activeGreeneryGroup.parent?.remove(activeGreeneryGroup);
    activeGreeneryGroup = null;
  }
  greeneryResources.forEach(resource => {
    resource.dispose?.();
    ownedResources.delete(resource);
  });
  greeneryResources.clear();
  greeneryInstances = 0;
}

/**
 * Build greenery as four InstancedMeshes (trunk + one large + two small canopy
 * clusters) instead of one Group with five meshes per tree. Tree count is the
 * only scaling factor; draw calls stay constant as the district grows.
 * Replaces any prior greenery group safely so duplicates cannot accumulate.
 */
export function buildInstancedGreenery({ THREE, specs = [] }) {
  disposeGreenery();
  const group = new THREE.Group();
  group.name = 'instancedCityGreenery';
  activeGreeneryGroup = group;
  if (!specs.length) return group;

  const trunkGeo = new THREE.CylinderGeometry(0.09, 0.13, 1.1, 7);
  const canopyGeo = new THREE.IcosahedronGeometry(1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6B5138, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4C6B3D, roughness: 0.85 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x5A7A48, roughness: 0.85 });
  [trunkGeo, canopyGeo, trunkMat, leafMat, leafMat2].forEach(r => {
    greeneryResources.add(r);
    ownedResources.add(r);
  });

  const trunk = new THREE.InstancedMesh(trunkGeo, trunkMat, specs.length);
  const bigLeaves = new THREE.InstancedMesh(canopyGeo, leafMat, specs.length);
  const smallLeaves = new THREE.InstancedMesh(canopyGeo, leafMat2, specs.length * 2);
  [trunk, bigLeaves, smallLeaves].forEach(mesh => { mesh.castShadow = true; group.add(mesh); });

  const dummy = new THREE.Object3D();
  const clusters = [
    [0, 1.55, 0, 0.62], [0.32, 1.35, 0.1, 0.42], [-0.3, 1.4, -0.15, 0.4],
  ];
  specs.forEach((spec, i) => {
    const { x, z, scale = 1 } = spec;
    dummy.position.set(x, 0.55 * scale, z);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);

    clusters.forEach(([ox, oy, oz, radius], j) => {
      dummy.position.set(x + ox * scale, oy * scale, z + oz * scale);
      dummy.scale.setScalar(radius * scale);
      dummy.updateMatrix();
      if (j === 0) bigLeaves.setMatrixAt(i, dummy.matrix);
      else smallLeaves.setMatrixAt(i * 2 + (j - 1), dummy.matrix);
    });
  });
  [trunk, bigLeaves, smallLeaves].forEach(mesh => { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere?.(); });
  greeneryInstances = specs.length;
  return group;
}

export function getCityVisualsStats() {
  return { greeneryInstances, facadeMaterials: materialCache.size, managedResources: ownedResources.size };
}

export function disposeCityVisuals() {
  disposeGreenery();
  materialCache.forEach(material => {
    material.map?.dispose?.();
    material.dispose?.();
  });
  materialCache.clear();
  ownedResources.forEach(resource => resource.dispose?.());
  ownedResources.clear();
}
