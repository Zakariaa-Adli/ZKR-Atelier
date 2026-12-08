// Copyright (c) 2026 Zakariaa Adli (Zakariaa-Adli) - ZKR Atelier original code. Third-party libraries retain their own licenses; see README.md.
// P3-1: procedural furniture visual kit extracted verbatim from app.js.
// Shared geometry helpers (roundedBoxGeometry, roundedPanelGeometry,
// taperedLegGeometry, materialVariant) are injected too: the city bench in app.js
// uses roundedBoxGeometry during startup, so they stay owned by app.js.
// Dependencies are injected through ctx — no globals, no import of app.js, no circular imports.
// ctx: { THREE, materials, getBrandColor, makeOutdoorBenchMesh }.
// Geometry/material ownership is unchanged: each factory returns a fresh group whose
// per-instance resources are disposed by app.js disposePlacedMesh(); shared MATERIALS
// stay owned by app.js and cached GLB/PBR resources keep their existing guards.
export function createFurnitureKit(ctx) {
  const { THREE, materials, getBrandColor, makeOutdoorBenchMesh: cityBenchMesh,
    roundedBoxGeometry, roundedPanelGeometry, taperedLegGeometry, materialVariant } = ctx;

function makeRoundTable() {
  const g = new THREE.Group();
  const topMat = materialVariant(0x8B6F47, { roughness: 0.4 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 40), topMat);
  top.position.y = 0.74; top.castShadow = true; top.receiveShadow = true; g.add(top);
  // Slim edge-band gives the tabletop a visible thickness detail instead of a bare disc edge.
  const edge = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.012, 8, 40),
    new THREE.MeshStandardMaterial({ color: 0x3A2E20, roughness: 0.35, metalness: 0.1 })
  );
  edge.rotation.x = Math.PI / 2; edge.position.y = 0.74; g.add(edge);
  const pedestal = new THREE.Mesh(
    taperedLegGeometry(0.055, 0.09, 0.74, 16),
    new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.35, metalness: 0.45 })
  );
  pedestal.position.y = 0.37; pedestal.castShadow = true; g.add(pedestal);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.03, 24),
    new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.4 })
  );
  base.position.y = 0.015; base.castShadow = true; g.add(base);
  return g;
}

function makeOvalTable() {
  const g = makeRoundTable();
  g.scale.set(1.55, 1, 0.85);
  return g;
}

function makeRectTable() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(
    roundedBoxGeometry(1.6, 0.045, 0.85, 0.02, 2),
    materialVariant(0x8B6F47, { roughness: 0.4 })
  );
  top.position.y = 0.74; top.castShadow = true; top.receiveShadow = true; g.add(top);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.35, metalness: 0.4 });
  const legGeom = taperedLegGeometry(0.022, 0.032, 0.74, 8);
  [[-0.72, -0.35], [0.72, -0.35], [-0.72, 0.35], [0.72, 0.35]].forEach(([x,z]) => {
    const leg = new THREE.Mesh(legGeom, legMat);
    leg.position.set(x, 0.37, z); leg.castShadow = true; g.add(leg);
  });
  // A thin stretcher bar between the long-side leg pairs reads as real
  // furniture construction rather than four posts floating under a slab.
  const stretcherMat = legMat;
  [-0.35, 0.35].forEach(z => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.03), stretcherMat);
    bar.position.set(0, 0.15, z); g.add(bar);
  });
  return g;
}

function makeChair(branded = false) {
  const g = new THREE.Group();
  const seatColor = branded ? getBrandColor() : 0x2A2826;
  const seatMat = materialVariant(seatColor, { roughness: 0.65, jitter: 0.02 });
  const seat = new THREE.Mesh(roundedBoxGeometry(0.4, 0.05, 0.4, 0.035, 2), seatMat);
  seat.position.y = 0.45; seat.castShadow = true; seat.receiveShadow = true;
  if (branded) seat.userData.brand = true;
  g.add(seat);
  const back = new THREE.Mesh(roundedPanelGeometry(0.4, 0.45, 0.035, 0.05, 2), seatMat);
  back.position.set(0, 0.7, -0.18); back.castShadow = true;
  if (branded) back.userData.brand = true;
  g.add(back);
  // Tapered round legs read as designed furniture; square box posts (the
  // previous geometry) read as placeholder blocks.
  const legMat = new THREE.MeshStandardMaterial({ color: 0x4A4744, roughness: 0.45, metalness: 0.35 });
  const legGeom = taperedLegGeometry(0.016, 0.024, 0.45, 8);
  [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([x,z]) => {
    const leg = new THREE.Mesh(legGeom, legMat);
    leg.position.set(x, 0.225, z); leg.castShadow = true; g.add(leg);
  });
  return g;
}

