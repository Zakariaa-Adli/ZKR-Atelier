import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASSETS, createAssetManifest } from '../../js/asset-manifest.js';

test('asset descriptors are frozen and cover existing local assets', () => {
  assert.ok(Object.isFrozen(ASSETS));
  assert.deepEqual(Object.keys(ASSETS).sort(), ['glb_chair', 'glb_table', 'hdri', 'pbr']);
  assert.deepEqual(ASSETS.glb_chair.paths, ['assets/models/chair.glb']);
  assert.ok(ASSETS.pbr.paths.every(path => path.startsWith('assets/pbr/')));
  assert.ok(Object.isFrozen(ASSETS.glb_chair.paths));
});

test('on-demand loads are deduplicated and cached', async () => {
  const manifest = createAssetManifest();
  let calls = 0;
  let current = 'loading';
  manifest.register('glb_chair', {
    load: () => { calls++; current = 'ready'; return Promise.resolve('template'); },
    status: () => current,
  });
  const [first, second] = await Promise.all([manifest.load('glb_chair'), manifest.load('glb_chair')]);
  assert.equal(calls, 1);
  assert.equal(first, 'template');
  assert.equal(second, 'template');
  assert.equal(manifest.state('glb_chair').loaded, true);
  assert.equal(manifest.state('glb_chair').pending, false);
  await manifest.load('glb_chair');
  assert.equal(calls, 1, 'cached loads must not call the loader again');
  manifest.dispose();
});

test('failed loads keep the loader fallback status and are not cached as loaded', async () => {
  const manifest = createAssetManifest();
  let calls = 0;
  let current = 'loading';
  manifest.register('hdri', {
    load: () => { calls++; current = 'fallback'; throw new Error('network blocked'); },
    status: () => current,
  });
  const result = await manifest.load('hdri');
  assert.equal(result, null);
  assert.equal(calls, 1);
  assert.equal(manifest.status('hdri'), 'fallback');
  assert.equal(manifest.state('hdri').loaded, false);
  manifest.dispose();
});

test('pending or disabled-low status is not cached as loaded', async () => {
  const manifest = createAssetManifest();
  let calls = 0;
  let current = 'disabled-low';
  manifest.register('pbr', {
    load: () => { calls++; return current; },
    status: () => current,
  });
  await manifest.load('pbr');
  assert.equal(manifest.state('pbr').loaded, false);
  current = 'ready';
  await manifest.load('pbr');
  assert.equal(calls, 2);
  assert.equal(manifest.state('pbr').loaded, true);
  manifest.dispose();
});

test('disposal invalidates stale callbacks and blocks later loads', async () => {
  const manifest = createAssetManifest();
  let calls = 0;
  let release;
  let current = 'loading';
  manifest.register('glb_table', {
    load: () => {
      calls++;
      return new Promise(resolve => { release = () => { current = 'ready'; resolve('late'); }; });
    },
    status: () => current,
  });
  const pending = manifest.load('glb_table');
  await Promise.resolve(); // let the deferred loader start before disposing
  assert.equal(manifest.state('glb_table').pending, true);
  manifest.dispose();
  release();
  assert.equal(await pending, null, 'a disposed manifest must ignore late callbacks');
  assert.equal(manifest.disposed, true);
  assert.equal(await manifest.load('glb_table'), null);
  assert.equal(calls, 1);
  assert.equal(manifest.status('glb_table'), 'unregistered');
});
