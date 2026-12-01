// The airfield, part 3 (PLAN.md M6b): the Airfield's upgrades (More planes, Bigger loads, More trips), one at a time,
// coins paid when it starts and Thunder Mesa's goods sent as it has them to spare; and Auto patrol, off until the
// player turns it on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { startWave, waveRun } from '../src/core/defense.js';
import { buildAirfield, setPatrol, patrolOf, planesOver, planeCount, jobsOf, setJob, hitOf, loadOf, tripOf, upCost, upBlock, startUp, upWork, upLevel, setAutoPatrol, autoPatrolOn, autoPick, freightNeed } from '../src/core/air.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { AIR, AIR_UPS, UP_ORDER } from '../src/data/air.js';
import { TOWNS } from '../src/data/towns/index.js';

const F = TOWNS.mesa.found;
function built(seed) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls');
  g.towns.falls.bestWave = F.wave; g.town.coins = F.coins * 1.1;
  g.shared.tree.founded.push('transport'); g.shared.tree.nodes.transport = 3; g.shared.charter.deeds = F.deeds || 0;
  foundTown(g, 'mesa'); g.go('mesa');
  const m = g.towns.mesa;
  g.shared.purse.coins = AIR.cost.coins * 2;
  for (const [k, n] of Object.entries(AIR.cost.goods)) m.goods[k] = n * 2;
  assert.equal(buildAirfield(g), true);
  return g;
}
/* Finish an upgrade at once: give the Mesa its goods and let it send them (one step of the game). */
function finish(g, id) {
  const m = g.towns.mesa, c = upCost(g, id);
  g.shared.purse.coins += c.coins;
  assert.equal(startUp(g, id), true, id + ' starts');
  m.keep = {}; m.keepUse = {};
  for (const [k, n] of Object.entries(c.goods)) m.goods[k] = (m.goods[k] || 0) + n * 3;
  g.step(.25);
  assert.equal(upWork(g), null, id + ' is done');
}
/* One wave in a town, its vault never falling: what fell, what got through, and the planes' damage. */
function playWave(g, t) {
  t.waves.hold = false; t.waves.phase = 'break'; t.waves.timer = 0;
  let leaked = 0, killed = 0;
  const offs = [g.bus.on('leak', e => { if (e.town === t.id) leaked++; }), g.bus.on('kill', e => { if (e.town === t.id) killed++; })];
  g.active = t.id; startWave(g, t);
  const w = t.wave, before = ((g.airDealt || {})[t.id] || {}).planes || 0;
  for (let n = 0; n < 6000 && t.wave === w && t.waves.phase === 'wave'; n++) { t.vault.hp = 1e9; g.step(.25); }
  for (const off of offs) off();
  return { leaked, killed, planes: (((g.airDealt || {})[t.id] || {}).planes || 0) - before };
}

test('an upgrade waits for the Airfield, pays its coins when it starts, and one runs at a time', () => {
  const g0 = newGame('up0', 'gulch');
  for (const id of UP_ORDER) assert.equal(upBlock(g0, id), 'closed');
  const g = built('up1');
  for (const id of UP_ORDER) assert.deepEqual(upCost(g, id), { coins: AIR_UPS[id].levels[0].coins, goods: AIR_UPS[id].levels[0].goods });
  g.shared.purse.coins = AIR_UPS.planes.levels[0].coins - 1;
  assert.equal(upBlock(g, 'planes'), 'coins'); assert.equal(startUp(g, 'planes'), false);
  g.shared.purse.coins = AIR_UPS.planes.levels[0].coins + 10;
  assert.equal(upBlock(g, 'planes'), null);
  assert.equal(startUp(g, 'planes'), true);
  assert.ok(Math.abs(g.shared.purse.coins - 10) < 1e-6, 'its coins are paid at once');
  assert.equal(upLevel(g, 'planes'), 0, 'the level counts only once its goods are in');
  for (const id of UP_ORDER) assert.equal(upBlock(g, id), 'busy', id + ' waits for the one under way');
  const w = upWork(g);
  assert.equal(w.id, 'planes'); assert.equal(w.level, 1);
  for (const n of Object.values(w.got)) assert.equal(n, 0);
});

test('Thunder Mesa sends the goods above its buffer and its towers, and the level counts once all are in', () => {
  const g = built('up2'), m = g.towns.mesa;
  g.shared.purse.coins = 1e9;
  startUp(g, 'payload');
  const need = AIR_UPS.payload.levels[0].goods;
  // the towers keep 100 fuel: none of it goes
  m.keep = { fuel: 100 }; m.keepUse = { fuel: 100 };
  m.goods.fuel = 100; m.goods.autos = 0; m.sell.fuel = false; m.sell.autos = false;
  g.step(.25);
  assert.ok(upWork(g).got.fuel < 1e-6, 'nothing kept for the towers is sent');
  m.goods.fuel = 100 + need.fuel / 2;
  g.step(.25);
  assert.ok(upWork(g).got.fuel > need.fuel / 2 - 50, 'what is spare is sent: ' + upWork(g).got.fuel);
  m.goods.fuel = 100 + need.fuel; m.goods.autos = need.autos + 1;
  for (let i = 0; i < 4 && upWork(g); i++) g.step(.25);
  assert.equal(upWork(g), null);
  assert.equal(upLevel(g, 'payload'), 1);
  assert.deepEqual(upCost(g, 'payload').goods, AIR_UPS.payload.levels[1].goods, 'the next level asks for more');
});