function makeStool() {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.05, 20),
    materialVariant(getBrandColor(), { roughness: 0.7, jitter: 0.02 })
  );
  seat.position.y = 0.65; seat.castShadow = true; seat.userData.brand = true; g.add(seat);
  const edge = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.008, 6, 20),
    new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.35 })
  );
  edge.rotation.x = Math.PI / 2; edge.position.y = 0.675; g.add(edge);
  const leg = new THREE.Mesh(
    taperedLegGeometry(0.028, 0.038, 0.65, 12),
    new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.35, metalness: 0.5 })
  );
  leg.position.y = 0.325; leg.castShadow = true; g.add(leg);
  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20),
    new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.5 })
  );
  foot.position.y = 0.01; g.add(foot);
  return g;
}

function makeArmchair() {
  const g = new THREE.Group();
  const cloth = materialVariant(0xC4BAA8, { roughness: 0.9, jitter: 0.02 });
  // Upholstery reads as soft, not sharp-cornered wood — a noticeably bigger
  // rounding radius than the hard-surface furniture uses.
  const seat = new THREE.Mesh(roundedBoxGeometry(0.62, 0.32, 0.6, 0.09, 3), cloth);
  seat.position.y = 0.24; seat.castShadow = true; g.add(seat);
  const back = new THREE.Mesh(roundedBoxGeometry(0.62, 0.55, 0.16, 0.09, 3), cloth);
  back.position.set(0, 0.62, -0.24); back.castShadow = true; g.add(back);
  [-0.3, 0.3].forEach(x => {
    const arm = new THREE.Mesh(roundedBoxGeometry(0.12, 0.35, 0.6, 0.05, 2), cloth);
    arm.position.set(x, 0.42, 0); arm.castShadow = true; g.add(arm);
  });
  const cushion = new THREE.Mesh(
    roundedBoxGeometry(0.4, 0.09, 0.4, 0.08, 3),
    materialVariant(getBrandColor(), { roughness: 0.8, jitter: 0.02 })
  );
  cushion.position.set(0, 0.42, 0.02); cushion.userData.brand = true; cushion.castShadow = true; g.add(cushion);
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.4, metalness: 0.35 });
  const legGeom = taperedLegGeometry(0.02, 0.028, 0.24, 8);
  [[-0.25,-0.25],[0.25,-0.25],[-0.25,0.25],[0.25,0.25]].forEach(([x,z]) => {
    const leg = new THREE.Mesh(legGeom, legMat);
    leg.position.set(x, 0.12, z); leg.castShadow = true; g.add(leg);
  });
  return g;
}

function makeBed() {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(roundedBoxGeometry(1.6, 0.28, 2.0, 0.03, 2), materialVariant(0x8B6F47, { roughness: 0.55 }));
  frame.position.y = 0.14; frame.castShadow = true; frame.receiveShadow = true; g.add(frame);
  const mattress = new THREE.Mesh(roundedBoxGeometry(1.5, 0.22, 1.9, 0.07, 2), new THREE.MeshStandardMaterial({ color: 0xF5F1EA, roughness: 0.9 }));
  mattress.position.y = 0.39; mattress.castShadow = true; g.add(mattress);
  const duvet = new THREE.Mesh(roundedBoxGeometry(1.5, 0.1, 1.3, 0.06, 2), materialVariant(getBrandColor(), { roughness: 0.85, jitter: 0.02 }));
  duvet.position.set(0, 0.53, 0.25); duvet.userData.brand = true; duvet.castShadow = true; g.add(duvet);
  [[-0.5,0],[0.5,0]].forEach(([x]) => {
    const pillow = new THREE.Mesh(roundedBoxGeometry(0.55, 0.14, 0.35, 0.06, 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
    pillow.position.set(x, 0.55, -0.72); pillow.castShadow = true; g.add(pillow);
  });
  const headboard = new THREE.Mesh(roundedBoxGeometry(1.62, 0.75, 0.08, 0.04, 2), new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.65 }));
  headboard.position.set(0, 0.55, -1.0); headboard.castShadow = true; g.add(headboard);
  return g;
}

