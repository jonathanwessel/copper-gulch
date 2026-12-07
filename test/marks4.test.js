// Marks theme 4 (PLAN.md M6b): what the goal points at. A save's mark lies on the coins, never on Map while the step
// still waits on coins; the Capital's step names the button that builds it; a goal that counts tower levels says which
// level, so every tower can show whether it counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { goalNow, goalsOf } from '../src/core/goals.js';
import { foundCapital, claim } from '../src/core/capital.js';
import { foundCost } from '../src/core/tree.js';
import { goalTap } from '../tools/firstplay.js';
import { Rng } from '../src/core/rng.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { GOALS } from '../src/data/goals.js';
import { textIssues } from '../tools/audit.js';

const ridgeGame = seed => {
  const g = newGame(seed, 'gulch'), gu = g.town;
  gu.bestWave = 40; gu.coins = 1e7;
  assert.ok(foundTown(g, 'ridge'));
  g.go('ridge');
  return g;
};

test('the Capital\'s first building: a save marks the coins, and Map only once it can be bought (item 5)', () => {
  const g = ridgeGame('m4a'), r = g.town;
  for (const x of goalsOf('ridge')) g.shared.goals.done[x.id] = true;
  r.buildings.furnace = 3; r.bestWave = 40; r.coins = CAPITAL_DEF.found.coins;
  assert.ok(foundCapital(g)); g.step(.25);
  assert.ok(goalTap(g, r, new Rng('a')).run(), 'a contract is taken');
  const s = goalNow(g);
  assert.equal(s.id, 'next:institution');
  assert.ok(g.shared.purse.coins < foundCost(g), 'still short');
  assert.equal(s.text, 'Save coins for a building at the Capital');
  assert.deepEqual(s.at(), { el: '#coins' });
  const cp = g.shared.capital, a = cp.active, maker = g.towns[a.town];
  maker.goods[a.good] = (maker.goods[a.good] || 0) + a.need * 10;
  claim(g, maker); g.step(.25);
  r.coins = foundCost(g);
  const b = goalNow(g);
  assert.equal(b.id, 'next:institution');
  assert.equal(b.text, 'Tap Map, then add a building to the Capital');
  assert.deepEqual(b.at(), { el: '#mapBtn' });
  for (const t of [s.text, b.text]) assert.deepEqual(textIssues(t), [], t);
});

test('the Capital\'s step names the button that builds it (item 6)', () => {
  const g = ridgeGame('m4b'), r = g.town;
  for (const x of goalsOf('ridge')) g.shared.goals.done[x.id] = true;
  r.bestWave = CAPITAL_DEF.found.wave; r.coins = CAPITAL_DEF.found.coins * 2; g.step(.25);
  const s = goalNow(g);
  assert.equal(s.id, 'next:capital:go');
  assert.equal(s.text, 'Tap Map, tap the Capital, then tap Build the Capital');
  assert.deepEqual(textIssues(s.text), [], s.text);
});

test('every goal that counts tower levels names its level, and counts the towers at it (item 4)', () => {
  const lv = GOALS.filter(x => x.towerLv);
  assert.ok(lv.length >= 10);
  for (const x of lv) {
    assert.ok(Number.isInteger(x.lv) && x.lv >= 2, x.id + ' has no lv');
    const towers = [{ level: x.lv - 1 }, { level: x.lv }, { level: x.lv + 3 }];
    // the goal's own count (or done) sees the towers at lv and above, and not the one below
    const c = { towers, topLevel: () => Math.max(...towers.map(t => t.level)), pathed: () => false };
    if (x.count) assert.equal(x.count(c)[0], 2, x.id);
    if (/level \d+/.test(x.text)) assert.ok(x.text.includes('level ' + x.lv), x.id + ': its text names another level');
  }
});
