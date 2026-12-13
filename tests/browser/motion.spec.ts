import { test, expect as baseExpect, type Page } from '@playwright/test';
import {
  newGame,
  addUnit,
  tileAt,
  distance,
  serialize,
  SAVE_KEY,
  type GameState,
} from '../../src/engine';
import { coordinates } from '../../src/rendering/surface';

// A software-rendered frame can arrive after the default five-second assertion deadline.
// Presentation time stays fixed until it arrives; campaign assertions remain synchronous.
const expect = baseExpect.configure({ timeout: 15000 });

function field() {
  const state = newGame(73421),
    center = state.tiles[state.cities[0].tile];
  state.units = [];
  state.independentPowers = [];
  for (const tile of state.tiles) {
    delete tile.independentId;
    if (distance(tile, center) <= 7) {
      tile.terrain = 'grassland';
      tile.revealed = true;
    }
  }
  state.relations[0].met = true;
  state.relations[0].status = 'war';
  return { state, tile: (q: number, r: number) => tileAt(state, center.q + q, center.r + r)! };
}
async function start(page: Page, state: GameState) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('requestfailed', (r) => errors.push(r.url()));
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // Freeze only presentation time. Keep native RAF/performance timing and GPU backpressure.
  await page.addInitScript((time) => {
    Date.now = () => time;
  }, fixed);
  await page.addInitScript(
    ({ key, save }) => {
      if (!sessionStorage.getItem('motion-initialized')) {
        localStorage.setItem(key, save);
        sessionStorage.setItem('motion-initialized', '1');
      }
    },
    { key: SAVE_KEY, save: serialize(state) },
  );
  await page.goto('/');
  await expect(page.locator('#world canvas')).toHaveAttribute('data-art-status', 'ready', {
    timeout: 60000,
  });
  return errors;
}
const fixed = 1700000000000;
const frameAt = (page: Page, time: number) =>
  page.evaluate((value) => {
    Date.now = () => value;
  }, time);
const poses = async (page: Page) =>
  JSON.parse((await page.locator('#world canvas').getAttribute('data-motion-poses'))!);
const saved = async (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), SAVE_KEY) as Promise<GameState>;

test('a formation follows its route while the authoritative move saves immediately', async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const { state, tile } = field(),
    scout = addUnit(state, 0, 'scout', tile(1, 1).id),
    target = tile(3, 1);
  tile(2, 1).terrain = 'mountain';
  const origin = coordinates(tile(1, 1)),
    end = coordinates(target),
    errors = await start(page, state),
    canvas = page.locator('#world canvas');
  await page.keyboard.press('n');
  for (let i = 0; i < 4; i++)
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await frameAt(page, fixed);
  await page.locator(`.move-target[data-id="${target.id}"]`).click();
  const committed = await saved(page);
  expect(committed.units.find((u) => u.id === scout.id)!.tile).toBe(target.id);
  await expect(canvas).toHaveAttribute('data-animation-status', 'active');
  const first = (await poses(page))[scout.id];
  expect(first.x).toBeCloseTo(origin.x, 2);
  expect(first.z).toBeCloseTo(origin.z, 2);
  const marker = page.locator(`.map-unit[data-id="${scout.id}"]`),
    before = await marker.getAttribute('style');
  await page.keyboard.press('F10');
  await page.screenshot({ path: info.outputPath('movement-start.png') });
  await frameAt(page, fixed + 500);
  await expect
    .poll(async () => Number((await poses(page))[scout.id]?.progress ?? 0))
    .toBeGreaterThan(0.4);
  const middle = (await poses(page))[scout.id];
  expect(Math.hypot(middle.x - origin.x, middle.z - origin.z)).toBeGreaterThan(0.4);
  expect(Math.hypot(middle.x - end.x, middle.z - end.z)).toBeGreaterThan(0.4);
  expect(await marker.getAttribute('style')).not.toBe(before);
  await page.screenshot({ path: info.outputPath('movement-midpoint.png') });
  expect(await saved(page)).toEqual(committed);
  await frameAt(page, fixed + 2000);
  await expect(canvas).toHaveAttribute('data-animation-status', 'idle');
  await page.reload();
  await expect(canvas).toHaveAttribute('data-art-status', 'ready', { timeout: 60000 });
  await expect(canvas).toHaveAttribute('data-animation-status', 'idle');
  await expect(page.locator(`.map-unit[data-id="${scout.id}"]`)).toHaveAttribute(
    'data-tile',
    String(target.id),
  );
  expect(await saved(page)).toEqual(committed);
  expect(errors).toEqual([]);
});