function makeCounter() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    roundedBoxGeometry(3.0, 0.95, 0.7, 0.025, 2),
    materialVariant(0xF5F1EA, { roughness: 0.7 })
  );
  body.position.y = 0.475; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(3.0, 0.1, 0.02),
    new THREE.MeshStandardMaterial({ color: getBrandColor(), roughness: 0.5 })
  );
  strip.position.set(0, 0.55, 0.36); strip.castShadow = true; strip.userData.brand = true; g.add(strip);
  const strip2 = new THREE.Mesh(
    new THREE.BoxGeometry(3.0, 0.03, 0.02),
    new THREE.MeshStandardMaterial({ color: getBrandColor(), roughness: 0.5 })
  );
  strip2.position.set(0, 0.2, 0.36); strip2.userData.brand = true; g.add(strip2);
  const top = new THREE.Mesh(
    roundedBoxGeometry(3.05, 0.05, 0.75, 0.015, 2),
    new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.25, metalness: 0.25 })
  );
  top.position.y = 0.97; top.castShadow = true; top.receiveShadow = true; g.add(top);
  const machine = new THREE.Mesh(
    roundedBoxGeometry(0.5, 0.45, 0.45, 0.03, 2),
    new THREE.MeshStandardMaterial({ color: 0xC4BAA8, roughness: 0.35, metalness: 0.55 })
  );
  machine.position.set(-0.9, 1.22, 0); machine.castShadow = true; g.add(machine);
  const groupHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.1, 12),
    new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.3, metalness: 0.65 })
  );
  groupHead.position.set(-0.9, 1.0, 0.22); g.add(groupHead);
  const display = new THREE.Mesh(
    roundedBoxGeometry(0.8, 0.55, 0.55, 0.02, 2),
    new THREE.MeshPhysicalMaterial({ color: 0xF5F1EA, roughness: 0.08, transparent: true, opacity: 0.35, metalness: 0.05, transmission: 0.4, clearcoat: 0.6 })
  );
  display.position.set(0.85, 1.25, 0); g.add(display);
  const displayTop = new THREE.Mesh(
    roundedBoxGeometry(0.82, 0.04, 0.57, 0.012, 2),
    new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.3 })
  );
  displayTop.position.set(0.85, 1.54, 0); g.add(displayTop);
  return g;
}

function makeReceptionDesk() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(roundedBoxGeometry(2.2, 1.05, 0.6, 0.025, 2), materialVariant(0x2A2826, { roughness: 0.5 }));
  body.position.y = 0.525; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.02), new THREE.MeshStandardMaterial({ color: getBrandColor() }));
  strip.position.set(0, 0.65, 0.31); strip.userData.brand = true; g.add(strip);
  const top = new THREE.Mesh(roundedBoxGeometry(2.3, 0.05, 0.68, 0.02, 2), new THREE.MeshStandardMaterial({ color: 0xC4BAA8, roughness: 0.3 }));
  top.position.y = 1.08; top.castShadow = true; g.add(top);
  // Wordmark plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 0.05), new THREE.MeshStandardMaterial({ color: getBrandColor(), roughness: 0.5 }));
  plinth.position.set(0, 1.4, -0.28); plinth.userData.brand = true; g.add(plinth);
  return g;
}

function makeGalleryPedestal() {
  const g = new THREE.Group();
  const col = new THREE.Mesh(roundedBoxGeometry(0.42, 0.9, 0.42, 0.01, 2), materials.plaster());
  col.position.y = 0.45; col.castShadow = true; col.receiveShadow = true; g.add(col);
  const art = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), materialVariant(getBrandColor(), { roughness: 0.35, metalness: 0.3 }));
  art.position.y = 1.08; art.userData.brand = true; art.castShadow = true; g.add(art);
  return g;
}

