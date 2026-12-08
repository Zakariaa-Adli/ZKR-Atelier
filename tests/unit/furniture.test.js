import test from 'node:test';
import assert from 'node:assert/strict';
import { createFurnitureKit } from '../../js/furniture.js';

// The kit receives THREE through ctx, so it can be exercised in Node with the
// same vendored r160 build the browser import map resolves.
const THREE = await import(new URL('../../js/vendor/three/three.module.min.js', import.meta.url).href);

const FACTORIES = [
  'makeRoundTable', 'makeOvalTable', 'makeRectTable', 'makeChair', 'makeStool', 'makeArmchair',
  'makeBed', 'makeCounter', 'makeReceptionDesk', 'makeGalleryPedestal', 'makeShelf',
  'makeBookshelfTall', 'makeRack', 'makeDesk', 'makePlant', 'makePlanterBox', 'makePendant',
  'makeSofa', 'makeRug', 'makePainting', 'makeColumn', 'makePartition', 'makeOutdoorBench',
  'makeOutdoorUmbrellaTable',
];

function makeKit(brand = '#C85A32') {
  const calls = [];
  const materials = new Proxy({}, {
    get: (_, key) => (...args) => {
      calls.push({ key, args });
      return new THREE.MeshStandardMaterial({ color: args[0] ?? 0xffffff });
    },
  });
  let currentBrand = brand;
  let benchCalls = 0;
  const bench = () => {
    benchCalls++;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
    return g;
  };
  const kit = createFurnitureKit({
    THREE,
    materials,
    getBrandColor: () => currentBrand,
    makeOutdoorBenchMesh: bench,
    // Shared helpers stay in app.js (the city bench uses them at startup) and
    // are injected here; simple equivalents are enough to exercise factories.
    roundedBoxGeometry: (w, h, d) => new THREE.BoxGeometry(w, h, d),
    roundedPanelGeometry: (w, h, d) => new THREE.BoxGeometry(w, h, d),
    taperedLegGeometry: (top, bottom, h) => new THREE.CylinderGeometry(top, bottom, h, 8),
    materialVariant: (hex, opts = {}) => new THREE.MeshStandardMaterial({ color: hex, roughness: opts.roughness ?? 0.6 }),
  });
  return { kit, calls, bench, get benchCalls() { return benchCalls; }, setBrand: (v) => { currentBrand = v; } };
}

test('furniture kit exposes every catalog factory and builds real Three.js groups', () => {
  const { kit } = makeKit();
  assert.deepEqual(Object.keys(kit).sort(), [...FACTORIES].sort());
  for (const name of FACTORIES) {
    const group = kit[name]();
    assert.ok(group instanceof THREE.Group, `${name} must return a Group`);
    assert.ok(group.children.length > 0, `${name} must contain meshes`);
    let meshes = 0;
    group.traverse(node => { if (node.isMesh) meshes++; });
    assert.ok(meshes > 0, `${name} must contain at least one mesh`);
  }
});

test('furniture kit uses the injected shared materials and live brand color', () => {
  const { kit, calls, setBrand } = makeKit('#C85A32');
  kit.makeShelf();
  assert.ok(calls.some(c => c.key === 'oak'), 'oak must come from the injected library');
  assert.ok(calls.some(c => c.key === 'paintedWood' && c.args[0] === '#C85A32'), 'initial brand color must be injected');

  calls.length = 0;
  setBrand('#123456');
  kit.makeShelf();
  assert.ok(calls.some(c => c.key === 'paintedWood' && c.args[0] === '#123456'), 'brand color must be read at call time');

  calls.length = 0;
  kit.makeRug();
  assert.ok(calls.some(c => c.key === 'fabric' && c.args[0] === '#123456'));
});

test('outdoor bench factory delegates to the injected city mesh builder', () => {
  const k = makeKit();
  assert.equal(k.benchCalls, 0);
  const group = k.kit.makeOutdoorBench();
  assert.equal(k.benchCalls, 1);
  assert.ok(group instanceof THREE.Group);
  assert.equal(group.children.length, 1);
});

test('extraction is dependency-injected: no app.js import and no module-level brand state', () => {
  const a = makeKit('#111111');
  const b = makeKit('#222222');
  a.kit.makeRug();
  b.kit.makeRug();
  assert.ok(a.calls.some(c => c.key === 'fabric' && c.args[0] === '#111111'));
  assert.ok(b.calls.some(c => c.key === 'fabric' && c.args[0] === '#222222'));
  assert.equal(a.benchCalls, 0);
  assert.equal(b.benchCalls, 0);
});
