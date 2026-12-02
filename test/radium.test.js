// Radium Springs, part 1a (PLAN.md M6b): founding it from Thunder Mesa with the University's fourth upgrade, its chain
// of pitchblende, helium and geyser power up to rockets on glass from Silver Falls and aluminum, motors and fuel from
// Thunder Mesa, its road with the war wagon at wave 10 (the steam giant from wave 20, test/giant.test.js), and the goal strip up its chain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, decode } from '../src/core/save.js';
import { output, gridOf } from '../src/core/economy.js';
import { planWave, lanesOf, buildTower } from '../src/core/defense.js';
import { nextTowns, canFound, foundTown } from '../src/core/empire.js';
import { lockedRules } from '../src/core/map.js';
import { goalNow } from '../src/core/goals.js';
import { STEP } from '../src/core/clock.js';
import { TOWNS, TOWN_ORDER } from '../src/data/towns/index.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { GOODS } from '../src/data/goods.js';
import { TOWERS } from '../src/data/towers.js';
import { SITES } from '../src/data/empire.js';
import { RESEARCH } from '../src/data/research.js';

const run = (g, seconds) => { for (let i = 0; i < seconds * 4; i++) g.step(STEP); };
const F = TOWNS.radium.found;
/* A game with Thunder Mesa at `wave`, `coins` in the purse, `deeds` held and `nodes` University upgrades bought. */
function mesa(seed, { wave = F.wave, coins = F.coins * 1.1, nodes = 4, deeds = F.deeds } = {}) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = wave; g.town.coins = coins; g.shared.charter.deeds = deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = nodes;
  return g;
}
function radium(seed) { const g = mesa(seed); assert.ok(foundTown(g, 'radium')); g.go('radium'); return g; }

test('Radium Springs needs a Mesa wave, the deeds of a Mesa charter, the coins and 4 University upgrades, and the map lists them all', () => {
  assert.deepEqual([F.from, F.nodes], ['mesa', { university: 4 }]);
  assert.ok(F.deeds > TOWNS.mesa.found.deeds, 'more deeds than the Mesa took, so a Mesa charter comes first');
  assert.equal(canFound(mesa('r1', { deeds: F.deeds - 1 }), 'radium'), false, 'one deed short');
  assert.deepEqual(nextTowns(mesa('r1', { wave: F.shows - 1 })), [], 'out of sight before the Mesa reaches it');
  assert.deepEqual(nextTowns(mesa('r1', { wave: F.shows, nodes: 1 })).map(n => [n.id, n.ready, n.nodesOk]), [['radium', false, false]]);
  assert.equal(canFound(mesa('r1', { nodes: 3 }), 'radium'), false, 'one upgrade short');
  assert.equal(canFound(mesa('r1', { coins: F.coins - 1 }), 'radium'), false, 'short of coins');
  assert.equal(canFound(mesa('r1', { wave: F.wave - 1 }), 'radium'), false, 'one wave short');
  assert.equal(canFound(mesa('r1'), 'radium'), true);
  const lr = lockedRules(mesa('r1', { nodes: 1 }), 'radium');
  assert.deepEqual(lr.rules.map(r => [r.kind, r.done]), [['wave', true], ['deeds', true], ['nodes', false], ['coins', true]]);
  assert.deepEqual([lr.rules[2].name, lr.rules[2].have, lr.rules[2].nodes], ['University', 1, 4]);
});

test('founding Radium Springs pays from the purse and keeps the upgrades', () => {
  const g = mesa('r2'), before = g.town.coins;
  assert.ok(foundTown(g, 'radium'));
  assert.equal(g.shared.tree.nodes.university, 4, 'upgrades are kept, not spent');
  // the new town and its outpost (Glowrock, part 3) put their start coins in once
  assert.ok(g.towns.glowrock && !g.towns.glowrock.won, 'Glowrock opens with it');
  assert.ok(Math.abs(before - g.towns.radium.coins - F.coins + TOWNS.radium.start.coins + TOWNS.glowrock.start.coins) < 1e-3, 'the price comes out of the one purse');
  assert.equal(g.towns.radium.level('pitchmine'), 1);
  assert.equal(foundTown(g, 'radium'), null, 'once');
});

test('Radium Springs sits on the ring west of the Capital, facing the Mesa, and comes last in the town order', () => {
  assert.equal(TOWN_ORDER[TOWN_ORDER.length - 1], 'radium');
  const [x, z] = SITES.radium, [mx, mz] = SITES.mesa;
  assert.ok(x < -7 && Math.abs(z) < 4, 'west of the Capital: ' + SITES.radium);
  assert.ok(Math.abs(x + mx) < 1e-6 && Math.abs(z - mz) < 1e-6, 'the Mesa mirrored');
});