test('the goods for an upgrade go to it before the market sells them', () => {
  const g = built('up2b'), m = g.towns.mesa;
  g.shared.purse.coins = 1e9;
  startUp(g, 'range');
  m.keep = {}; m.keepUse = {};
  m.goods.tires = 300; m.sell.tires = true;
  g.go('gulch'); // the Mesa out of play sells what it does not need
  g.step(.25);
  assert.ok(upWork(g).got.tires >= 299, 'the tires went to the upgrade, not the market: ' + upWork(g).got.tires);
});

test('every upgrade has its levels and then stops', () => {
  const g = built('up3');
  for (const id of UP_ORDER) {
    for (let k = 0; k < AIR_UPS[id].levels.length; k++) finish(g, id);
    assert.equal(upLevel(g, id), AIR_UPS[id].levels.length);
    assert.equal(upCost(g, id), null); assert.equal(upBlock(g, id), 'top');
  }
});

test('More planes adds a plane on patrol, and each plane keeps its job', () => {
  const g = built('up4');
  setJob(g, 1, 'freight');
  finish(g, 'planes');
  assert.equal(planeCount(g), AIR.planes + 1);
  assert.deepEqual(jobsOf(g), ['patrol', 'freight', 'patrol']);
  assert.equal(planesOver(g, g.towns.mesa), 2);
  assert.equal(setJob(g, 2, 'freight'), true, 'the new plane can fly freight');
  assert.equal(setJob(g, 3, 'freight'), false, 'no fourth plane yet');
});

test('Bigger loads hits harder and carries more, More trips flies more trips', () => {
  const g = built('up5');
  const h0 = hitOf(g), l0 = loadOf(g), t0 = tripOf(g);
  assert.equal(h0, AIR.hit); assert.equal(l0, AIR.load); assert.equal(t0, AIR.trip);
  finish(g, 'payload');
  assert.ok(hitOf(g) > h0 && loadOf(g) > l0); assert.equal(tripOf(g), t0);
  finish(g, 'range');
  assert.ok(tripOf(g) < t0);
  // a load is sized by loadOf
  const m = g.towns.mesa;
  m.buildings.tireworks = 3; m.goods.rubber = 0; m.keep = {}; m.keepUse = {}; m.stall = { tireworks: 30 };
  const want = freightNeed(g);
  assert.ok(want && want.good === 'rubber');
  finish(g, 'payload');
  m.goods.rubber = 0; m.stall = { tireworks: 30 };
  assert.ok(Math.abs(freightNeed(g).need / want.need - (1 + 2 * AIR_UPS.payload.load) / (1 + AIR_UPS.payload.load)) < 1e-6, 'level 2 carries more again');
});

test('freight planes fly more trips with More trips', () => {
  const count = range => {
    const g = built('up6-' + range), m = g.towns.mesa;
    for (let k = 0; k < range; k++) finish(g, 'range');
    setJob(g, 0, 'freight'); g.go('gulch');
    let loads = 0; g.bus.on('air:freight', () => loads++);
    m.buildings.tireworks = 3;
    for (let i = 0; i < 4 * 600; i++) { m.stall.tireworks = 30; m.goods.rubber = 0; m.keep = {}; m.keepUse = {}; g.step(.25); }
    return loads;
  };
  const a = count(0), b = count(2);
  assert.ok(b >= a * 1.8, `more trips in 10 minutes: ${a} at level 0, ${b} at level 2`);
});

test('the upgraded patrol does more, and a town still never holds on the planes alone', () => {
  const g = built('up7'), r = g.towns.ridge;
  setPatrol(g, 'ridge'); r.towers = []; r.wave = 30; r.bestWave = 29;
  const base = playWave(g, r).planes;
  for (const id of ['planes', 'planes', 'payload', 'payload']) finish(g, id);
  r.wave = 30; r.bestWave = 29;
  const top = playWave(g, r).planes;
  assert.ok(top > base * 2.2, `4 planes at Bigger loads 2 do more: ${base} then ${top}`);
  for (const [id, w] of [['gulch', 10], ['gulch', 30], ['ridge', 30], ['falls', 40], ['mesa', 20], ['mesa', 45]]) for (const seed of [1, 2]) {
    const h = built('up-alone-' + id + w + '-' + seed), t = h.towns[id];
    for (const u of ['planes', 'planes', 'payload', 'payload']) finish(h, u);
    setPatrol(h, id); t.towers = []; t.wave = w; t.bestWave = w - 1;
    const x = playWave(h, t);
    assert.ok(x.leaked > x.killed * 2, `${id} wave ${w} seed ${seed}, every upgrade: ${x.killed} fell to the planes, ${x.leaked} got through`);
  }
});

