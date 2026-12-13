import { test, expect, type Page } from '@playwright/test';
import {
  newGame,
  SAVE_KEY,
  serialize,
  type GameState,
  addUnit,
  canSettle,
  settle,
  growthSites,
  placeBuilding,
  transitionAge,
} from '../../src/engine';

async function start(page: Page, s: GameState) {
  await page.addInitScript(
    ({ key, save }) => {
      if (!sessionStorage.getItem('campaign-test-initialized')) {
        localStorage.setItem(key, save);
        sessionStorage.setItem('campaign-test-initialized', 'yes');
      }
    },
    { key: SAVE_KEY, save: serialize(s) },
  );
  await page.goto('/');
  await expect(page.locator('#world canvas')).toBeVisible();
}
async function readSave(page: Page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    SAVE_KEY,
  ) as Promise<GameState>;
}

test('growth and building placement act on selected map hexes and survive reload', async ({
  page,
}) => {
  const s = newGame(),
    c = s.cities[0];
  c.population++;
  c.pendingGrowth++;
  s.players[0].gold = 1000;
  const target = growthSites(s, c).find((t) => t.terrain === 'grassland')!;
  await start(page, s);
  await page.locator('#inspector [data-action=develop]').click();
  await expect(page.locator('#placement-banner')).toContainText('Choose a rural expansion');
  await page.locator(`.development-target[data-id="${target.id}"]`).click();
  expect((await readSave(page)).tiles[target.id].district).toBe('rural');
  await page.locator('.production-card').click();
  await page.locator('[data-purchase=monument]').click();
  await expect(page.locator('#placement-banner')).toContainText('Place Monument');
  await page.locator(`.development-target[data-id="${target.id}"]`).click();
  const result = await readSave(page);
  expect(result.tiles[target.id].district).toBe('urban');
  expect(result.tiles[target.id].buildings).toContain('monument');
  expect(result.players[0].gold).toBe(880);
  await page.reload();
  await page.getByRole('button', { name: 'Manage', exact: true }).click();
  await expect(page.locator('.district-list')).toContainText('Monument');
  await page.screenshot({ path: '/tmp/empires-artifacts/settlement.png' });
});

test('resources and social policies update the saved economy', async ({ page }) => {
  const s = newGame(),
    c = s.cities[0];
  s.players[0].civics = ['chiefdom'];
  s.players[0].civic = null;
  const resource = s.tiles.find((t) => t.settlementId === c.id && t.district === 'rural')!;
  resource.resource = 'iron';
  await start(page, s);
  await page.getByRole('button', { name: 'Resource allocation', exact: true }).click();
  await page.locator(`[data-resource="${resource.id}"]`).selectOption(String(c.id));
  expect((await readSave(page)).players[0].resourceAssignments[resource.id]).toBe(c.id);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Civics and government', exact: true }).click();
  await page.locator('[data-action=policies]').click();
  await page.getByLabel('Policy slot 1', { exact: true }).selectOption('tradition');
  expect((await readSave(page)).players[0].policies[0]).toBe('tradition');
  await page.keyboard.press('Escape');
  await page.keyboard.press('c');
  await page.locator('[data-civic=citizenship]').click();
  expect((await readSave(page)).players[0].civic).toBe('citizenship');
});

test('town specialization, purchase and promotion are available in management', async ({
  page,
}) => {
  const s = newGame(),
    settler = addUnit(s, 0, 'settler', s.cities[0].tile);
  s.tiles.find((t) => {
    settler.tile = t.id;
    return canSettle(s, settler);
  });
  settle(s, settler.id);
  const town = s.cities.at(-1)!;
  town.population = 4;
  s.players[0].gold = 1500;
  await start(page, s);
  await page.getByRole('button', { name: 'Settlements', exact: true }).click();
  await page.locator(`.empire-settlement[data-id="${town.id}"]`).click();
  await page.getByRole('button', { name: 'Manage', exact: true }).click();
  await page.locator('[data-focus=farming]').click();
  expect((await readSave(page)).cities.find((c) => c.id === town.id)!.focus).toBe('farming');
  await page.getByRole('button', { name: 'Build & purchase', exact: true }).click();
  await expect(page.locator('[data-action=choose-production]')).toHaveCount(0);
  await page.locator('[data-purchase=monument]').click();
  await page.locator(`.development-target[data-id="${town.tile}"]`).click();
  await page.getByRole('button', { name: 'Manage', exact: true }).click();
  await page.locator('[data-action=promote-town]').click();
  expect((await readSave(page)).cities.find((c) => c.id === town.id)!.kind).toBe('city');
  await expect(page.locator('.dialog')).toContainText('CITY MANAGEMENT');
});

test('age transition chooses a civilization and spends earned legacy points', async ({ page }) => {
  const s = newGame(123, { leaderId: 'elara', civilization: 'verdant' });
  s.players[0].legacyPoints = 3;
  s.ageTurn = 65;
  s.ageProgress = 100;
  s.transition = { from: 0, to: 1 };
  await start(page, s);
  await expect(page.getByRole('heading', { name: 'The Exploration Age awaits' })).toBeVisible();
  await page.locator('input[name=next-civilization][value=celestial]').check();
  await page.locator('input[name=legacy-bonus][value=science]').check();
  await page.getByRole('button', { name: 'Begin Exploration Age', exact: true }).click();
  const result = await readSave(page);
  expect(result.age).toBe(1);
  expect(result.players[0].leaderId).toBe('elara');
  expect(result.players[0].civilization).toBe('celestial');
  expect(result.players[0].legacyBonuses).toContain('science');
  await expect(page.locator('.age-label')).toContainText('Exploration');
  await page.getByRole('button', { name: 'Ages and legacies', exact: true }).click();
  await expect(page.locator('.history-entry')).toContainText('Antiquity');
  await page.screenshot({ path: '/tmp/empires-artifacts/campaign.png' });
});

test('new-campaign leader and civilization choices change the actual game', async ({ page }) => {
  await start(page, newGame());
  await page.getByRole('button', { name: 'Game menu' }).click();
  await page.getByRole('button', { name: 'Begin a new world' }).click();
  await page.locator('input[name=leader][value=nasir]').check();
  await page.locator('input[name=civilization][value=saffron]').check();
  await page.getByRole('button', { name: 'Write a new history' }).click();
  const result = await readSave(page);
  expect(result.players[0].leaderId).toBe('nasir');
  expect(result.players[0].civilization).toBe('saffron');
  await expect(page.locator('.empire-card')).toContainText('Nasir');
});

test('compact screen keeps management and policy dialogs usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const s = newGame();
  s.players[0].civics = ['chiefdom'];
  s.players[0].civic = null;
  await start(page, s);
  await page.getByRole('button', { name: 'Civics and government', exact: true }).click();
  await page.locator('[data-action=policies]').click();
  await page.getByLabel('Policy slot 2', { exact: true }).selectOption('surveyors');
  expect((await readSave(page)).players[0].policies[1]).toBe('surveyors');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ages and legacies', exact: true }).click();
  await expect(page.locator('.legacy-paths')).toContainText('Scientific legacy');
  await page.screenshot({ path: '/tmp/empires-artifacts/mobile-campaign.png' });
});
