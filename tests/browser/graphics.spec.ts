import { test, expect } from '@playwright/test';
import { SAVE_KEY, serialize } from '../../src/engine';
import { developedCity, unitShowcase } from '../visual-fixtures';

test('loads local artwork, supports cinematic close-ups, and returns to working game controls', async ({
  page,
}, testInfo) => {
  test.setTimeout(60000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  const canvas = page.locator('#world canvas');
  await expect(canvas).toHaveAttribute('data-art-status', 'ready', { timeout: 45000 });
  expect(Number(await canvas.getAttribute('data-draw-calls'))).toBeLessThan(250);
  expect(Number(await canvas.getAttribute('data-triangles'))).toBeGreaterThan(100000);
  const capture = await page.screenshot({ path: testInfo.outputPath('landscape.png') });
  expect(capture.length).toBeGreaterThan(100_000);
  await expect(page.getByRole('button', { name: 'Toggle hex grid', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await page.getByRole('button', { name: 'Toggle cinematic view' }).click();
  await expect(page.locator('#header')).toBeHidden();
  await expect(canvas).toHaveAttribute('data-render-size', '1440x960');
  const box = await canvas.boundingBox();
  expect(box?.y).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#header')).toBeVisible();
  await page.locator('[data-action="end-turn"]').click();
  await expect(page.locator('.date')).toContainText('TURN 2');
  expect(errors).toEqual([]);
});

for (const [name, civ] of [
  ['roman', 'aurelia'],
  ['han', 'verdant'],
  ['desert', 'saffron'],
]) {
  test(`renders a developed ${name} city with loaded architecture and no asset errors`, async ({
    page,
  }, testInfo) => {
    test.setTimeout(60000);
    const failures: string[] = [];
    page.on('requestfailed', (r) => failures.push(r.url()));
    page.on('pageerror', (e) => failures.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' || /Context Lost|CONTEXT_LOST/.test(m.text()))
        failures.push(m.text());
    });
    await page.addInitScript(({ key, data }) => localStorage.setItem(key, data), {
      key: SAVE_KEY,
      data: serialize(developedCity(civ)),
    });
    await page.goto('/');
    await expect(page.locator('#world canvas')).toHaveAttribute('data-art-status', 'ready', {
      timeout: 45000,
    });
    await page.locator('.map-tools [data-action="home"]').click();
    for (let i = 0; i < 5; i++)
      await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.getByRole('button', { name: 'Toggle cinematic view' }).click();
    await expect(page.locator('#world canvas')).toHaveAttribute('data-render-size', '1440x960');
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    const capture = await page.screenshot({ path: testInfo.outputPath(`${name}-city.png`) });
    // A cleared canvas compresses to only a few KB; require the textured scene to be present.
    expect(capture.length, 'The city capture must contain a rendered landscape').toBeGreaterThan(
      100_000,
    );
    expect(failures).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator('#inspector')).toContainText('14');
  });
}

test('distinct military and merchant models render in playable formations', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(r.url()));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), {
    key: SAVE_KEY,
    save: serialize(unitShowcase()),
  });
  await page.goto('/');
  const canvas = page.locator('#world canvas');
  await expect(canvas).toHaveAttribute('data-art-status', 'ready', { timeout: 45000 });
  const models = JSON.parse((await canvas.getAttribute('data-unit-models'))!);
  expect(Object.keys(models).sort()).toEqual(
    [
      'archer',
      'catapult',
      'cavalry',
      'commander',
      'galley',
      'merchant-cart',
      'sailing-warship',
      'scout',
      'transport',
    ].sort(),
  );
  await page.getByRole('button', { name: 'Your Archer', exact: true }).click();
  await expect(page.locator('#inspector')).toContainText('Archer');
  await page.keyboard.press('n');
  await expect(page.locator('#inspector')).toContainText('Cavalry');
  for (let i = 0; i < 7; i++)
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.getByRole('button', { name: 'Toggle cinematic view' }).click();
  await expect(canvas).toHaveAttribute('data-render-size', '1440x960');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const capture = await page.screenshot({ path: testInfo.outputPath('cavalry-formation.png') });
  expect(capture.length).toBeGreaterThan(100_000);
  expect(errors).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(page.locator('#inspector')).toContainText('Cavalry');
  expect(await page.locator('.move-target:visible').count()).toBeGreaterThan(0);
  for (let i = 0; i < 6; i++) await page.keyboard.press('n');
  await expect(page.locator('#inspector')).toContainText('Frigate');
  await page.getByRole('button', { name: 'Toggle cinematic view' }).click();
  await expect(canvas).toHaveAttribute('data-render-size', '1440x960');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const ship = await page.screenshot({ path: testInfo.outputPath('sailing-warship.png') });
  expect(ship.length).toBeGreaterThan(100_000);
  await page.keyboard.press('Escape');
  await expect(page.locator('#inspector')).toContainText('Frigate');
  expect(await page.locator('.move-target:visible').count()).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
