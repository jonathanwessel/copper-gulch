// Builds rise (PLAN.md M7, Juice and extras part 1): a first build climbs in a scaffold that comes down, a new tier pops,
// a plain level only puffs dust, a foreman's buy shows nothing, and every effect ends back at the building's own size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RISE, riseMark, riseKind, riseAt } from '../src/render/rise-plan.js';
import { newGame } from '../src/core/setup.js';
import { build } from '../src/core/economy.js';
import { foremenWork } from '../src/core/foremen.js';

test('a build event asks for the right effect, and a foreman stays quiet', () => {
  assert.equal(riseMark(1), 'new');
  assert.equal(riseMark(2), 'level');
  assert.equal(riseMark(1, 'foreman'), 'quiet');
  assert.equal(riseMark(5, 'foreman'), 'quiet');
  assert.equal(riseKind('new', true), 'new');
  assert.equal(riseKind('level', true), 'pop', 'a new tier pops');
  assert.equal(riseKind('level', false), 'dust', 'a plain level puffs');
  assert.equal(riseKind('quiet', true), null);
  assert.equal(riseKind(undefined, true), null, 'a plot opened with no build shows nothing');
});

test('a first build climbs in its scaffold, the scaffold comes down, and it ends at its own size', () => {
  const a = riseAt('new', 0);
  assert.ok(a.scaf && a.y < .1 && !a.done, 'starts low in its scaffold');
  let last = 0;
  for (let t = 0; t < RISE.scaf; t += .05) { const s = riseAt('new', t); assert.ok(s.scaf && s.y >= last); last = s.y; }
  const after = riseAt('new', RISE.scaf + .01);
  assert.ok(!after.scaf && after.y >= 1, 'the scaffold is down and the building settles');
  const end = riseAt('new', RISE.t);
  assert.deepEqual(end, { xz: 1, y: 1, scaf: false, done: true });
  assert.ok(RISE.t < 1.5, 'over in a moment');
});

test('a new tier pops and ends at its own size', () => {
  const mid = riseAt('pop', RISE.pop / 2);
  assert.ok(mid.xz > 1.1 && !mid.scaf && !mid.done);
  assert.deepEqual(riseAt('pop', RISE.pop), { xz: 1, y: 1, scaf: false, done: true });
});

test('the build event says when a foreman bought it', () => {
  const g = newGame('rise1', 'gulch'), town = g.town, seen = [];
  g.bus.on('build', e => seen.push(e));
  town.coins = 1e9; for (const k of Object.keys(town.goods || {})) town.goods[k] = 1e6;
  const id = Object.keys(town.def.board.plots).find(p => build(g, town, p));
  assert.ok(id, 'something was built');
  assert.equal(seen[0].by, undefined, "the player's own buy");
  assert.ok(build(g, town, id, 'foreman'));
  assert.equal(seen[1].by, 'foreman');
  assert.equal(riseMark(seen[1].level, seen[1].by), 'quiet');
});

test("a foreman's own buys say so, so the board shows nothing for them", () => {
  const g = newGame('rise2', 'gulch'), town = g.town, seen = [];
  town.coins = 1e12; for (const k of Object.keys(town.goods || {})) town.goods[k] = 1e6;
  for (let i = 0; i < 12; i++) for (const id of Object.keys(town.def.board.plots)) build(g, town, id);
  for (const id of Object.keys(town.def.board.plots)) if (town.level(id) >= 10) town.foremen[id] = true;
  g.bus.on('build', e => seen.push(e));
  for (let i = 0; i < 20; i++) foremenWork(g, town);
  assert.ok(seen.length > 0, 'the foremen bought something');
  assert.ok(seen.every(e => e.by === 'foreman'), JSON.stringify(seen.find(e => e.by !== 'foreman')));
});