function makeShelf() {
  const g = new THREE.Group();
  const woodMat = materials.oak();
  [-0.45, 0.45].forEach(x => {
    const side = new THREE.Mesh(roundedBoxGeometry(0.04, 1.8, 0.35, 0.012, 2), woodMat);
    side.position.set(x, 0.9, 0); side.castShadow = true; g.add(side);
  });
  [0.05, 0.5, 0.95, 1.4].forEach(y => {
    const sh = new THREE.Mesh(roundedBoxGeometry(0.94, 0.03, 0.35, 0.01, 2), woodMat);
    sh.position.set(0, y, 0); sh.castShadow = true; sh.receiveShadow = true; g.add(sh);
  });
  const back = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 1.7, 0.01),
    materials.paintedWood(getBrandColor())
  );
  back.position.set(0, 0.9, -0.16); back.userData.brand = true; g.add(back);
  const colors = [0xC4BAA8, 0x8B6F47, getBrandColor(), 0x4A6741];
  [0.27, 0.72, 1.17].forEach((y, idx) => {
    for (let i = 0; i < 3; i++) {
      const c = colors[(idx + i) % colors.length];
      const item = new THREE.Mesh(
        roundedBoxGeometry(0.16, 0.22, 0.16, 0.02, 2),
        materialVariant(c, { roughness: 0.6, jitter: 0.02 })
      );
      item.position.set(-0.3 + i * 0.3, y + 0.13, 0);
      item.castShadow = true;
      if ((idx + i) % 4 === 2) item.userData.brand = true;
      g.add(item);
    }
  });
  return g;
}

function makeBookshelfTall() {
  const g = new THREE.Group();
  const woodMat = materials.walnut();
  [-0.5, 0.5].forEach(x => {
    const side = new THREE.Mesh(roundedBoxGeometry(0.05, 2.4, 0.32, 0.014, 2), woodMat);
    side.position.set(x, 1.2, 0); side.castShadow = true; g.add(side);
  });
  const shelfYs = [0.05, 0.5, 0.95, 1.4, 1.85, 2.3];
  shelfYs.forEach(y => {
    const sh = new THREE.Mesh(roundedBoxGeometry(1.05, 0.03, 0.32, 0.01, 2), woodMat);
    sh.position.set(0, y, 0); sh.castShadow = true; g.add(sh);
  });
  const bookColors = [0x8B4A3F, 0x3F6B5C, 0x2A4A6B, 0xD49B3B, 0x5B4A8C, 0xC4BAA8];
  for (let row = 0; row < shelfYs.length - 1; row++) {
    for (let i = 0; i < 6; i++) {
      const h = 0.28 + Math.random() * 0.14;
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.24), materialVariant(bookColors[(row+i) % bookColors.length], { roughness: 0.7, jitter: 0.03 }));
      book.position.set(-0.42 + i * 0.16, shelfYs[row] + h/2 + 0.03, 0);
      book.rotation.z = (Math.random() - 0.5) * 0.05; // slight lean — a shelf of perfectly upright books reads as fake
      book.castShadow = true; g.add(book);
    }
  }
  return g;
}

function makeRack() {
  const g = new THREE.Group();
  const poleMat = materials.brushedMetal();
  [-0.45, 0.45].forEach(x => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 12), poleMat);
    pole.position.set(x, 0.8, 0); pole.castShadow = true; g.add(pole);
  });
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0, 12), poleMat);
  topBar.rotation.z = Math.PI / 2; topBar.position.y = 1.55; g.add(topBar);
  const baseMat2 = materials.blackMetal();
  [-0.45, 0.45].forEach(x => {
    const f = new THREE.Mesh(roundedBoxGeometry(0.05, 0.04, 0.3, 0.015, 2), baseMat2);
    f.position.set(x, 0.02, 0); g.add(f);
  });
  for (let i = 0; i < 5; i++) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.4, 12), materialVariant(getBrandColor(), { roughness: 0.7, jitter: 0.03 }));
    h.position.set(-0.32 + i * 0.16, 1.2, 0); h.userData.brand = true; g.add(h);
  }
  return g;
}

