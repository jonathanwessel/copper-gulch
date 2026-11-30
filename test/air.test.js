// The Airfield, part 1 (PLAN.md M6b): one per empire, built in Thunder Mesa with coins and the Mesa's goods. Its planes
// patrol one place at a time, shoot raiders on the road and in the sky there, count in the background battle, and never
// hold a town alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { startWave, waveRun, skirmish } from '../src/core/defense.js';
import { airBlock, buildAirfield, setPatrol, patrolOf, planesOver, airOpen } from '../src/core/air.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { AIR } from '../src/data/air.js';
import { TOWNS } from '../src/data/towns/index.js';
import { FOES } from '../src/data/foes.js';

const F = TOWNS.mesa.found;
function mesa(seed) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls');
  g.towns.falls.bestWave = F.wave; g.town.coins = F.coins * 1.1;
  g.shared.tree.founded.push('transport'); g.shared.tree.nodes.transport = 3; g.shared.charter.deeds = F.deeds || 0;
  foundTown(g, 'mesa'); g.go('mesa');
  return g;
}
/* A game whose Airfield is built (coins and the Mesa's goods given for it). */
function built(seed) {
  const g = mesa(seed), m = g.towns.mesa;
  g.shared.purse.coins = AIR.cost.coins * 2;
  for (const [k, n] of Object.entries(AIR.cost.goods)) m.goods[k] = n * 2;
  assert.equal(buildAirfield(g), true);
  return g;
}
/* One wave in a town, stepped with the game, its vault never falling: what fell and what got through. */
function playWave(g, t) {
  t.waves.hold = false; t.waves.phase = 'break'; t.waves.timer = 0;
  let leaked = 0, killed = 0, bossLeaked = false;
  const offs = [g.bus.on('leak', e => { if (e.town === t.id) { leaked++; if (e.boss) bossLeaked = true; } }), g.bus.on('kill', e => { if (e.town === t.id) killed++; })];
  g.active = t.id; startWave(g, t);
  const w = t.wave;
  for (let n = 0; n < 6000 && t.wave === w && t.waves.phase === 'wave'; n++) { t.vault.hp = 1e9; g.step(.25); }
  for (const off of offs) off();
  return { leaked, killed, bossLeaked };
}
const planeDmg = (g, id) => ((g.airDealt || {})[id] || {}).planes || 0;

test('the Airfield opens with Thunder Mesa and takes coins from the purse and goods from the Mesa', () => {
  const g0 = newGame('air0', 'gulch');
  assert.equal(airOpen(g0), false); assert.equal(airBlock(g0), 'closed'); assert.equal(buildAirfield(g0), false);
  const g = mesa('air1'), m = g.towns.mesa;
  g.shared.purse.coins = AIR.cost.coins - 1;
  assert.equal(airBlock(g), 'coins');
  g.shared.purse.coins = AIR.cost.coins + 5;
  for (const k of Object.keys(AIR.cost.goods)) m.goods[k] = 0;
  assert.equal(airBlock(g), 'goods');
  for (const [k, n] of Object.entries(AIR.cost.goods)) m.goods[k] = n + 1;
  assert.equal(airBlock(g), null);
  assert.equal(patrolOf(g), null);
  assert.equal(buildAirfield(g), true);
  assert.ok(Math.abs(g.shared.purse.coins - 5) < 1e-6, 'the coins are paid');
  for (const k of Object.keys(AIR.cost.goods)) assert.ok(Math.abs(m.goods[k] - 1) < 1e-6, k + ' is paid');
  assert.equal(airBlock(g), 'built'); assert.equal(buildAirfield(g), false, 'one per empire');
  assert.equal(patrolOf(g), 'mesa', 'its planes start over the Mesa');
});

