import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { developedCity } from './visual-fixtures';
import { architecture } from '../src/rendering/settlements';

const root = resolve('public/assets/0ad');
const manifest = JSON.parse(readFileSync(resolve(root, 'manifest.json'), 'utf8'));
function assertOpaqueDataMap(path: string) {
  const bytes = readFileSync(resolve(root, path));
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const kind = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    assert.notEqual(kind, 'ALPH', `${path}: material data must not be treated as transparency`);
    if (kind === 'VP8X') assert.equal(bytes[offset + 8] & 0x10, 0, path);
    if (kind === 'VP8L') assert.equal(bytes.readUInt32LE(offset + 9) & (1 << 28), 0, path);
    offset += 8 + size + (size % 2);
  }
}
test('vendored art has a pinned license/provenance and valid geometry/texture bindings', () => {
  assert.equal(manifest.license, 'CC-BY-SA-3.0');
  assert.match(manifest.revision, /^[a-f0-9]{40}$/);
  assert.ok(manifest.sources.length > 150);
  for (const entry of manifest.sources) {
    assert.ok(entry.path.startsWith('binaries/data/mods/public/art/'));
    assert.match(entry.sha256, /^[a-f0-9]{64}$/);
  }
  let total = 0;
  for (const [id, entry] of Object.entries(manifest.models) as [string, any][]) {
    const bytes = readFileSync(resolve(root, entry.file));
    total += bytes.length;
    assert.equal(bytes.toString('utf8', 0, 4), 'glTF', id);
    assert.equal(bytes.readUInt32LE(8), bytes.length, id);
    const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
    assert.ok(entry.height > 0 && entry.height < 10, id);
    assert.ok(entry.triangles > 0 && entry.triangles < 100000, id);
    for (const accessor of json.accessors)
      if (accessor.min) {
        assert.ok([...accessor.min, ...accessor.max].every(Number.isFinite), id);
      }
    for (const node of json.nodes)
      for (const field of ['texture', 'normalTexture', 'aoTexture']) {
        const path = node.extras[field];
        if (path) assert.ok(existsSync(resolve(root, path)), `${id}: ${field}`);
        if (path && field !== 'texture') assertOpaqueDataMap(path);
      }
  }
  for (const path of Object.values(manifest.terrain) as string[])
    assert.ok(statSync(resolve(root, path)).size > 0);
  for (const [name, path] of Object.entries(manifest.terrain))
    if (name.endsWith('normal')) assertOpaqueDataMap(path as string);
  assert.ok(total < 25_000_000, `Model budget exceeded: ${total}`);
});
test('visual review cities remain valid saves and use distinct architectural families', () => {
  const worlds = ['aurelia', 'verdant', 'saffron'].map(developedCity);
  assert.deepEqual(
    worlds.map((s) => architecture(s.players[0])),
    ['roman', 'han', 'desert'],
  );
  for (const s of worlds) {
    assert.equal(s.cities[0].population, 14);
    assert.equal(s.cities[0].buildings.length, 6);
    assert.ok(
      s.tiles.filter((t) => t.settlementId === s.cities[0].id && t.district === 'urban').length >=
        5,
    );
  }
});
