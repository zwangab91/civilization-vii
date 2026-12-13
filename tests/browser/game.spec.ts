import { test, expect, type Page } from '@playwright/test';
import {
  newGame,
  serialize,
  SAVE_KEY,
  addUnit,
  distance,
  neighbors,
  transitionAge,
  CULTURE_TARGET,
} from '../../src/engine';

async function start(page: Page) {
  await page.goto('/');
  await expect(page.locator('#world canvas')).toBeVisible();
  await expect(page.locator('.webgl-error')).toHaveCount(0);
}
async function readSave(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY);
}

test('renders the original world without runtime errors, with research and city production', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await start(page);
  await expect(page.getByRole('heading', { name: 'Aurelia', exact: true })).toBeVisible();
  await expect(page.locator('.date')).toContainText('TURN 1');
  await expect(page.locator('.research-card[data-action=research]')).toContainText('Pottery');
  await expect(page.locator('.production-card')).toContainText('Monument');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test('moves a scout through the map and restores the result after reloading', async ({ page }) => {
  await start(page);
  const initialTile = Number(
    await page.getByRole('button', { name: 'Your Scout', exact: true }).getAttribute('data-tile'),
  );
  await page.getByRole('button', { name: 'Your Scout', exact: true }).click();
  await expect(page.locator('#inspector')).toContainText('3/3 movement');
  const destination = page
    .locator('.move-target')
    .filter({ has: page.locator('svg') })
    .first();
  const destinationTile = Number(await destination.getAttribute('data-id'));
  await destination.click();
  const saved = await readSave(page);
  const scout = saved.units.find(
    (u: { owner: number; kind: string }) => u.owner === 0 && u.kind === 'scout',
  );
  expect(scout.tile).toBe(destinationTile);
  expect(scout.tile).not.toBe(initialTile);
  expect(scout.moves).toBeLessThan(3);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Your Scout', exact: true })).toHaveAttribute(
    'data-tile',
    String(destinationTile),
  );
});

test('changes production, completes a settler, chooses research, and advances turns', async ({
  page,
}) => {
  await start(page);
  await page.locator('.production-card').click();
  await expect(page.getByRole('heading', { name: 'Build your future' })).toBeVisible();
  await page.locator('[data-product="settler"]').click();
  await expect(page.locator('.production-card')).toContainText('Settler');
  for (let i = 0; i < 18; i++) {
    await page.locator('[data-action="end-turn"]').click();
    await expect(page.locator('.date')).toContainText(`TURN ${i + 2} /`);
    if (
      (await readSave(page)).units.some(
        (u: { owner: number; kind: string }) => u.owner === 0 && u.kind === 'settler',
      )
    )
      break;
  }
  const saved = await readSave(page);
  expect(
    saved.units.some((u: { owner: number; kind: string }) => u.owner === 0 && u.kind === 'settler'),
  ).toBe(true);
  expect(saved.players[0].techs).toContain('pottery');
  await page.locator('.research-card[data-action=research]').click();
  await page.locator('[data-tech="writing"]').click();
  await expect(page.locator('.research-card[data-action=research]')).toContainText('Writing');
  expect((await readSave(page)).players[0].research).toBe('writing');
});

test('diplomacy commits trade and confirms declarations of war', async ({ page }) => {
  const state = newGame();
  state.relations[0].met = true;
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), {
    key: SAVE_KEY,
    save: serialize(state),
  });
  await start(page);
  await page.getByRole('button', { name: 'Diplomacy', exact: true }).click();
  await page.getByRole('button', { name: 'Trade agreement · 30 gold' }).click();
  await expect(page.getByRole('button', { name: 'Trade active · 15 turns' })).toBeDisabled();
  expect((await readSave(page)).players[0].gold).toBe(50);
  await page.getByRole('button', { name: 'Declare war', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Declare war?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep the peace' }).click();
  expect((await readSave(page)).relations[0].status).toBe('peace');
  await page.getByRole('button', { name: 'Declare war', exact: true }).click();
  await page.getByRole('button', { name: 'Declare war', exact: true }).click();
  expect((await readSave(page)).relations[0].status).toBe('war');
});

test('exports, imports, and validates saved games without replacing a good game on error', async ({
  page,
}) => {
  await start(page);
  await page.locator('[data-action="end-turn"]').click();
  await expect(page.locator('.date')).toContainText('TURN 2');
  await page.getByRole('button', { name: 'Game menu' }).click();
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download save' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('empires-of-earth-turn-2.json');
  await page.locator('#import-file').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"version":99}'),
  });
  await expect(page.locator('#toast')).toContainText('not a compatible');
  expect((await readSave(page)).turn).toBe(2);
  const restored = newGame(1234);
  restored.turn = 12;
  await page.locator('#import-file').setInputFiles({
    name: 'world.json',
    mimeType: 'application/json',
    buffer: Buffer.from(serialize(restored)),
  });
  await expect(page.locator('.date')).toContainText('TURN 12');
  expect((await readSave(page)).seed).toBe(1234);
});

