# GLB furniture assets (Phase 1 / Batch 3)

Two lightweight CC0 models from the Kenney **Furniture Kit (2.0)** pack. These are not claimed as original ZKR Atelier work.

- **Pack source:** https://kenney.nl/assets/furniture-kit
- **License:** Creative Commons Zero (CC0 1.0), https://creativecommons.org/publicdomain/zero/1.0/
- **Pack license file:** `License.txt` inside the official download states: “License: (Creative Commons Zero, CC0) ... This content is free to use in personal, educational and commercial projects. Support us by crediting Kenney or www.kenney.nl (this is not mandatory).”
- **Attribution:** not required; credit to Kenney / kenney.nl is appreciated.

## chair.glb

- **Source file in pack:** `Models/GLTF format/chair.glb`
- **Format:** glTF 2.0 binary (`.glb`), one mesh, one material, no animations.
- **Size:** 10,756 bytes.
- **SHA-256:** `C8A11EEC93E89E31250BA91AFC1B8D56C3BEC7AE86640FD1239F595FF4180883`
- **Approx. triangles:** 170 (from the GLB accessor count).
- **Raw mesh bounds:** ~0.200 × 0.470 × 0.200 m.
- **In-app footprint:** fixed to the existing procedural Dining Chair footprint (0.424 × 0.424 m, height ~0.935 m). The GLB visual is uniformly scaled and bottom-aligned to this fixed footprint; collision never reads the GLB geometry.

## table.glb

- **Source file in pack:** `Models/GLTF format/table.glb`
- **Format:** glTF 2.0 binary (`.glb`), one mesh, one material, no animations.
- **Size:** 8,196 bytes.
- **SHA-256:** `FF1A94498D023957F4BC3FF6F55A7A82977D336F01A573B3364F03AFE5FF61`
- **Approx. triangles:** 120 (from the GLB accessor count).
- **Raw mesh bounds:** ~0.841 × 0.327 × 0.447 m.
- **In-app footprint:** fixed to the existing procedural Rectangle Table footprint (1.616 × 0.866 m, height ~0.774 m). The GLB visual is uniformly scaled and bottom-aligned to this fixed footprint; collision never reads the GLB geometry.

Total added model payload: 18,952 bytes.

Integration: `js/glb.js` caches each loaded GLB once, clones the cached template for each placed item, and marks shared geometry/materials so per-item disposal does not destroy cached assets. Loading is deferred until after the first frame; failures keep the existing procedural furniture. Low quality keeps procedural furniture only.

Scaling: each visual is fitted independently on X/Y/Z to the fixed catalog width, height and depth (chair 0.424 × 0.935 × 0.424 m; table 1.616 × 0.774 × 0.866 m) and bottom-aligned at y = 0. This non-uniform fit is intentional: collision and clearance analysis use the fixed catalog dimensions, so the visual must match all three axes, not only width and depth. Kenney's source models use different per-model scales, so fitted proportions are close to but not identical to the originals.
