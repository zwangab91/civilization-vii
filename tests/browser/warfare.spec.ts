import { test, expect, type Page } from '@playwright/test';
import {
  newGame,
  addUnit,
  distance,
  tileAt,
  serialize,
  SAVE_KEY,
  type GameState,
} from '../../src/engine';

function battlefield() {
  const s = newGame();
  s.units = [];
  const center = s.tiles[s.cities[0].tile];
  for (const t of s.tiles)
    if (distance(t, center) <= 4) {
      t.terrain = 'grassland';
      t.revealed = true;
    }
  s.relations[0].met = true;
  s.relations[0].status = 'war';
  const tile = (q: number, r: number) => tileAt(s, center.q + q, center.r + r)!;
  return { s, tile };
}
async function start(page: Page, s: GameState) {
  await page.addInitScript(
    ({ key, save }) => {
      if (!sessionStorage.getItem('battle-initialized')) {
        localStorage.setItem(key, save);
        sessionStorage.setItem('battle-initialized', 'true');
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

test('ranged map targets show predicted damage and fire without retaliation', async ({ page }) => {
  const { s, tile } = battlefield(),
    archer = addUnit(s, 0, 'archer', tile(1, 0).id),
    enemy = addUnit(s, 1, 'warrior', tile(3, 0).id);
  await start(page, s);
  await page.getByRole('button', { name: 'Your Archer', exact: true }).click();
  await expect(page.locator('#inspector')).toContainText('2 range');
  const target = page.locator(`.ranged-target[data-id="${enemy.tile}"]`);
  await target.hover();
  await expect(page.locator('#tile-tooltip')).toContainText('Ranged attack');
  await expect(page.locator('#tile-tooltip')).toContainText('0 damage received');
  await target.click();
  const result = await saved(page);
  expect(result.units.find((u) => u.id === enemy.id)!.hp).toBeLessThan(100);
  expect(result.units.find((u) => u.id === archer.id)!.hp).toBe(100);
  expect(result.units.find((u) => u.id === archer.id)!.moves).toBe(0);
  await expect(page.locator('.ranged-target')).toHaveCount(0);
});

test('commanders pack, save, promote and deploy an army from the map', async ({ page }) => {
  const { s, tile } = battlefield(),
    commander = addUnit(s, 0, 'commander', tile(1, 0).id),
    warrior = addUnit(s, 0, 'warrior', tile(2, 0).id);
  commander.experience = 15;
  await start(page, s);
  await page.getByRole('button', { name: 'Your Army Commander', exact: true }).click();
  await page.locator('#inspector [data-action=army]').click();
  await page.locator(`[data-action=pack-army][data-unit="${warrior.id}"]`).click();
  expect((await saved(page)).units.find((u) => u.id === warrior.id)!.commanderId).toBe(
    commander.id,
  );
  await page.locator('[data-promotion=tactics]').click();
  expect((await saved(page)).units.find((u) => u.id === commander.id)!.promotions).toContain(
    'tactics',
  );
  await page.screenshot({ path: '/tmp/empires-artifacts/army.png' });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Your Warrior', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Your Army Commander', exact: true }).click();
  await page.locator('#inspector [data-action=army]').click();
  await page.locator(`[data-action=deploy-army][data-unit="${warrior.id}"]`).click();
  await expect(page.locator('#placement-banner')).toContainText('Deploy your army');
  const destination = page.locator('.development-target').first(),
    id = Number(await destination.getAttribute('data-id'));
  await destination.click();
  const result = await saved(page),
    deployed = result.units.find((u) => u.id === warrior.id)!;
  expect(deployed.commanderId).toBeUndefined();
  expect(deployed.tile).toBe(id);
  expect(deployed.moves).toBe(0);
  await expect(page.locator('#inspector')).toContainText('Warrior');
});

test('coastal ship purchase creates a water unit with naval movement', async ({ page }) => {
  const { s, tile } = battlefield();
  s.players[0].gold = 1000;
  s.players[0].techs = ['pottery', 'sailing'];
  s.players[0].research = null;
  tile(1, 0).terrain = 'ocean';
  tile(2, 0).terrain = 'ocean';
  await start(page, s);
  await page.locator('.production-card').click();
  await page.locator('[data-purchase=galley]').click();
  expect(
    (await saved(page)).units.some(
      (u) => u.kind === 'galley' && s.tiles[u.tile].terrain === 'ocean',
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Your Galley', exact: true }).click();
  await page.locator(`.move-target[data-id="${tile(2, 0).id}"]`).click();
  expect((await saved(page)).units.find((u) => u.kind === 'galley')!.tile).toBe(tile(2, 0).id);
});