test('the planes patrol one place at a time, any town or outpost', () => {
  const g = built('air2');
  assert.equal(planesOver(g, g.towns.mesa), AIR.planes);
  assert.equal(planesOver(g, g.towns.ridge), 0);
  assert.equal(setPatrol(g, 'ridge'), true);
  assert.equal(patrolOf(g), 'ridge');
  assert.equal(planesOver(g, g.towns.ridge), AIR.planes); assert.equal(planesOver(g, g.towns.mesa), 0);
  assert.equal(setPatrol(g, 'ridge'), false, 'already there');
  assert.equal(setPatrol(g, 'nowhere'), false, 'only a place the player has');
  assert.equal(setPatrol(g, 'tarseep'), true, 'an outpost too');
  assert.equal(planesOver(g, g.towns.tarseep), AIR.planes);
});

test('the planes shoot raiders on the road and in the sky, only where they patrol', () => {
  const g = built('air3'), m = g.towns.mesa;
  m.towers = []; m.wave = 14; m.bestWave = 13; // a wave with airships (every airEvery-th raider from airFrom)
  let airHit = false;
  const off = g.bus.on('shot', e => { if (e.kind === 'plane') { const f = m.waves.foes.find(x => x.id === e.foe); if (f && FOES[f.kind].air) airHit = true; } });
  playWave(g, m); off();
  assert.ok(planeDmg(g, 'mesa') > 0, 'they hit');
  assert.ok(airHit, 'they hit airships');
  const r = g.towns.ridge; r.towers = []; r.wave = 14; r.bestWave = 13;
  playWave(g, r);
  assert.equal(planeDmg(g, 'ridge'), 0, 'not where they do not patrol');
  setPatrol(g, 'ridge'); playWave(g, r);
  assert.ok(planeDmg(g, 'ridge') > 0);
});

test('a town can never hold with the planes alone', () => {
  for (const [id, w] of [['gulch', 10], ['gulch', 30], ['ridge', 30], ['falls', 40], ['mesa', 20], ['mesa', 45]]) for (const seed of [1, 2]) {
    const g = built('air-alone-' + id + w + '-' + seed), t = g.towns[id];
    setPatrol(g, id); t.towers = []; t.wave = w; t.bestWave = w - 1;
    const r = playWave(g, t);
    assert.ok(r.leaked > r.killed * 2, `${id} wave ${w} seed ${seed}: ${r.killed} fell to the planes, ${r.leaked} got through`);
  }
});

test('the background battle counts the patrol', () => {
  const g = built('air4'), t = g.towns.ridge;
  t.wave = 20; t.bestWave = 19; t.towers = [2, 3, 8].map(s => ({ spot: s, kind: 'cannon', level: 8, path: 'a', fork: null, cd: 0, spent: 0, pulses: 0 }));
  t.waves.hold = false; t.waves.phase = 'break'; t.waves.timer = 0; startWave(g, t);
  const off = waveRun(t, 0), on = waveRun(t, AIR.planes);
  const kills = r => r.ev.filter(e => e[1] === 'k').length;
  assert.ok(on.air > 0 && !off.air, 'the run with planes has their damage');
  assert.ok(kills(on) >= kills(off), `planes never make it worse (${kills(off)} without, ${kills(on)} with)`);
  // away, played from its run: the planes' damage is tallied apart from the towers'
  setPatrol(g, 'ridge'); g.active = 'mesa';
  t.waves.phase = 'break'; t.waves.timer = 0; t.waves.queue = []; t.waves.foes = []; t.vault = { hp: 1e9, max: 1e9 }; // a lost wave tallies nothing
  skirmish(g, t, 200);
  assert.ok(planeDmg(g, 'ridge') > 0, 'the patrol counted away');
  assert.ok(!((g.dealt || {}).ridge || {}).planes, 'not in the towers\' table');
});

test('a save keeps the Airfield and where it patrols, and an old save gets none', () => {
  const g = built('air5'); setPatrol(g, 'falls');
  const back = loadGame(decode(encode(g, 0)).game);
  assert.equal(patrolOf(back), 'falls');
  const old = JSON.parse(encode(mesa('air6'), 0)); old.v = 30; delete old.game.shared.air;
  const m = migrate(old);
  assert.equal(m.v, SAVE_VERSION); assert.equal(m.game.shared.air.built, false); assert.equal(m.game.shared.air.patrol, null);
  assert.equal(patrolOf(loadGame(m.game)), null);
});
