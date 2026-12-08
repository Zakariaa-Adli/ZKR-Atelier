import test from 'node:test';
import assert from 'node:assert/strict';
import { createCityTextures } from '../../js/city-textures.js';

function makeCanvas() {
  const calls = [];
  const fills = [];
  const ctx = {
    fillStyle: '',
    fillRect(...args) { calls.push(['fillRect', ...args]); fills.push({ args, style: this.fillStyle }); },
    beginPath() { calls.push(['beginPath']); },
    arc(...args) { calls.push(['arc', ...args]); },
    fill() { calls.push(['fill']); },
  };
  return { canvas: { width: 0, height: 0, getContext: () => ctx }, ctx, calls, fills };
}

function makeTextures() {
  const canvases = [];
  const created = [];
  const facadeDraws = [];
  const THREE = {
    RepeatWrapping: 1000,
    CanvasTexture: class {
      constructor(image) { this.image = image; this.wrapS = 0; this.wrapT = 0; }
    },
  };
  const kit = createCityTextures({
    THREE,
    createElement: (tag) => {
      created.push(tag);
      const made = makeCanvas();
      canvases.push(made);
      return made.canvas;
    },
    drawFacadeBase: (...args) => { facadeDraws.push(args); },
  });
  return { kit, canvases, created, facadeDraws, THREE };
}

function withRandom(values, fn) {
  const original = Math.random;
  let i = 0;
  Math.random = () => values[i++ % values.length];
  try { return fn(); } finally { Math.random = original; }
}

test('createCityTextures exposes both helpers and needs no module-level DOM', () => {
  const { kit } = makeTextures();
  assert.deepEqual(Object.keys(kit).sort(), ['makeSurfaceNoiseTexture', 'makeWindowTexture']);
  assert.equal(typeof kit.makeSurfaceNoiseTexture, 'function');
  assert.equal(typeof kit.makeWindowTexture, 'function');
});

test('surface noise uses the requested canvas size, numeric colour and texture wrapping', () => {
  const h = makeTextures();
  const tex = withRandom([0.1, 0.2, 0.3, 0.4, 0.5], () =>
    h.kit.makeSurfaceNoiseTexture(0x335577, { density: 1, alpha: 0.1, size: 16 }));
  const made = h.canvases[0];
  assert.deepEqual(h.created, ['canvas']);
  assert.equal(made.canvas.width, 16);
  assert.equal(made.canvas.height, 16);
  assert.equal(made.fills[0].style, '#335577');
  assert.deepEqual(made.calls[0], ['fillRect', 0, 0, 16, 16]);
  const arc = made.calls.find(c => c[0] === 'arc');
  assert.ok(Math.abs(arc[1] - 1.6) < 1e-9);
  assert.ok(Math.abs(arc[2] - 3.2) < 1e-9);
  assert.ok(Math.abs(arc[3] - 0.85) < 1e-9);
  assert.equal(arc[4], 0);
  assert.equal(arc[5], Math.PI * 2);
  assert.deepEqual(made.calls.slice(1).filter(c => c[0] !== 'arc').map(c => c[0]), ['beginPath', 'fill']);
  assert.equal(made.ctx.fillStyle, 'rgba(255,255,255,0.050)');
  assert.ok(tex instanceof h.THREE.CanvasTexture);
  assert.equal(tex.image, made.canvas);
  assert.equal(tex.wrapS, h.THREE.RepeatWrapping);
  assert.equal(tex.wrapT, h.THREE.RepeatWrapping);
});

test('surface noise defaults to 256px, 900 speckles and a string colour', () => {
  const h = makeTextures();
  const tex = withRandom([0.5], () => h.kit.makeSurfaceNoiseTexture('#abcdef'));
  const made = h.canvases[0];
  assert.equal(made.canvas.width, 256);
  assert.equal(made.canvas.height, 256);
  assert.equal(made.fills[0].style, '#abcdef');
  assert.equal(made.calls.filter(c => c[0] === 'arc').length, 900);
  assert.equal(made.calls.filter(c => c[0] === 'fillRect').length, 1);
  assert.equal(made.calls.filter(c => c[0] === 'fill').length, 900);
  assert.equal(tex.wrapS, tex.wrapT);
});

test('window texture draws both 64x96 canvases and a correlated emissive map', () => {
  const h = makeTextures();
  const result = withRandom([0.9, 0.5], () => h.kit.makeWindowTexture(0xDDD5C5, 0.6, 3, 'stone', 7));
  assert.deepEqual(h.created, ['canvas', 'canvas']);
  assert.equal(h.canvases[0].canvas.width, 64);
  assert.equal(h.canvases[0].canvas.height, 96);
  assert.equal(h.canvases[1].canvas.width, 64);
  assert.equal(h.canvases[1].canvas.height, 96);
  assert.deepEqual(h.facadeDraws, [[h.canvases[0].ctx, 96, 'stone', 0xDDD5C5, 7]]);
  assert.deepEqual(h.canvases[1].calls[0], ['fillRect', 0, 0, 64, 96]);
  assert.equal(h.canvases[1].fills[0].style, '#000000');
  assert.deepEqual(Object.keys(result).sort(), ['emissiveMap', 'map']);
  assert.equal(result.map.wrapS, h.THREE.RepeatWrapping);
  assert.equal(result.map.wrapT, h.THREE.RepeatWrapping);
  assert.equal(result.emissiveMap.wrapS, h.THREE.RepeatWrapping);
  assert.equal(result.emissiveMap.wrapT, h.THREE.RepeatWrapping);
  assert.equal(result.map.image, h.canvases[0].canvas);
  assert.equal(result.emissiveMap.image, h.canvases[1].canvas);
});

test('window texture keeps the exact per-cell random order and lights only lit cells', () => {
  const h = makeTextures();
  // cols=1, rows=5: five on/off draws; values below make every cell "on".
  withRandom([0.01, 0.5], () => h.kit.makeWindowTexture(0xffffff, 1, 1));
  assert.equal(h.canvases[0].calls.filter(c => c[0] === 'fillRect').length, 5);
  assert.equal(h.canvases[1].calls.filter(c => c[0] === 'fillRect').length, 6); // black background + 5 lit cells
  assert.match(h.canvases[0].ctx.fillStyle, /^rgb\(255,/);
  assert.match(h.canvases[1].ctx.fillStyle, /^rgb\(255,/);
});

test('missing injected dependencies fail clearly at call time', () => {
  const bare = createCityTextures({});
  assert.throws(() => bare.makeSurfaceNoiseTexture(0), TypeError);
  const noFacade = createCityTextures({
    THREE: { CanvasTexture: class {}, RepeatWrapping: 1 },
    createElement: () => makeCanvas().canvas,
  });
  assert.throws(() => noFacade.makeWindowTexture(0, 0.5), TypeError);
});