test('the background battle plays exactly the planes on patrol, at their Bigger loads level', () => {
  const g = built('up8'), t = g.towns.ridge;
  t.wave = 20; t.bestWave = 19; t.towers = [2, 3, 8].map(s => ({ spot: s, kind: 'cannon', level: 8, path: 'a', fork: null, cd: 0, spent: 0, pulses: 0 }));
  t.waves.hold = false; t.waves.phase = 'break'; t.waves.timer = 0; startWave(g, t);
  const one = waveRun(t, 1), two = waveRun(t, 2), four = waveRun(t, 4), hard = waveRun(t, 2, 2);
  assert.ok(one.air > 0 && one.air < two.air * .7, `one plane is one plane: ${one.air} against ${two.air}`);
  assert.ok(four.air > two.air * 1.5, `four planes: ${four.air} against ${two.air}`);
  assert.ok(hard.air > two.air * 1.2, `Bigger loads 2: ${hard.air} against ${two.air}`);
});

test('Auto patrol is off until turned on, then goes to the running place with the lowest vault', () => {
  const g = built('up9'), r = g.towns.ridge, m = g.towns.mesa;
  for (const t of Object.values(g.towns)) { t.waves.hold = true; }
  m.waves.hold = false; r.waves.hold = false;
  r.vault.hp = r.vault.max * .3; m.vault.hp = m.vault.max;
  assert.equal(autoPatrolOn(g), false);
  for (let i = 0; i < 4 * AIR.autoEvery * 2; i++) { r.vault.hp = r.vault.max * .3; g.step(.25); }
  assert.equal(patrolOf(g), 'mesa', 'off: the planes stay where the player sent them');
  assert.equal(autoPick(g), 'ridge');
  assert.equal(setAutoPatrol(g, true), true);
  for (let i = 0; i < 4 * AIR.autoEvery + 4; i++) { r.vault.hp = r.vault.max * .3; g.step(.25); }
  assert.equal(patrolOf(g), 'ridge', 'on: to the lowest vault');
  // a held place is not running: Auto leaves it
  r.waves.hold = true;
  for (let i = 0; i < 4 * AIR.autoEvery + 4; i++) g.step(.25);
  assert.equal(patrolOf(g), 'mesa');
  setAutoPatrol(g, false); r.waves.hold = false;
  for (let i = 0; i < 4 * AIR.autoEvery * 2; i++) { r.vault.hp = r.vault.max * .3; g.step(.25); }
  assert.equal(patrolOf(g), 'mesa', 'off again: it stays');
});

test('a save keeps the upgrades, the one under way and Auto patrol, and an old save gets none', () => {
  const g = built('up10');
  finish(g, 'planes'); g.shared.purse.coins = 1e9; startUp(g, 'range'); setAutoPatrol(g, true);
  g.shared.air.work.got.tires = 77;
  const back = loadGame(decode(encode(g, 0)).game);
  assert.equal(planeCount(back), AIR.planes + 1); assert.equal(jobsOf(back).length, AIR.planes + 1);
  assert.equal(upWork(back).id, 'range'); assert.equal(upWork(back).got.tires, 77);
  assert.equal(autoPatrolOn(back), true);
  const old = JSON.parse(encode(built('up11'), 0)); old.v = 33;
  delete old.game.shared.air.ups; delete old.game.shared.air.work; delete old.game.shared.air.auto; delete old.game.shared.air.autoClock;
  const s = migrate(old);
  assert.equal(s.v, SAVE_VERSION);
  const h = loadGame(s.game);
  for (const id of UP_ORDER) assert.equal(upLevel(h, id), 0);
  assert.equal(upWork(h), null); assert.equal(autoPatrolOn(h), false); assert.equal(planeCount(h), AIR.planes);
});

// clarity fix 8ap: Auto patrol goes by the Hits left the cards and the wave bar show, not the share of the vault left
test('Auto patrol picks the running place with the fewest Hits left', () => {
  const g = built('up8ap'), r = g.towns.ridge, m = g.towns.mesa;
  for (const t of Object.values(g.towns)) t.waves.hold = true;
  m.waves.hold = false; r.waves.hold = false; setPatrol(g, 'mesa');
  // the Ridge has the bigger share left but fewer hits: a big vault at half against a small one nearly full
  r.vault.max = 10; r.vault.hp = 6; m.vault.max = 100; m.vault.hp = 40;
  assert.equal(autoPick(g), 'ridge', 'six hits left in the Ridge against forty in the Mesa');
  // and the planes stay while the place they are over has about as few
  setPatrol(g, 'ridge'); m.vault.hp = 5;
  assert.equal(autoPick(g), null, 'five against six is under the gap of the Ridge vault');
});