function makeDesk() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(
    roundedBoxGeometry(1.4, 0.04, 0.7, 0.018, 2),
    materials.ceramic(0xC4BAA8)
  );
  top.position.y = 0.74; top.castShadow = true; top.receiveShadow = true; g.add(top);
  const legMat = materials.blackMetal();
  [-0.6, 0.6].forEach(x => {
    const leg = new THREE.Mesh(roundedBoxGeometry(0.04, 0.74, 0.5, 0.015, 2), legMat);
    leg.position.set(x, 0.37, 0); leg.castShadow = true; g.add(leg);
  });
  const accent = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 0.05, 16),
    materials.paintedWood(getBrandColor())
  );
  accent.position.set(0.5, 0.76, 0); accent.userData.brand = true; g.add(accent);
  // Small laptop accessory for a lived-in look
  const laptop = new THREE.Mesh(roundedBoxGeometry(0.34, 0.02, 0.24, 0.01, 2), materials.brushedMetal());
  laptop.position.set(-0.2, 0.77, 0.05); laptop.castShadow = true; g.add(laptop);
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.015), new THREE.MeshStandardMaterial({ color: 0x1A1A1A, emissive: 0x223344, emissiveIntensity: 0.4 }));
  screen.position.set(-0.2, 0.88, -0.06); screen.rotation.x = -0.25; screen.castShadow = true; g.add(screen);
  return g;
}

function makePlant() {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.18, 0.35, 20),
    materials.ceramic(0x8B6F47)
  );
  pot.position.y = 0.175; pot.castShadow = true; pot.receiveShadow = true; g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.012, 6, 20), materials.ceramic(0x8B6F47));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.35; g.add(rim);
  const leafMat = materials.foliage();
  for (let i = 0; i < 6; i++) {
    const r = 0.14 + Math.random() * 0.1;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), leafMat);
    const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
    leaf.position.set(Math.cos(angle) * 0.08, 0.5 + Math.random() * 0.3, Math.sin(angle) * 0.08);
    leaf.scale.y = 1.3; leaf.castShadow = true; g.add(leaf);
  }
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), leafMat);
  top.position.y = 0.85; top.scale.y = 1.4; top.castShadow = true; g.add(top);
  return g;
}

function makePlanterBox() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(roundedBoxGeometry(0.9, 0.4, 0.35, 0.02, 2), materials.blackMetal());
  box.position.y = 0.2; box.castShadow = true; box.receiveShadow = true; g.add(box);
  const leafMat = materials.foliage();
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), leafMat);
    s.position.set(-0.28 + i * 0.28, 0.5, 0); s.castShadow = true; g.add(s);
  }
  return g;
}

function makePendant() {
  const g = new THREE.Group();
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 1.4, 6),
    materials.blackMetal()
  );
  cord.position.y = 2.7; g.add(cord);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.28, 18, 1, true),
    new THREE.MeshStandardMaterial({
      color: getBrandColor(), roughness: 0.4, side: THREE.DoubleSide, metalness: 0.3
    })
  );
  shade.position.y = 2.0; shade.userData.brand = true; shade.castShadow = true; g.add(shade);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff5e0, emissive: 0xffd5a0, emissiveIntensity: 2 })
  );
  bulb.position.y = 1.95; g.add(bulb);
  // A real point light, not just an emissive sphere, so pendants actually
  // cast warm light onto the floor/furniture beneath them at night.
  const lamp = new THREE.PointLight(0xffcf9e, 0.55, 3.2, 2);
  lamp.position.y = 1.95; g.add(lamp);
  return g;
}

function makeSofa() {
  const g = new THREE.Group();
  const upholstery = materialVariant(0xC4BAA8, { roughness: 0.9, jitter: 0.02 });
  const base = new THREE.Mesh(roundedBoxGeometry(1.8, 0.4, 0.75, 0.1, 3), upholstery);
  base.position.y = 0.2; base.castShadow = true; base.receiveShadow = true; g.add(base);
  const back = new THREE.Mesh(roundedBoxGeometry(1.8, 0.55, 0.2, 0.1, 3), upholstery);
  back.position.set(0, 0.6, -0.28); back.castShadow = true; g.add(back);
  [-0.82, 0.82].forEach(x => {
    const arm = new THREE.Mesh(roundedBoxGeometry(0.15, 0.5, 0.75, 0.06, 2), upholstery);
    arm.position.set(x, 0.45, 0); arm.castShadow = true; g.add(arm);
  });
  const cushionMat = materialVariant(getBrandColor(), { roughness: 0.8, jitter: 0.02 });
  [-0.45, 0.45].forEach(x => {
    const c = new THREE.Mesh(roundedBoxGeometry(0.75, 0.13, 0.6, 0.08, 3), cushionMat);
    c.position.set(x, 0.46, 0.05); c.castShadow = true; c.userData.brand = true; g.add(c);
  });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2A2826, roughness: 0.4, metalness: 0.35 });
  const legGeom = taperedLegGeometry(0.017, 0.024, 0.1, 8);
  [[-0.85, -0.32], [0.85, -0.32], [-0.85, 0.32], [0.85, 0.32]].forEach(([x,z]) => {
    const leg = new THREE.Mesh(legGeom, legMat);
    leg.position.set(x, 0.05, z); leg.castShadow = true; g.add(leg);
  });
  return g;
}

