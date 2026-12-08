import fs from 'node:fs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startServer } from './helpers/server.js';

const CHROME = process.env.CHROME_PATH
  || ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
let server, browser;

before(async () => {
  server = await startServer();
  browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
  });
});

after(async () => {
  await browser?.close();
  await server?.close();
});

async function withAgents(fn) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    try { localStorage.setItem('zkr-atelier-welcome-seen-v1', '1'); } catch (e) {}
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.goto(`${server.url}/app.html?debug&view=city`);
  await page.waitForFunction(() => !!window.__zkr?.cityAgents);
  try {
    await fn({ page, errors });
  } finally {
    await context.close();
  }
}

const readPositions = (page) => page.evaluate(() => {
  const zk = window.__zkr;
  const out = [];
  for (const [name, key] of [['cityTrafficAgents', 'vehicles'], ['cityPedestrianAgents', 'pedestrians']]) {
    const mesh = zk.cityAgents[key];
    const m = new zk.THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const x = m.elements[12], z = m.elements[14];
      out.push({
        name,
        x,
        z,
        inParcel: zk.pointInParcel(x, z, 0.5),
        inHero: name === 'cityTrafficAgents' && zk.pointInHeroAtelier(x, z, 0.5),
      });
    }
  }
  return out;
});

test('agents initialize as two instanced meshes with tier-appropriate counts', async () => {
  await withAgents(async ({ page, errors }) => {
    const info = await page.evaluate(() => {
      const zk = window.__zkr;
      return {
        name: zk.cityAgents.group.name,
        vehiclesName: zk.cityAgents.vehicles.name,
        pedestriansName: zk.cityAgents.pedestrians.name,
        vehicleInstanced: zk.cityAgents.vehicles.isInstancedMesh,
        pedestrianInstanced: zk.cityAgents.pedestrians.isInstancedMesh,
        stats: zk.cityAgents.getStats(),
        quality: zk.state.quality,
        expected: zk.cityAgentCounts[zk.state.quality],
        sceneGroups: zk.scene.getObjectsByProperty('name', 'cityAgents').length,
        routesAvoidParcel: zk.cityAgentRoutes.every(r => !zk.routeIntersectsParcel(r, 0.5)),
        vehicleRoutesAvoidAtelier: zk.cityAgentRoutes.filter(r => r.kind === 'vehicle')
          .every(r => !zk.routeIntersectsAtelierWithFootprint(r, 0.5)),
        vehicleRoutesOnRoads: zk.cityAgentRoutes.filter(r => r.kind === 'vehicle')
          .every(r => zk.vehicleRouteOnRoads(r)),
        roadsClearAtelier: !zk.roadsIntersectProtectedZone(),
        primaryArterials: zk.primaryArterials.length,
        bypassSegments: zk.bypassRoads.length,
        junctions: zk.cityRoads.filter(r => r.id.startsWith('junction-')).length,
        walk: zk.atelierWalk,
        atelierBuilding: zk.atelierBuilding,
      };
    });
    assert.equal(info.name, 'cityAgents');
    assert.equal(info.vehiclesName, 'cityTrafficAgents');
    assert.equal(info.pedestriansName, 'cityPedestrianAgents');
    assert.equal(info.vehicleInstanced, true);
    assert.equal(info.pedestrianInstanced, true);
    assert.equal(info.sceneGroups, 1);
    assert.equal(info.routesAvoidParcel, true);
    assert.equal(info.vehicleRoutesAvoidAtelier, true, 'vehicle routes must clear the rendered Atelier with footprint + margin');
    assert.equal(info.vehicleRoutesOnRoads, true, 'vehicles must stay on rendered road surfaces');
    assert.equal(info.roadsClearAtelier, true, 'rendered roads must not cross either Atelier protected zone');
    assert.equal(info.primaryArterials, 4);
    assert.equal(info.bypassSegments, 5);
    assert.equal(info.junctions, 4);
    assert.ok(info.walk.z >= 39 && info.walk.z <= 41, 'walk must serve the north entrance');
    assert.equal(info.atelierBuilding.x, -21.5);
    assert.equal(info.atelierBuilding.width, 6.7);
    assert.equal(info.stats.vehicles, info.expected.vehicles, 'counts must match the active quality tier');
    assert.equal(info.stats.pedestrians, info.expected.pedestrians);
    assert.deepEqual(errors, []);
  });
});

