// The airfield, part 2 (PLAN.md M6b): each plane is patrol or freight. A freight plane flies a load of the good the
// longest-waiting workshop needs, from a place with it to spare, else bought far away from the purse, and only ever a
// good a workshop is short of. Also the route fix the freight probe found: routes and outposts fill a town's workshop
// buffer on top of what its towers hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { buildAirfield, setJob, jobsOf, jobCount, planesOver, setPatrol, freightNeed, freightLoad, flyFreight, freightPrice } from '../src/core/air.js';
import { fillTo, demand, KEEP_SECONDS, STALL_SECONDS, feed } from '../src/core/economy.js';
import { shortInput } from '../src/core/stall.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { AIR } from '../src/data/air.js';
import { GOODS } from '../src/data/goods.js';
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
/* The Mesa's Tire Works built and short of rubber long enough to say so. */
function waiting(g) {
  const m = g.towns.mesa;
  m.buildings.tireworks = 3; m.goods.rubber = 0; m.keepUse = {}; m.keep = {};
  m.stall = { tireworks: 30 };
  for (const t of Object.values(g.towns)) if (t !== m) t.goods.rubber = 0;
  return m;
}

test('each plane is patrol or freight, and only patrol planes fly over the patrolled place', () => {
  const g = built('fr1');
  assert.deepEqual(jobsOf(g), Array(AIR.planes).fill('patrol'));
  assert.equal(planesOver(g, g.towns.mesa), AIR.planes);
  assert.equal(setJob(g, 0, 'freight'), true);
  assert.equal(setJob(g, 0, 'freight'), false, 'no change');
  assert.equal(setJob(g, 0, 'fly'), false, 'no such job');
  assert.equal(jobCount(g, 'freight'), 1);
  assert.equal(planesOver(g, g.towns.mesa), AIR.planes - 1);
  setJob(g, 1, 'freight');
  assert.equal(planesOver(g, g.towns.mesa), 0, 'every plane on freight: no patrol');
  setPatrol(g, 'ridge'); setJob(g, 1, 'patrol');
  assert.equal(planesOver(g, g.towns.ridge), 1);
});

test('freight flies only a good a workshop is short of', () => {
  const g = built('fr2');
  for (const t of Object.values(g.towns)) t.stall = {};
  assert.equal(freightNeed(g), null, 'no workshop waits');
  assert.equal(freightLoad(g), null);
  setJob(g, 0, 'freight'); setJob(g, 1, 'freight');
  const m = waiting(g);
  let loads = 0;
  // every load is a good some workshop in that place has waited for (the event comes before the towns step)
  g.bus.on('air:freight', e => {
    const t = g.towns[e.town]; loads++;
    assert.ok(Object.keys(t.stall).some(id => t.stall[id] >= STALL_SECONDS && shortInput(t, id) === e.good), e.good + ' for ' + e.town);
  });
  for (let i = 0; i < 4 * AIR.trip * 3; i++) { if (i % 40 === 0) { m.goods.rubber = 0; m.stall.tireworks = 30; } g.step(.25); }
  assert.ok(loads > 0, 'it flew');
});

test('a load comes from a place with spare first, for free, then is bought far away from the purse', () => {
  const g = built('fr3'), m = waiting(g);
  const want = freightNeed(g);
  assert.equal(want.town, 'mesa'); assert.equal(want.good, 'rubber');
  assert.ok(want.need > 0);
  // a place with rubber to spare: a free load from there, no coins
  const ridge = g.towns.ridge; ridge.goods.rubber = want.need * 3; ridge.keep = {};
  const coins = g.shared.purse.coins;
  const L = flyFreight(g);
  assert.equal(L.from, 'ridge'); assert.equal(L.coins, 0);
  assert.ok(Math.abs(L.n - want.need) < 1e-6, 'one load');
  assert.ok(Math.abs(m.goods.rubber - want.need) < 1e-6, 'it landed in the Mesa');
  assert.ok(Math.abs(ridge.goods.rubber - want.need * 2) < 1e-6, 'it left the Ridge');
  assert.equal(g.shared.purse.coins, coins);
  // a place's tower reserve is never flown away
  ridge.goods.rubber = 100; ridge.keep = { rubber: 100 }; m.goods.rubber = 0;
  const B = freightLoad(g);
  assert.equal(B.from, null, 'bought, not taken from the Ridge\'s reserve');
  assert.ok(Math.abs(B.coins - freightPrice(g, 'rubber', B.n)) < 1e-6);
  assert.ok(B.coins > B.n * GOODS.rubber.price, 'it costs more than its price');
  flyFreight(g);
  assert.ok(Math.abs(g.shared.purse.coins - (coins - B.coins)) < 1e-3, 'paid from the purse');
  assert.equal(ridge.goods.rubber, 100);
  // too poor for one unit: it waits on the ground
  g.shared.purse.coins = 0; m.goods.rubber = 0; m.stall.tireworks = 30;
  assert.equal(freightLoad(g), null);
});

test('a freight plane flies every trip, in the background too, and the patrol never does', () => {
  const g = built('fr4'), m = waiting(g);
  g.go('gulch'); // the Mesa out of play
  let loads = 0; g.bus.on('air:freight', () => loads++);
  for (let i = 0; i < 4 * AIR.trip * 2.5; i++) { m.stall.tireworks = 30; m.goods.rubber = 0; g.step(.25); }
  assert.equal(loads, 0, 'every plane on patrol: no freight');
  setJob(g, 0, 'freight');
  for (let i = 0; i < 4 * AIR.trip * 2.5; i++) { m.stall.tireworks = 30; m.goods.rubber = 0; g.step(.25); }
  assert.ok(loads >= 2 && loads <= 3, 'one load a trip: ' + loads);
  assert.ok(g.shared.air.flown.rubber > 0);
  assert.equal(g.shared.air.last.town, 'mesa');
});

test('routes and outposts fill a town above what its towers hold', () => {
  const g = built('fr5'), m = g.towns.mesa;
  m.buildings.tireworks = 3; m.keepUse = { rubber: 500 }; m.goods.rubber = 400;
  const need = demand(m);
  assert.ok(Math.abs(fillTo(m, 'rubber') - (need.rubber * KEEP_SECONDS + 500)) < 1e-9);
  assert.equal(fillTo(m, 'gold'), 0, 'a good no workshop uses is not filled');
  // an outpost's rubber tops the Mesa up past its towers' 500, not only to the workshop buffer
  g.addTown('tarseep');
  const ts = g.towns.tarseep;
  feed(g, ts, m, { rubber: 1e6 });
  assert.ok(Math.abs(m.goods.rubber - fillTo(m, 'rubber')) < 1e-6, 'filled to the buffer over the towers\' part');
});

test('a save keeps each plane\'s job, and an old save keeps every plane on patrol', () => {
  const g = built('fr6'); setJob(g, 1, 'freight');
  const back = loadGame(decode(encode(g, 0)).game);
  assert.deepEqual(jobsOf(back), ['patrol', 'freight']);
  const old = JSON.parse(encode(built('fr7'), 0)); old.v = 31; delete old.game.shared.air.jobs;
  const mg = migrate(old);
  assert.equal(mg.v, SAVE_VERSION);
  assert.deepEqual(jobsOf(loadGame(mg.game)), ['patrol', 'patrol']);
  assert.equal(planesOver(loadGame(mg.game), { id: 'mesa' }), AIR.planes);
});