test('every Radium workshop runs on its inputs, the Geyser Works powers them, and glass, aluminum, motors and fuel are its imports', () => {
  const g = radium('r3'), t = g.town;
  assert.deepEqual([...TOWNS.radium.imports].sort(), ['aluminum', 'fuel', 'glass', 'motors']);
  for (const id of TOWNS.radium.buildings) {
    t.buildings[id] = 1;
    for (const k of Object.keys(BUILDINGS[id].inputs)) if (!GOODS[k].grid) t.goods[k] = 1e4;
  }
  const had = Object.fromEntries(TOWNS.radium.goods.map(k => [k, t.goods[k] || 0]));
  run(g, 20);
  const grid = gridOf(t);
  assert.ok(grid.made > 0 && grid.share > .999, 'the Geyser Works powers the Radium Works and the Tube Works at equal levels');
  for (const id of TOWNS.radium.buildings) {
    const k = BUILDINGS[id].makes;
    assert.ok(output(t, id) > 0, id + ' works');
    if (!GOODS[k].grid) assert.ok((t.goods[k] || 0) > had[k] || t.sold?.[k] || g.shared.market, id + ' made ' + k);
  }
  for (const k of TOWNS.radium.goods) assert.ok(GOODS[k].town === 'radium' || GOODS[k].grid, k);
  // with no Geyser Works the grid is dark and the Radium Works stands
  t.buildings.geyser = 0; run(g, 2);
  assert.equal(gridOf(t).made, 0);
});

test('Radium Springs: a road and a sky, wave 10 brings the war wagon, and every tower can be built there', () => {
  const g = radium('r4'), t = g.town;
  assert.equal(lanesOf(t).length, 2, 'the road and the sky lane (part 2a)');
  assert.equal(planWave(t, 10, 'mixed').pop(), 'wagon', 'the war wagon at wave 10');
  assert.ok(!planWave(t, 10, 'mixed').some(k => k === 'boat' || k === 'airship'), 'no river, and no airships before wave 11');
  assert.ok(planWave(t, 12, 'mixed').includes('airship') && !planWave(t, 12, 'mixed').includes('boat'), 'airships from wave 11, never boats');
  for (const k of Object.keys(TOWERS)) assert.ok(TOWERS[k].goods.radium, k + ' can be built in Radium Springs');
  for (const id of TOWNS.radium.research) assert.equal(RESEARCH[id].town, 'radium', id);
});

test('a Crossbow in Radium Springs is paid with pitchblende', () => {
  const g = radium('r5'), t = g.town;
  t.goods.pitchblende = 100;
  const spot = t.def.board.spots.findIndex((_, i) => !t.def.board.pits.includes(i));
  assert.ok(buildTower(g, t, spot, 'crossbow'));
  assert.ok(t.goods.pitchblende < 100);
});

test('the strip walks Radium Springs up its chain, and sends the player to Silver Falls for glass', () => {
  const g = radium('r6'), t = g.town;
  // first a guard on the road (part 3), then the chain
  assert.equal(goalNow(g).text, 'Build Crossbows on 4 stone pads');
  for (let i = 0; i < 4; i++) t.towers.push({ spot: i, kind: 'crossbow', level: 1, path: null, cd: 0, spent: 20 });
  run(g, 1);
  assert.equal(goalNow(g).text, 'Upgrade the Pitchblende Mine to level 4');
  t.buildings.pitchmine = 4; run(g, 1);
  assert.equal(goalNow(g).text, 'Tap the Geyser Works lot, then tap Build');
  t.buildings.pitchmine = 5; t.buildings.geyser = 2; t.buildings.heliumwell = 3; t.buildings.saltworks = 3; t.buildings.tubeworks = 1;
  g.towns.falls.buildings.glassworks = 0; run(g, 1);
  assert.equal(goalNow(g).text, 'Tap Map, Silver Falls, then build a Glassworks');
});

test('a game saved in Radium Springs loads back the same', () => {
  const g = radium('r7');
  g.town.buildings.geyser = 2;
  const h = loadGame(decode(encode(g, 0)).game);
  assert.equal(h.towns.radium.level('geyser'), 2);
  assert.equal(h.town.id, 'radium');
});

import { GOALS } from '../src/data/goals.js';
import { goalCheck, RADIUM_AT } from '../tools/balance.js';
// part 1b: tools/radium-road.js times every Radium step from a new game, and the Falls-era bots leave them out
test('every Radium Springs strip step is timed for the road bot, and the earlier bots leave them out', () => {
  const r = GOALS.filter(x => x.town === 'radium');
  assert.ok(r.length >= 9 && r.every(x => !x.side && x.within >= RADIUM_AT[1] * 60), 'each has a within past the Radium window');
  const camp = { goals: {}, dc: { seed: 1 } };
  assert.ok(goalCheck([camp], true, ['mesa', 'tarseep', 'radium', 'glowrock']).rows.every(r2 => !r2.id.startsWith('rs-')));
});
test('the Rocket Works costs what the town saves in minutes, not ten times the Mesa top', () => {
  // part 1b: at 6M the active player never built it in 150 minutes; Radium earns about 300-400K a minute in its first hour
  assert.ok(BUILDINGS.rocketworks.cost <= 2e6 && BUILDINGS.radioworks.cost <= 5e5);
});
