// The card-word theme (PLAN.md M6b, 2026-12-03): clarity fixes 8ax item 3, 8bb2 item 2, 8bd items 4-6 and 8be items
// 2-5 as one release. The old-waves row last in a damage breakdown, one short-of-goods line for a buy that names what
// brings each good, Ground Strike's hit in Damage and Sky Hunter's airship hit as a number, the Jammer's row with how
// often, and the fork tips that say only what to tap.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { towerStats, towerCost, OLD_LABEL, OLD_GROUND, shortfall } from '../src/core/defense.js';
import { explainTower } from '../src/core/explain.js';
import { addsShown } from '../src/ui/explain.js';
import { shortLines, SOON } from '../src/ui/short.js';
import { JAM_ROW } from '../src/ui/foe.js';
import { JAM, FOES } from '../src/data/foes.js';
import { GROUND } from '../src/data/towers.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { textIssues } from '../tools/audit.js';

const tower = (t, spot, kind, level, path = null, fork = null) => { t.towers = t.towers.filter(x => x.spot !== spot); const x = { spot, kind, level, path, fork, cd: 0, spent: 0, pulses: 0 }; t.towers.push(x); return x; };

test('the old-waves row is the last of a damage breakdown, so its amount is the whole 3 times (8ax item 3)', () => {
  const g = newGame('ob1', 'gulch'), t = g.town, x = tower(t, 0, 'crossbow', 8, 'a');
  t.mods.set('towerDmg', OLD_LABEL, { mul: OLD_GROUND.dmg });
  t.mods.set('towerDmg', 'Wanted Posters', { mul: 1.4 }); // a source named after the old row's, which sorts it below (mods.explain sorts by name)
  const ex = explainTower(t, x).dmg, last = ex.rows[ex.rows.length - 1];
  assert.ok(last.old, JSON.stringify(ex.rows.map(r => r.label)));
  const before = ex.value / OLD_GROUND.dmg, adds = addsShown(ex), shown = Number(adds[adds.length - 1].replace(/[^0-9.]/g, ''));
  assert.ok(Math.abs(ex.value - towerStats(t, x).dmg) < 1e-9, 'the total is the battle number');
  // the row adds twice what the rows above it come to, as shown (rounded like the card)
  assert.ok(Math.abs(shown - (OLD_GROUND.dmg - 1) * before) <= Math.max(1, before * .02), adds.join(' | ') + ' on ' + before);
});

test('Ground Strike\'s Damage is its hit, with its own row in the breakdown; Sky Hunter keeps the plain hit (8be item 3)', () => {
  const g = newGame('gs1', 'gulch'), t = g.town;
  const gs = tower(t, 0, 'tesla', 20, 'b', 'b'), sh = tower(t, 1, 'tesla', 20, 'b', 'a');
  const exG = explainTower(t, gs).dmg, exS = explainTower(t, sh).dmg, near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
  assert.ok(near(exG.value, towerStats(t, gs).dmg * GROUND.dmg));
  assert.ok(exG.rows.some(r => r.label === 'Ground Strike' && r.mul === GROUND.dmg), JSON.stringify(exG.rows));
  const product = exG.rows.reduce((v, r) => (r.base !== undefined ? r.base : v * r.mul), 1);
  assert.ok(near(product, exG.value), 'the rows multiply to the total');
  assert.ok(near(exS.value, towerStats(t, sh).dmg));
});

test('one short line for a buy: the build line only when nothing brings the good (8bd item 4, 8be item 2)', () => {
  const g = newGame('sl1', 'gulch'), t = g.town;
  for (const k of Object.keys(t.goods)) t.goods[k] = 0;
  const c = { coins: 0, goods: { timber: 50, ore: 50 } };
  // no Copper Mine: build it, one line
  t.buildings.mine = 0;
  let L = shortLines(g, t, c);
  // and the other good short after it, in one clause (fix 3j part 2 item 8: the line named one good of two)
  assert.equal(L.length, 1); assert.match(L[0], /^Build a Copper Mine to make copper ore[.] Enough timber in about \d+ (second|minute)s?[.]$/);
  // both makers built and slow: one line naming both goods, with the longest wait
  t.buildings.camp = 1; t.buildings.mine = 1;
  const sf = shortfall(t, c);
  L = shortLines(g, t, c);
  if (sf.every(s => s.seconds !== null && s.seconds >= SOON)) {
    assert.equal(L.length, 1);
    assert.match(L[0], /^Enough timber and copper ore in about \d+ (second|minute)s?[.] Upgrade the /);
  }
  for (const l of L) assert.deepEqual(textIssues(l), [], l);
});

test('a town that imports a good is told where it comes from, never to build a maker it cannot have (8bd item 4)', () => {
  const g = newGame('sl2', 'gulch'), t = g.town;
  // a town that imports copper, with none of its own maker
  t.def = { ...t.def, imports: ['copper'], buildings: t.def.buildings.filter(id => id !== 'smelter') };
  t.goods.copper = 5;
  const L = shortLines(g, t, { coins: 0, goods: { copper: 100 } });
  assert.equal(L.length, 1);
  assert.doesNotMatch(L[0], /^Build/);
  assert.match(L[0], /^Copper comes from Copper Gulch[.]/);
  assert.deepEqual(textIssues(L[0]), []);
});

test('the Jammer says how often it jams, and its tip has the card\'s name (8bd item 6)', () => {
  assert.ok(JAM_ROW.includes('every ' + JAM.every + ' sec'), JAM_ROW);
  assert.ok(!/[;:]/.test(JAM_ROW));
  const e = EXPLAINERS.find(x => x.id === 'jammer');
  assert.equal(e.title, FOES.jammer.name);
});
