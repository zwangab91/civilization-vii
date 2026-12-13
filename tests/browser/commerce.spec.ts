import { test, expect, type Page } from '@playwright/test';
import { newGame, addUnit, neighbors, serialize, SAVE_KEY, type GameState } from '../../src/engine';

async function start(page: Page, s: GameState) {
  await page.addInitScript(
    ({ key, save }) => {
      if (!sessionStorage.getItem('commerce-initialized')) {
        localStorage.setItem(key, save);
        sessionStorage.setItem('commerce-initialized', 'true');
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

test('diplomacy spends influence on agreements, support, sanctions and war support', async ({
  page,
}) => {
  const s = newGame();
  s.relations[0].met = true;
  s.players.forEach((p) => (p.influence = 150));
  await start(page, s);
  await page.getByRole('button', { name: 'Diplomacy', exact: true }).click();
  await page
    .locator('[data-action=propose-agreement][data-player="1"][data-kind=research]')
    .click();
  expect((await saved(page)).players[0].influence).toBe(130);
  await page.locator('[data-action=support-agreement][data-player="1"]').click();
  expect((await saved(page)).relations[0].agreements![0].supported).toBe(true);
  await page.locator('[data-action=influence-action][data-kind=sanction]').click();
  expect((await saved(page)).relations[0].sanctionsTurns).toBe(10);
  await page.getByRole('button', { name: 'Declare war', exact: true }).click();
  await page.getByRole('button', { name: 'Declare war', exact: true }).click();
  await page.locator('[data-action=influence-action][data-kind=war-support]').click();
  expect((await saved(page)).relations[0].warSupport).toBe(2);
  expect((await saved(page)).relations[0].agreements).toHaveLength(0);
});

test('incoming AI proposals can be declined without spending influence', async ({ page }) => {
  const s = newGame();
  s.relations[0].met = true;
  s.relations[0].offer = 'research';
  s.relations[0].offerTurn = 1;
  await start(page, s);
  await page.getByRole('button', { name: 'Diplomacy', exact: true }).click();
  await expect(page.locator('.diplomatic-offer')).toContainText('Research collaboration');
  await page.getByRole('button', { name: 'Decline', exact: true }).click();
  expect((await saved(page)).players[0].influence).toBe(25);
  expect((await saved(page)).relations[0].offer).toBeUndefined();
});

test('merchant routes import resources, render on the map, persist and cancel cleanly', async ({
  page,
}) => {
  const s = newGame();
  s.units = [];
  s.tiles.forEach((t) => {
    t.terrain = 'grassland';
    t.revealed = true;
  });
  s.relations.forEach((r) => (r.met = true));
  const from = s.cities[0],
    to = s.cities[1],
    merchant = addUnit(s, 0, 'merchant', neighbors(s, s.tiles[to.tile])[0].id);
  merchant.homeCityId = from.id;
  const resource = s.tiles.find((t) => t.settlementId === to.id && t.district === 'rural')!;
  resource.resource = 'iron';
  await start(page, s);
  await page.keyboard.press('n');
  await expect(page.locator('#inspector')).toContainText('Merchant');
  await page.getByRole('button', { name: 'Establish trade', exact: true }).click();
  await page.locator(`[data-action=establish-route][data-city="${to.id}"]`).click();
  let result = await saved(page);
  expect(result.tradeRoutes).toHaveLength(1);
  expect(result.units.some((u) => u.kind === 'merchant')).toBe(false);
  await expect(page.locator('.trade-route')).toContainText('Aurelia → Qamar');
  await page.getByRole('button', { name: 'Allocate imported resources', exact: true }).click();
  await page.locator(`[data-resource="${resource.id}"]`).selectOption(String(from.id));
  expect((await saved(page)).players[0].resourceAssignments[resource.id]).toBe(from.id);
  await page.reload();
  await page.getByRole('button', { name: 'Trade routes', exact: true }).click();
  await expect(page.locator('.trade-route')).toContainText('ACTIVE');
  await page.screenshot({ path: '/tmp/empires-artifacts/trade.png' });
  await page.getByRole('button', { name: 'End route', exact: true }).click();
  result = await saved(page);
  expect(result.tradeRoutes).toHaveLength(0);
  expect(result.players[0].resourceAssignments[resource.id]).toBeUndefined();
});

test('mobile diplomacy exposes influence and agreement controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const s = newGame();
  s.relations[0].met = true;
  s.players.forEach((p) => (p.influence = 100));
  await start(page, s);
  await page.getByRole('button', { name: 'Diplomacy', exact: true }).click();
  await page.locator('[data-action=propose-agreement][data-kind=culture]').click();
  await expect(page.locator('.agreement-list')).toContainText('15 turns remaining');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.screenshot({ path: '/tmp/empires-artifacts/mobile-diplomacy.png' });
});