test('ranged volleys and impacts render once while defeated units leave the campaign immediately', async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const { state, tile } = field(),
    archer = addUnit(state, 0, 'archer', tile(1, 1).id),
    enemy = addUnit(state, 1, 'warrior', tile(3, 1).id);
  enemy.hp = 20;
  const errors = await start(page, state),
    canvas = page.locator('#world canvas');
  await page.keyboard.press('n');
  for (let i = 0; i < 5; i++)
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await frameAt(page, fixed);
  await page.locator(`.ranged-target[data-id="${enemy.tile}"]`).click();
  const committed = await saved(page);
  expect(committed.units.some((u) => u.id === enemy.id)).toBe(false);
  expect(committed.units.find((u) => u.id === archer.id)!.moves).toBe(0);
  await page.keyboard.press('F10');
  await frameAt(page, fixed + 400);
  await expect(canvas).toHaveAttribute('data-projectiles', '1');
  await page.screenshot({ path: info.outputPath('volley-flight.png') });
  await frameAt(page, fixed + 850);
  await expect(canvas).toHaveAttribute('data-impacts', '1');
  const defender = (await poses(page))[enemy.id];
  expect(defender.scale).toBeGreaterThan(0);
  expect(defender.scale).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath('volley-impact.png') });
  expect(await saved(page)).toEqual(committed);
  await frameAt(page, fixed + 2000);
  await expect(canvas).toHaveAttribute('data-animation-status', 'idle');
  await expect(canvas).toHaveAttribute('data-projectiles', '0');
  await expect(canvas).toHaveAttribute('data-impacts', '0');
  expect(await poses(page)).toEqual({});
  expect(await saved(page)).toEqual(committed);
  expect(errors).toEqual([]);
});

