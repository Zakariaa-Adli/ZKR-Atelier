// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// P3-1 Checkpoint 7: procedural city textures extracted verbatim from app.js.
// THREE, canvas creation and the pure facade painter are injected via ctx;
// no module-level DOM access, no listeners, no state and no circular imports.
export function createCityTextures(ctx) {
  const { THREE, createElement, drawFacadeBase } = ctx;

// Lightweight procedural surface noise for the large flat ground planes
// (sidewalk concrete, asphalt, lawn) that previously used one completely
// flat MeshStandardMaterial color. Generated once at scene setup (not per
// frame, not per tile) via Canvas — no external texture assets or extra
// rendering dependency needed. A tiling speckle pattern reads as aggregate/
// wear at a glance without adding real geometry or draw calls.
function makeSurfaceNoiseTexture(baseColor, { density = 900, alpha = 0.05, size = 256 } = {}) {
  const c = createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = typeof baseColor === 'number' ? `#${baseColor.toString(16).padStart(6, '0')}` : baseColor;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < density; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = 0.4 + Math.random() * 1.5;
    const light = Math.random() < 0.5;
    ctx.fillStyle = `rgba(${light ? '255,255,255' : '0,0,0'},${(Math.random() * alpha).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeWindowTexture(base, lit, cols = 3, facadeKind = 'stone', seed = 0) {
  const c = createElement('canvas');
  c.width = 64; c.height = 96;
  const ctx = c.getContext('2d');
  // Batch 4: the wall behind the windows now carries a coherent procedural
  // facade pattern (stone/brick/plaster/timber) instead of one flat colour.
  drawFacadeBase(ctx, 96, facadeKind, base, seed);

  // A second, correlated canvas holds ONLY the lit windows (white on black) so
  // it can be used as an emissiveMap. Without this, setting a uniform
  // `emissive` color on the whole facade material makes the entire wall glow
  // at night, not just the windows — the classic "black cube with a glowing
  // wall" look. Using the SAME per-window on/off decision for both canvases
  // keeps the diffuse pattern and the glow mask in sync.
  const glowCanvas = createElement('canvas');
  glowCanvas.width = 64; glowCanvas.height = 96;
  const gctx = glowCanvas.getContext('2d');
  gctx.fillStyle = '#000000';
  gctx.fillRect(0, 0, 64, 96);

  const rows = 5; // cols now comes from the function parameter (facade variation, see makeBuilding)
  for (let r = 0; r < rows; r++) {
    for (let cIdx = 0; cIdx < cols; cIdx++) {
      const on = Math.random() < lit;
      const w = 64 / cols, h = 96 / rows;
      const x = cIdx * w + w * 0.22, y = r * h + h * 0.22, rw = w * 0.56, rh = h * 0.56;
      if (on) {
        // Slight warm color-temperature variation per window (candle-warm to
        // cooler halogen/LED) instead of one flat lit color everywhere.
        const warmth = 0.55 + Math.random() * 0.45;
        const r255 = 255, g255 = Math.round(210 + warmth * 30), b255 = Math.round(150 + warmth * 70);
        ctx.fillStyle = `rgb(${r255},${g255},${b255})`;
        gctx.fillStyle = `rgb(${r255},${g255},${b255})`;
      } else {
        ctx.fillStyle = 'rgba(20,22,28,0.55)';
      }
      ctx.fillRect(x, y, rw, rh);
      if (on) gctx.fillRect(x, y, rw, rh);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.wrapS = glowTex.wrapT = THREE.RepeatWrapping;
  return { map: tex, emissiveMap: glowTex };
}

  return { makeSurfaceNoiseTexture, makeWindowTexture };
}
