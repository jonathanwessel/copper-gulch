// Words theme 2 part 1a (the backlog triage, 2026-12-04): a damage breakdown starts at Level 1, a slow buy names the
// maker of every slow good, a pick that cannot be paid says what it needs on its button, the Jammer's tip writes its
// seconds as its card does, and the voice reads "sec" as seconds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { explainTower } from '../src/core/explain.js';
import { shortfall } from '../src/core/defense.js';
import { shortLines, chooseNeed, SOON } from '../src/ui/short.js';
import { JAM_ROW } from '../src/ui/foe.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { JAM } from '../src/data/foes.js';
import { sayable } from '../src/audio/speech.js';
import { textIssues } from '../tools/audit.js';

test('a damage breakdown starts at Level 1, the form of the level row under it', () => {
  const g = newGame('w2a1', 'gulch');
  const ex = explainTower(g.town, { kind: 'cannon', level: 7 });
  assert.deepEqual(ex.dmg.rows.slice(0, 2).map(r => r.label), ['Level 1', 'Levels 2 to 7']);
});

test('a slow buy names the maker of every slow good', () => {
  const g = newGame('w2a2', 'gulch'), t = g.town;
  for (const k of Object.keys(t.goods)) t.goods[k] = 0;
  t.buildings.camp = 1; t.buildings.mine = 1;
  const c = { coins: 0, goods: { timber: 50, ore: 50 } };
  const sf = shortfall(t, c);
  assert.ok(sf.length === 2 && sf.every(s => s.seconds !== null && s.seconds >= SOON), 'both goods slow: ' + JSON.stringify(sf));
  const [l] = shortLines(g, t, c);
  assert.match(l, /^Enough timber and copper ore in about \d+ (second|minute)s?[.] Upgrade (the Lumber Camp and the Copper Mine|the Lumber Camp|the Copper Mine) to wait less[.]$/);
  assert.deepEqual(textIssues(l), []);
  // one slow good keeps its own line
  t.goods.timber = 50;
  assert.match(shortLines(g, t, c)[0], /Upgrade the Copper Mine to make copper ore faster[.]$/);
});

test('a pick that cannot be paid says what it needs on its button', () => {
  const g = newGame('w2a3', 'gulch'), t = g.town;
  g.shared.purse.coins = 100; t.goods.copper = 5; t.goods.bricks = 50;
  assert.equal(chooseNeed(t, { coins: 50, goods: { copper: 4, bricks: 20 } }), '');
  assert.equal(chooseNeed(t, { coins: 50, goods: { copper: 9, bricks: 20 } }), 'Need copper');
  assert.equal(chooseNeed(t, { coins: 500, goods: { copper: 4 } }), 'Need coins');
  assert.equal(chooseNeed(t, { coins: 500, goods: { copper: 9 } }), 'Need more');
  assert.equal(chooseNeed(t, { coins: 0, goods: { copper: 9, bricks: 90 } }), 'Need more');
});

test("the Jammer's tip writes its seconds as its card does, and the voice reads them as seconds", () => {
  const tip = EXPLAINERS.find(x => x.id === 'jammer').text;
  assert.ok(JAM_ROW.includes('every ' + JAM.every + ' sec'), JAM_ROW);
  assert.ok(tip.includes('every ' + JAM.every + ' sec.'), tip);
  assert.ok(!tip.includes('seconds'), tip);
  const said = sayable('Jammer', tip);
  assert.ok(said.includes('every ' + JAM.every + ' seconds'), said);
  assert.ok(!/\bsec\b/.test(said), said);
  assert.equal(sayable('', 'Fires again in 1 sec'), 'Fires again in 1 second.');
  assert.equal(sayable('', 'Lasts 11 sec'), 'Lasts 11 seconds.');
});
