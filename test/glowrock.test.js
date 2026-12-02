// Radium Springs part 3 (PLAN.md M6b): Glowrock, the fifth outpost. It opens with Radium Springs (and in an old
// save that already has Radium Springs, when it loads), quarries bauxite and digs pitchblende, builds the Crossbow and
// the Cannon with bauxite, has a cracked rock face that glows for its entrance and no mortar pits, brings the bandit
// wagon at 10 and 15, is won at wave 15, sits west of Radium Springs as Tar Seep sits east of the Mesa, and Radium's
// strip sends the player there once the steam giant is beaten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, decode } from '../src/core/save.js';
import { build, unlocked, output } from '../src/core/economy.js';
import { buildTower, towerCost } from '../src/core/defense.js';
import { foundTown } from '../src/core/empire.js';
import { goalNow } from '../src/core/goals.js';
import { STEP } from '../src/core/clock.js';
import { mapRules } from '../tools/audit.js';
import { TOWNS, TOWN_ORDER } from '../src/data/towns/index.js';
import { GOALS } from '../src/data/goals.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { SITES, CAPITAL } from '../src/data/empire.js';
import { ENT_BOX } from '../src/render/empire-plan.js';

const run = (g, seconds) => { for (let i = 0; i < seconds * 4; i++) g.step(STEP); };
const F = TOWNS.radium.found;
function mesa(seed) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = F.wave; g.town.coins = F.coins * 1.1; g.shared.charter.deeds = F.deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = F.nodes.university;
  return g;
}

test('founding Radium Springs opens Glowrock, new and not won, out past it on the ring', () => {
  const g = mesa('gc1');
  assert.ok(foundTown(g, 'radium'));
  const t = g.towns.glowrock;
  assert.ok(t && !t.won && t.bestWave === 0, 'open, not won');
  assert.equal(TOWNS.radium.outpost, 'glowrock');
  assert.equal(TOWNS.radium.outpostSoon, undefined, 'no outpost left to come');
  assert.ok(TOWN_ORDER.indexOf('glowrock') < TOWN_ORDER.indexOf('radium'), 'listed before its town, as Tar Seep before the Mesa');
  const d = id => Math.hypot(SITES[id][0] - CAPITAL[0], SITES[id][1] - CAPITAL[1]);
  assert.ok(d('glowrock') > d('radium') + 5, 'farther out than its town');
  // west of the Capital and north of its town (Tar Seep's mirror put its label on Radium's spot on a phone)
  assert.ok(SITES.glowrock[0] < SITES.radium[0] && SITES.glowrock[1] < SITES.radium[1], 'north-west of Radium Springs: ' + SITES.glowrock);
});

test('an old save that already has Radium Springs gets Glowrock when it loads, and keeps everything else', () => {
  const g = mesa('gc2'); foundTown(g, 'radium'); g.go('radium');
  g.towns.radium.bestWave = 14;
  const old = JSON.parse(encode(g, 0));
  delete old.game.towns.glowrock; // a save made before part 3
  const back = loadGame(decode(JSON.stringify(old)).game);
  assert.ok(back.towns.glowrock && !back.towns.glowrock.won, 'Glowrock opens, to be played');
  assert.equal(back.towns.radium.bestWave, 14);
  assert.equal(back.active, 'radium', 'the player stays where they were');
  // a save with no Radium Springs gets no Glowrock
  const early = loadGame(decode(encode(mesa('gc3'), 0)).game);
  assert.equal(early.towns.glowrock, undefined);
});

test('the Bauxite Quarry digs bauxite, the Glowrock Shaft opens at Quarry level 2 and digs pitchblende', () => {
  const g = newGame('gc4', 'glowrock'), t = g.town;
  assert.equal(t.level('bxquarry'), 1);
  assert.equal(unlocked(t, 'glowshaft'), false);
  t.coins = 1e4;
  assert.ok(build(g, t, 'bxquarry'));
  assert.equal(unlocked(t, 'glowshaft'), true);
  assert.ok(build(g, t, 'glowshaft'));
  assert.ok(output(t, 'bxquarry') > 0 && output(t, 'glowshaft') > 0);
  run(g, 30);
  assert.ok(t.goods.bauxite > 0 || t.lifetime > 0, 'bauxite is made (kept or sold)');
});

