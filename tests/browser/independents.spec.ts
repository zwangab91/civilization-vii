import { test, expect, type Page } from '@playwright/test';
import {
  newGame,
  addUnit,
  neighbors,
  reveal,
  distance,
  refreshSuzerainty,
  serialize,
  SAVE_KEY,
  type GameState,
} from '../../src/engine';

function encounter(index = 0) {
  const s = newGame(),
    power = s.independentPowers![index];
  s.units = [];
  for (const tile of s.tiles)
    if (distance(tile, s.tiles[power.tile]) <= 3) tile.terrain = 'grassland';
  reveal(s, s.tiles[power.tile], 3);
  s.players[0].influence = 400;
  s.players[0].gold = 1000;
  return { s, power, near: neighbors(s, s.tiles[power.tile]) };
}
async function start(page: Page, s: GameState) {
  await page.addInitScript(
    ({ key, save }) => {
      if (!sessionStorage.getItem('independents-initialized')) {
        localStorage.setItem(key, save);
        sessionStorage.setItem('independents-initialized', 'true');
      }
    },
    { key: SAVE_KEY, save: serialize(s) },
  );
  await page.goto('/');
  await expect(page.locator('#world canvas')).toBeVisible();
}
async function saved(page: Page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    SAVE_KEY,
  ) as Promise<GameState>;
}
async function openPower(page: Page, id: number) {
  await page.getByRole('button', { name: 'Independent powers', exact: true }).click();
  await page.locator(`.independent-card[data-id="${id}"]`).click();
}

test('discovered powers accept envoys and support, advance missions and persist on reload', async ({
  page,
}) => {
  const { s, power } = encounter();
  await start(page, s);
  await openPower(page, power.id);
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: power.name, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Incorporate settlement', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Send envoys · 20 influence', exact: true }).click();
  expect((await saved(page)).players[0].influence).toBe(380);
  await expect(page.locator('.standing-panel')).toContainText('10 turns remaining');
  await page.getByRole('button', { name: 'Offer support · 15 influence', exact: true }).click();
  expect((await saved(page)).independentPowers!.find((p) => p.id === power.id)!.standing[0]).toBe(
    20,
  );
  await page.keyboard.press('Escape');
  await page.locator('[data-action=end-turn]').click();
  await expect.poll(async () => (await saved(page)).turn).toBe(2);
  await page.reload();
  await openPower(page, power.id);
  await expect(
    page.getByRole('progressbar', { name: `Standing with ${power.name}` }),
  ).toHaveAttribute('aria-valuenow', '25');
  await expect(page.locator('.standing-panel')).toContainText('9 turns remaining');
  await page.screenshot({ path: '/tmp/empires-artifacts/independent.png', animations: 'disabled' });
});

test('suzerain can levy troops and incorporate an ally into a playable town', async ({ page }) => {
  const { s, power } = encounter();
  power.standing[0] = 200;
  refreshSuzerainty(s, power);
  power.suzerainTurns = 5;
  await start(page, s);
  await openPower(page, power.id);
  await expect(
    page.getByRole('button', { name: 'Send envoys · 20 influence', exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole('button', { name: 'Offer support · 15 influence', exact: true }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Levy troops', exact: true }).click();
  let result = await saved(page);
  expect(result.units.find((u) => u.levyOrigin === power.id)?.levyTurns).toBe(10);
  await expect(page.getByRole('button', { name: 'Levy troops', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Incorporate settlement', exact: true }).click();
  result = await saved(page);
  const town = result.cities.find((c) => c.tile === power.tile)!;
  expect(town.kind).toBe('town');
  expect(town.population).toBe(3);
  expect(town.owner).toBe(0);
  expect(result.independentPowers!.some((p) => p.id === power.id)).toBe(false);
  expect(result.players[0].gold).toBe(850);
  expect(result.players[0].influence).toBe(300);
  expect(result.units[0].levyTurns).toBeUndefined();
  await expect(page.getByRole('dialog')).toContainText(power.name);
  await page.reload();
  await page.getByRole('button', { name: 'Independent powers', exact: true }).click();
  await expect(page.locator(`.independent-card[data-id="${power.id}"]`)).toHaveCount(0);
});

test('map garrison targets accept ranged fire and melee dispersal', async ({ page }) => {
  const { s, power, near } = encounter(2);
  const archer = addUnit(s, 0, 'archer', near[0].id),
    warrior = addUnit(s, 0, 'warrior', near[1].id);
  power.hp = 5;
  await start(page, s);
  await page.keyboard.press('n');
  await expect(page.locator('#inspector')).toContainText('Archer');
  const target = page.locator(`[data-action=power-marker][data-id="${power.id}"]`);
  await target.hover();
  await expect(page.locator('#tile-tooltip')).toContainText('Ranged attack');
  await target.click();
  expect((await saved(page)).independentPowers!.find((p) => p.id === power.id)!.hp).toBe(1);
  await page.keyboard.press('n');
  await expect(page.locator('#inspector')).toContainText('Warrior');
  await target.click();
  const result = await saved(page);
  expect(result.independentPowers!.some((p) => p.id === power.id)).toBe(false);
  expect(result.units.find((u) => u.id === warrior.id)!.tile).toBe(power.tile);
  expect(result.units.find((u) => u.id === archer.id)!.hp).toBe(100);
  expect(result.players[0].gold).toBe(1060);
  await expect(target).toHaveCount(0);
});

test('hostilities reset standing and can be ended by a new envoy mission', async ({ page }) => {
  const { s, power } = encounter();
  power.standing[0] = 40;
  await start(page, s);
  await openPower(page, power.id);
  await page.getByRole('button', { name: 'Begin hostilities', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Begin hostilities?', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Begin hostilities', exact: true }).click();
  expect((await saved(page)).independentPowers!.find((p) => p.id === power.id)!.standing[0]).toBe(
    0,
  );
  await expect(page.locator('.independent-status')).toContainText('HOSTILE');
  await page.getByRole('button', { name: 'Send envoys · 20 influence', exact: true }).click();
  await expect(page.locator('.independent-status')).toContainText('AT PEACE');
});

test('mobile encounter controls fit the viewport and can focus a settlement on the map', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { s, power } = encounter();
  await start(page, s);
  await openPower(page, power.id);
  await page.getByRole('button', { name: 'Send envoys · 20 influence', exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.screenshot({
    path: '/tmp/empires-artifacts/mobile-independent.png',
    animations: 'disabled',
  });
  await page.getByRole('button', { name: 'View settlement', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#inspector')).toContainText(power.name);
  await page.locator(`[data-action=power-marker][data-id="${power.id}"]`).click();
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: power.name, exact: true }),
  ).toBeVisible();
});