function makeRug() {
  const g = new THREE.Group();
  const rug = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), materials.fabric(getBrandColor()));
  rug.rotation.x = -Math.PI/2; rug.position.y = 0.006; rug.receiveShadow = true; rug.userData.brand = true; g.add(rug);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.86, 32), materials.fabric(0xF5F1EA));
  ring.material.side = THREE.DoubleSide;
  ring.rotation.x = -Math.PI/2; ring.position.y = 0.007; g.add(ring);
  return g;
}

function makePainting() {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(roundedBoxGeometry(0.7, 0.9, 0.04, 0.01, 2), materials.blackMetal());
  frame.position.y = 1.6; frame.castShadow = true; g.add(frame);
  const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.78), materials.fabric(getBrandColor()));
  canvasMesh.material.roughness = 0.9;
  canvasMesh.position.set(0, 1.6, 0.023); canvasMesh.userData.brand = true; g.add(canvasMesh);
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.2), materials.plaster());
  stripe.position.set(0, 1.75, 0.024); g.add(stripe);
  return g;
}

function makeColumn() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 3.0, 20), materials.plaster());
  shaft.position.y = 1.5; shaft.castShadow = true; shaft.receiveShadow = true; g.add(shaft);
  // Subtle fluting reads far better up close than a bare smooth cylinder.
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const flute = new THREE.Mesh(new THREE.BoxGeometry(0.012, 2.7, 0.012), new THREE.MeshStandardMaterial({ color: 0xD8D0BE, roughness: 0.85 }));
    flute.position.set(Math.cos(angle) * 0.215, 1.5, Math.sin(angle) * 0.215);
    g.add(flute);
  }
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.12, 20), materials.blackMetal());
  base.position.y = 0.06; g.add(base);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.26, 0.12, 20), materials.blackMetal());
  cap.position.y = 2.96; g.add(cap);
  return g;
}

function makePartition() {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(roundedBoxGeometry(1.2, 1.5, 0.05, 0.015, 2), materials.glass());
  panel.position.y = 0.75; panel.castShadow = true; g.add(panel);
  const frame = new THREE.Mesh(roundedBoxGeometry(1.22, 0.05, 0.07, 0.015, 2), materials.paintedWood(getBrandColor()));
  frame.position.y = 1.5; frame.userData.brand = true; g.add(frame);
  const legMat = materials.blackMetal();
  [-0.55, 0.55].forEach(x => {
    const leg = new THREE.Mesh(roundedBoxGeometry(0.06, 0.1, 0.3, 0.015, 2), legMat);
    leg.position.set(x, 0.05, 0); g.add(leg);
  });
  return g;
}

function makeOutdoorBench() { return cityBenchMesh(); }

function makeOutdoorUmbrellaTable() {
  const g = new THREE.Group();
  const table = makeRoundTable();
  table.scale.setScalar(0.75);
  g.add(table);
  const pole = new THREE.Mesh(taperedLegGeometry(0.03, 0.035, 2.0, 12), materials.blackMetal());
  pole.position.y = 1.55; g.add(pole);
  const canopyMesh = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.45, 12), new THREE.MeshStandardMaterial({ color: getBrandColor(), roughness: 0.6, side: THREE.DoubleSide }));
  canopyMesh.position.y = 2.35; canopyMesh.userData.brand = true; canopyMesh.castShadow = true; g.add(canopyMesh);
  return g;
}

  return {
    makeRoundTable,
    makeOvalTable,
    makeRectTable,
    makeChair,
    makeStool,
    makeArmchair,
    makeBed,
    makeCounter,
    makeReceptionDesk,
    makeGalleryPedestal,
    makeShelf,
    makeBookshelfTall,
    makeRack,
    makeDesk,
    makePlant,
    makePlanterBox,
    makePendant,
    makeSofa,
    makeRug,
    makePainting,
    makeColumn,
    makePartition,
    makeOutdoorBench,
    makeOutdoorUmbrellaTable,
  };
}