test('agents move along routes and never enter the Atelier parcel', async () => {
  await withAgents(async ({ page, errors }) => {
    const before = await readPositions(page);
    assert.ok(before.length > 0);
    assert.equal(before.some(p => p.inParcel || p.inHero), false);
    await page.waitForTimeout(600);
    const after = await readPositions(page);
    assert.equal(after.some(p => p.inParcel || p.inHero), false);
    const moved = before.some((p, i) => Math.hypot(after[i].x - p.x, after[i].z - p.z) > 0.01);
    assert.equal(moved, true, 'agents should move between samples');
    assert.deepEqual(errors, []);
  });
});

test('quality changes scale counts without duplicating meshes or leaking resources', async () => {
  await withAgents(async ({ page, errors }) => {
    const read = () => page.evaluate(() => ({
      stats: window.__zkr.cityAgents.getStats(),
      groups: window.__zkr.scene.getObjectsByProperty('name', 'cityAgents').length,
      geometries: window.__zkr.renderer.info.memory.geometries,
    }));
    const levels = {};
    for (const tier of ['low', 'medium', 'ultra', 'high', 'low', 'high']) {
      await page.evaluate(t => window.__zkr.ws.ctx.setQuality(t), tier);
      levels[tier] = await read();
    }
    assert.deepEqual([levels.low.stats.vehicles, levels.low.stats.pedestrians], [0, 0]);
    assert.ok(levels.medium.stats.vehicles > 0);
    assert.ok(levels.ultra.stats.vehicles > levels.high.stats.vehicles);
    for (const tier of Object.keys(levels)) assert.equal(levels[tier].groups, 1);
    assert.equal(levels.high.geometries, levels.low.geometries, 'quality changes must not allocate geometries');
    assert.deepEqual(errors, []);
  });
});

test('disposal is idempotent, removes the group and stops updates', async () => {
  await withAgents(async ({ page, errors }) => {
    const result = await page.evaluate(async () => {
      const zk = window.__zkr;
      const first = zk.cityAgents.getStats();
      zk.cityAgents.dispose();
      zk.cityAgents.update(1);
      zk.cityAgents.dispose();
      return {
        first,
        after: zk.cityAgents.getStats(),
        groups: zk.scene.getObjectsByProperty('name', 'cityAgents').length,
        parent: zk.cityAgents.group.parent,
      };
    });
    assert.equal(result.first.disposed, false);
    assert.equal(result.after.disposed, true);
    assert.equal(result.groups, 0);
    assert.equal(result.parent, null);
    assert.deepEqual(errors, []);
  });
});

test('modulated live movement keeps vehicle footprints on roads and outside the Atelier', async () => {
  await withAgents(async ({ page, errors }) => {
    const result = await page.evaluate(async () => {
      const z = window.__zkr;
      const mat = new z.THREE.Matrix4(), pos = new z.THREE.Vector3(), q = new z.THREE.Quaternion(), sc = new z.THREE.Vector3();
      const halfW = z.vehicleDims.width / 2, halfL = z.vehicleDims.length / 2;
      const inside = (x, zz, box, margin = 0) =>
        Math.abs(x - box.x) <= box.width / 2 + margin && Math.abs(zz - box.z) <= box.depth / 2 + margin;
      const protectedBoxes = [z.heroAtelier, z.heroCanopy, z.atelierBuilding, z.atelierWalk];
      let hits = 0, offroad = 0, samples = 0;
      const first = [], last = [];
      await new Promise(resolve => {
        let n = 0;
        function frame() {
          for (let i = 0; i < z.cityAgents.vehicles.count; i++) {
            z.cityAgents.vehicles.getMatrixAt(i, mat);
            mat.decompose(pos, q, sc);
            const sin = 2 * (q.w * q.y + q.x * q.z), cos = 1 - 2 * (q.y * q.y + q.z * q.z);
            if (n === 0) first[i] = { x: pos.x, z: pos.z };
            if (n === 29) last[i] = { x: pos.x, z: pos.z };
            for (const lx of [-halfW, halfW]) for (const lz of [-halfL, halfL]) {
              const x = pos.x + lx * cos + lz * sin;
              const zz = pos.z - lx * sin + lz * cos;
              for (const box of protectedBoxes) if (inside(x, zz, box)) hits++;
              if (!z.cityRoads.some(rd => inside(x, zz, rd, 1e-6))) offroad++;
            }
            samples++;
          }
          if (++n >= 30) resolve(); else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      return { hits, offroad, samples, moved: first.some((p, i) => last[i] && Math.hypot(last[i].x - p.x, last[i].z - p.z) > 0.01) };
    });
    assert.ok(result.samples > 0);
    assert.equal(result.hits, 0, 'no vehicle footprint may enter the Atelier protected zone');
    assert.equal(result.offroad, 0, 'no vehicle footprint may leave the rendered road network');
    assert.equal(result.moved, true, 'vehicles must still move with modulation active');
    assert.deepEqual(errors, []);
  });
});