test('changing reduced motion finishes presentation and subsequent moves stay immediate', async ({
  page,
}) => {
  test.setTimeout(90000);
  const { state, tile } = field(),
    scout = addUnit(state, 0, 'scout', tile(1, 1).id),
    errors = await start(page, state),
    canvas = page.locator('#world canvas');
  await page.keyboard.press('n');
  await frameAt(page, fixed);
  await page.locator(`.move-target[data-id="${tile(2, 1).id}"]`).click();
  await expect(canvas).toHaveAttribute('data-animation-status', 'active');
  const committed = await saved(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(canvas).toHaveAttribute('data-animation-status', 'idle');
  expect(await poses(page)).toEqual({});
  expect(await saved(page)).toEqual(committed);
  await page.locator(`.move-target[data-id="${tile(3, 1).id}"]`).click();
  await expect(canvas).toHaveAttribute('data-animation-status', 'idle');
  expect((await saved(page)).units.find((u) => u.id === scout.id)!.tile).toBe(tile(3, 1).id);
  expect(errors).toEqual([]);
});

test('melee occupation saves before contact and removes the defeated visual afterward', async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const { state, tile } = field(),
    warrior = addUnit(state, 0, 'warrior', tile(1, 1).id),
    enemy = addUnit(state, 1, 'warrior', tile(2, 1).id),
    origin = coordinates(tile(1, 1)),
    target = coordinates(tile(2, 1));
  enemy.hp = 1;
  const errors = await start(page, state),
    canvas = page.locator('#world canvas');
  await page.keyboard.press('n');
  for (let i = 0; i < 7; i++)
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.locator(`.move-target[data-id="${enemy.tile}"]`).click();
  const committed = await saved(page);
  expect(committed.units.find((u) => u.id === warrior.id)!.tile).toBe(enemy.tile);
  expect(committed.units.find((u) => u.id === warrior.id)!.hp).toBeLessThan(100);
  expect(committed.units.some((u) => u.id === enemy.id)).toBe(false);
  await expect(canvas).toHaveAttribute('data-animation-status', 'active');
  expect((await poses(page))[warrior.id].x).toBeCloseTo(origin.x, 2);
  await page.keyboard.press('F10');
  await frameAt(page, fixed + 650);
  await expect(canvas).toHaveAttribute('data-impacts', '1');
  await expect(canvas).toHaveAttribute('data-projectiles', '0');
  const contact = await poses(page);
  expect(contact[warrior.id].x).toBeGreaterThan(origin.x);
  expect(contact[warrior.id].x).toBeLessThan(target.x);
  expect(contact[enemy.id].scale).toBeGreaterThan(0);
  expect(contact[enemy.id].scale).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath('melee-contact.png') });
  await frameAt(page, fixed + 2000);
  await expect(canvas).toHaveAttribute('data-animation-status', 'idle');
  await expect(canvas).toHaveAttribute('data-unit-models', JSON.stringify({ soldier: 1 }));
  expect(await saved(page)).toEqual(committed);
  expect(errors).toEqual([]);
});

test('coastal movement swaps the formation and transport while keeping both saves immediate', async ({
  page,
}, info) => {
  test.setTimeout(90000);
  const { state, tile } = field(),
    scout = addUnit(state, 0, 'scout', tile(1, 1).id),
    coast = tile(2, 1),
    land = tile(1, 1);
  state.players[0].techs.push('navigation');
  coast.terrain = 'ocean';
  const errors = await start(page, state),
    canvas = page.locator('#world canvas');
  await page.keyboard.press('n');
  for (let i = 0; i < 6; i++)
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.locator(`.move-target[data-id="${coast.id}"]`).click();
  const embarked = await saved(page);
  expect(embarked.units.find((u) => u.id === scout.id)!.tile).toBe(coast.id);
  await expect(canvas).toHaveAttribute('data-animation-status', 'active');
  expect((await poses(page))[scout.id].water).toBe(false);
  await frameAt(page, fixed + 350);
  await expect.poll(async () => (await poses(page))[scout.id]?.water).toBe(true);
  await page.keyboard.press('F10');
  await page.screenshot({ path: info.outputPath('embarking.png') });
  expect(await saved(page)).toEqual(embarked);
  await frameAt(page, fixed + 1000);
  await expect(canvas).toHaveAttribute('data-animation-status', 'idle');
  await expect(canvas).toHaveAttribute('data-unit-models', JSON.stringify({ transport: 1 }));
  await page.keyboard.press('Escape');
  await page.locator(`.move-target[data-id="${land.id}"]`).click();
  const landed = await saved(page);
  expect(landed.units.find((u) => u.id === scout.id)!.tile).toBe(land.id);
  expect(landed.units.find((u) => u.id === scout.id)!.moves).toBe(0);
  await expect(canvas).toHaveAttribute('data-animation-status', 'active');
  expect((await poses(page))[scout.id].water).toBe(true);
  await frameAt(page, fixed + 1400);
  await expect.poll(async () => (await poses(page))[scout.id]?.water).toBe(false);
  await frameAt(page, fixed + 2000);
  await expect(canvas).toHaveAttribute('data-animation-status', 'idle');
  await expect(canvas).toHaveAttribute('data-unit-models', JSON.stringify({ scout: 1 }));
  expect(await saved(page)).toEqual(landed);
  expect(errors).toEqual([]);
});