test('the Crossbow and the Cannon cost coins and bauxite, and there are no mortar pits', () => {
  const g = newGame('gc5', 'glowrock'), t = g.town;
  assert.deepEqual(TOWNS.glowrock.towers, ['crossbow', 'cannon']);
  assert.deepEqual(Object.keys(towerCost(t, 'crossbow', 0).goods), ['bauxite']);
  assert.deepEqual(Object.keys(towerCost(t, 'cannon', 0).goods), ['bauxite']);
  assert.deepEqual(TOWNS.glowrock.board.pits, []);
  assert.deepEqual(mapRules(TOWNS, ['glowrock']), []);
  t.coins = 1e4; t.goods.bauxite = 100;
  assert.ok(buildTower(g, t, 0, 'crossbow'));
  assert.ok(t.goods.bauxite < 100, 'bauxite spent');
});

test('its entrance is a cracked rock face that glows, with its measured size for the map', () => {
  const e = TOWNS.glowrock.board.entrance;
  assert.equal(e.kind, 'glowcrack');
  assert.ok(ENT_BOX.glowcrack && ENT_BOX.glowcrack.back > 5);
});

test('the bandit wagon comes at 10 and 15, and beating wave 15 wins it', () => {
  const g = newGame('gc6', 'glowrock'), t = g.town;
  assert.deepEqual(TOWNS.glowrock.waves.bosses, [10, 15]);
  t.coins = 1e6; t.goods.bauxite = 1e4; for (let i = 0; i < 6; i++) assert.ok(buildTower(g, t, i, 'crossbow'));
  t.wave = 10; t.waves.timer = 0; run(g, 1);
  assert.ok(t.waves.queue.includes('bandits') || t.waves.foes.some(f => f.kind === 'bandits'), 'the bandit wagon rides at wave 10');
  t.bestWave = 15; g.step(STEP);
  assert.equal(t.won, true);
});

test('the strip walks Glowrock to its win and back, and Radium sends the player there after the steam giant', () => {
  const ids = GOALS.filter(x => x.town === 'glowrock').map(x => x.id);
  assert.deepEqual(ids, ['gc-tower', 'gc-shaft', 'gc-three', 'gc-win', 'gc-back']);
  assert.ok(GOALS.filter(x => x.town === 'glowrock').every(x => x.within && !x.side), 'the active player\'s road checks them');
  const glow = GOALS.find(x => x.id === 'rs-glow');
  assert.equal(glow.text, 'Tap Map, then tap Glowrock and beat wave 15');
  const order = GOALS.map(x => x.id);
  assert.equal(order.indexOf('rs-glow'), order.indexOf('rs-boss20') + 1, 'right after the boss step');
  const g = mesa('gc7'); foundTown(g, 'radium'); g.go('radium');
  const r = g.towns.radium;
  r.bestWave = 19; g.step(STEP);
  assert.notEqual((goalNow(g, false) || {}).id, 'rs-glow', 'not before wave 20');
  r.bestWave = 20; for (const t of Object.values(g.towns)) t.coins = 0;
  for (const x of GOALS) if (x.town === 'radium' && x.id !== 'rs-glow') g.shared.goals.done[x.id] = true;
  g.step(STEP);
  const s = goalNow(g, false);
  assert.equal(s && s.id, 'rs-glow');
  // the explainer the first time the player gets there
  assert.ok(EXPLAINERS.some(x => x.town === 'glowrock' && (x.covers || []).includes('welcome:glowrock')));
  g.go('glowrock'); g.step(STEP);
  assert.equal(goalNow(g, false).id, 'gc-tower');
  g.towns.glowrock.bestWave = 15; g.step(STEP); g.go('radium'); g.step(STEP);
  assert.ok(g.shared.goals.done['rs-glow'] && g.shared.goals.done['gc-back']);
});