test('game menu starts a new seeded world and keyboard controls work', async ({ page }) => {
  await start(page);
  await page.keyboard.press('r');
  await expect(page.getByRole('dialog')).toHaveAttribute('aria-label', 'Research');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.keyboard.press('n');
  await expect(page.locator('#inspector')).toContainText('Scout');
  await page.getByRole('button', { name: 'Game menu' }).click();
  await page.getByRole('button', { name: 'Begin a new world' }).click();
  await page.getByLabel('World seed', { exact: true }).fill('45678');
  await page.getByRole('button', { name: 'Write a new history' }).click();
  expect((await readSave(page)).seed).toBe(45678);
  expect((await readSave(page)).turn).toBe(1);
  await page.getByRole('button', { name: 'Victory progress' }).click();
  await expect(page.getByRole('heading', { name: 'Paths to a lasting legacy' })).toBeVisible();
});

test('mobile interface fits the viewport and supports core controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('button', { name: 'Game menu' }).click();
  await page.getByRole('button', { name: 'How to play', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Great things start small.' })).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.locator('[data-action="end-turn"]').click();
  await expect(page.locator('.date')).toContainText('TURN 2');
  await page.screenshot({ path: '/tmp/empires-artifacts/mobile.png' });
});

test('a settler founds a second city through contextual controls', async ({ page }) => {
  const state = newGame();
  const location = state.tiles.find(
    (t) =>
      t.revealed &&
      t.owner === null &&
      ['grassland', 'plains'].includes(t.terrain) &&
      distance(t, state.tiles[state.cities[0].tile]) === 4 &&
      state.independentPowers!.every((p) => distance(t, state.tiles[p.tile]) >= 4) &&
      !state.units.some((u) => u.tile === t.id),
  )!;
  addUnit(state, 0, 'settler', location.id);
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), {
    key: SAVE_KEY,
    save: serialize(state),
  });
  await start(page);
  for (let i = 0; i < 3; i++) await page.keyboard.press('n');
  await expect(page.locator('#inspector')).toContainText('Settler');
  await page.getByRole('button', { name: 'Found town', exact: true }).click();
  await expect(page.locator('#inspector')).toContainText('Solara');
  const saved = await readSave(page);
  expect(saved.cities.filter((c: { owner: number }) => c.owner === 0)).toHaveLength(2);
  expect(
    saved.units.some((u: { owner: number; kind: string }) => u.owner === 0 && u.kind === 'settler'),
  ).toBe(false);
});

test('unit markers initiate battles and persist combat results', async ({ page }) => {
  const state = newGame();
  const warrior = state.units.find((u) => u.owner === 0 && u.kind === 'warrior')!;
  const tile = neighbors(state, state.tiles[warrior.tile]).find(
    (t) => !state.units.some((u) => u.tile === t.id) && !state.cities.some((c) => c.tile === t.id),
  )!;
  tile.terrain = 'grassland';
  tile.revealed = true;
  const enemy = addUnit(state, 1, 'warrior', tile.id);
  state.relations[0].met = true;
  state.relations[0].status = 'war';
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), {
    key: SAVE_KEY,
    save: serialize(state),
  });
  await start(page);
  await page.getByRole('button', { name: 'Your Warrior', exact: true }).click();
  await page.locator(`.map-unit[data-id="${enemy.id}"]`).click();
  const saved = await readSave(page);
  expect(saved.units.find((u: { id: number }) => u.id === enemy.id).hp).toBeLessThan(100);
  expect(saved.units.find((u: { id: number }) => u.id === warrior.id).moves).toBe(0);
});

test('a victory is announced and the finished world stops advancing', async ({ page }) => {
  const state = newGame();
  state.transition = { from: 0, to: 1 };
  transitionAge(state, 'mariner', null);
  state.transition = { from: 1, to: 2 };
  transitionAge(state, 'meridian', null);
  state.players[0].civics.push('nationalism', 'democracy', 'massmedia');
  state.players[0].civic = null;
  state.players[0].culture = CULTURE_TARGET - 1;
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), {
    key: SAVE_KEY,
    save: serialize(state),
  });
  await start(page);
  await page.locator('[data-action="end-turn"]').click();
  await expect(page.getByRole('heading', { name: 'Your legacy is written.' })).toBeVisible();
  expect((await readSave(page)).winner).toBe(0);
  await page.getByRole('button', { name: 'Close dialog', exact: true }).click();
  await page.locator('[data-action="end-turn"]').click();
  expect((await readSave(page)).turn).toBe(2);
  await expect(page.getByRole('heading', { name: 'Your legacy is written.' })).toBeVisible();
});
