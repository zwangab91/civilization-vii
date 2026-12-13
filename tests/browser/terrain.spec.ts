import { test, expect } from '@playwright/test';
import * as THREE from 'three';
import { SAVE_KEY, serialize, tileAt } from '../../src/engine';
import { coordinates, visibleHeight, nearestTile } from '../../src/rendering/surface';
import { terrainShowcase, unitShowcase } from '../visual-fixtures';

test('coastal relief renders, mountain clicks follow its surface, and play resumes', async ({
  page,
}, testInfo) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = terrainShowcase(),
    errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(r.url()));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), {
    key: SAVE_KEY,
    save: serialize(state),
  });
  await page.goto('/');
  const canvas = page.locator('#world canvas');
  await expect(canvas).toHaveAttribute('data-art-status', 'ready', { timeout: 60000 });
  await expect(canvas).toHaveAttribute('data-terrain-surface', 'relief-v2');
  expect(Number(await canvas.getAttribute('data-water-triangles'))).toBeGreaterThan(1000);
  await page.locator('.map-tools [data-action="home"]').click();
  for (let i = 0; i < 3; i++)
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.keyboard.press('F10');
  await expect(canvas).toHaveAttribute('data-render-size', '1440x960');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const capture = await page.screenshot({ path: testInfo.outputPath('coastal-relief.png') });
  await testInfo.attach('terrain-render-metrics', {
    body: JSON.stringify(
      await canvas.evaluate((e) => ({
        drawCalls: e.dataset.drawCalls,
        triangles: e.dataset.triangles,
        waterTriangles: e.dataset.waterTriangles,
        viewport: e.dataset.renderSize,
      })),
    ),
    contentType: 'application/json',
  });
  expect(capture.length).toBeGreaterThan(100_000);
  await expect(canvas).toHaveAttribute('data-water-phase', '0.000');

  // Project a known mountain summit independently, then use an actual canvas pointer event.
  const city = state.tiles[state.cities[0].tile],
    origin = coordinates(city);
  const mountain = tileAt(state, city.q, city.r - 4)!;
  expect(mountain.terrain).toBe('mountain');
  const p = coordinates(mountain),
    camera = new THREE.OrthographicCamera(-18, 18, 12, -12, 0.1, 150);
  camera.position.set(origin.x + 6, 22, origin.z + 21);
  camera.lookAt(origin.x, 0, origin.z);
  camera.zoom = 1.22 ** 3;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const target = new THREE.Vector3(p.x, visibleHeight(state, p.x, p.z), p.z).project(camera);
  const oldRay = new THREE.Raycaster();
  oldRay.setFromCamera(new THREE.Vector2(target.x, target.y), camera);
  const flatHit = oldRay.ray.intersectPlane(
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.16),
    new THREE.Vector3(),
  )!;
  expect(nearestTile(state, flatHit.x, flatHit.z)?.terrain).not.toBe('mountain');
  await page.mouse.click((target.x + 1) * 720, (1 - target.y) * 480);
  await page.keyboard.press('Escape');
  await expect(page.locator('#inspector h2')).toHaveText('Mountains');
  await page.getByRole('button', { name: 'Your Scout', exact: true }).click();
  const move = page.locator('.move-target:visible').first();
  const destination = Number(await move.getAttribute('data-id'));
  await move.click();
  const save = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY);
  expect(save.units.find((u: { kind: string }) => u.kind === 'scout').tile).toBe(destination);
  expect(errors).toEqual([]);
});

test('water animates without advancing the saved campaign', async ({ page }) => {
  test.setTimeout(90000);
  const state = unitShowcase(),
    errors: string[] = [];
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), {
    key: SAVE_KEY,
    save: serialize(state),
  });
  await page.goto('/');
  const canvas = page.locator('#world canvas');
  await expect(canvas).toHaveAttribute('data-art-status', 'ready', { timeout: 60000 });
  await page.getByRole('button', { name: 'Your Galley', exact: true }).click();
  for (let i = 0; i < 4; i++)
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.keyboard.press('F10');
  await expect(canvas).toHaveAttribute('data-render-size', '1440x960');
  const phase = Number(await canvas.getAttribute('data-water-phase'));
  const before = await canvas.screenshot();
  await page.waitForFunction(
    (phase) =>
      Number((document.querySelector('#world canvas') as HTMLElement)?.dataset.waterPhase) >
      phase + 0.6,
    phase,
  );
  const after = await canvas.screenshot();
  expect(after.equals(before)).toBe(false);
  const save = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY);
  expect(save.turn).toBe(state.turn);
  expect(save.units).toEqual(state.units);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(canvas).toHaveAttribute('data-water-phase', '0.000');
  const still = await canvas.screenshot();
  await page.waitForTimeout(350);
  expect((await canvas.screenshot()).equals(still)).toBe(true);
  expect(errors).toEqual([]);
});
