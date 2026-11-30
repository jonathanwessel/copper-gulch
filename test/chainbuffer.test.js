// The Airship Works box (PLAN.md M6b, 2026.11.29-5): a part a town makes in a workshop of its own keeps KEEP_CHAIN
// seconds of its own workshops' use while that maker runs in bursts (it ran short in the last BURST_SECONDS), never
// sold, shipped, asked for by a contract or flown away. The trace (tools/airship-trace.js) found the Mesa selling each
// short run of its Motor Works' motors down to 10 seconds of use, while the Airship Works then waited minutes for the
// next run. A steady chain keeps 10 seconds: two minutes of the Ridge's parts held from the market slowed the newcomer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { bufferOf, demand, produce, sellSurplus, KEEP_SECONDS, KEEP_CHAIN, BURST_SECONDS } from '../src/core/economy.js';
import { spareNow } from '../src/core/capital.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { TOWNS } from '../src/data/towns/index.js';

const F = TOWNS.mesa.found;
function mesa(seed) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls');
  g.towns.falls.bestWave = F.wave; g.town.coins = F.coins * 1.1;
  g.shared.tree.founded.push('transport'); g.shared.tree.nodes.transport = 3; g.shared.charter.deeds = F.deeds || 0;
  foundTown(g, 'mesa'); g.go('mesa');
  const m = g.towns.mesa;
  Object.assign(m.buildings, { derrick: 5, refinery: 3, bauxitepit: 5, aluminum: 5, motorworks: 5, airshipworks: 2 });
  m.keep = {}; m.keepUse = {};
  return { g, m };
}

test('a part keeps two minutes of use while its maker runs in bursts, and ten seconds when it runs steadily', () => {
  const { m } = mesa('cb1');
  const need = demand(m);
  assert.ok(need.motors > 0 && need.oil > 0 && need.wire > 0);
  m.burst = {};
  assert.ok(Math.abs(bufferOf(m, 'motors') - need.motors * KEEP_SECONDS) < 1e-9, 'a steady Motor Works: ten seconds');
  m.burst = { motorworks: 100 };
  assert.ok(Math.abs(bufferOf(m, 'motors') - need.motors * KEEP_CHAIN) < 1e-9, 'a Motor Works that ran short lately');
  assert.ok(KEEP_CHAIN >= 120 && BURST_SECONDS >= 300, 'two minutes, kept for five minutes after a short run');
  m.burst = { motorworks: 100, derrick: 100 };
  assert.ok(Math.abs(bufferOf(m, 'oil') - need.oil * KEEP_SECONDS) < 1e-9, 'oil comes from the derricks, which use nothing');
  assert.ok(Math.abs(bufferOf(m, 'wire') - need.wire * KEEP_SECONDS) < 1e-9, 'wire comes from Silver Falls');
  assert.equal(bufferOf(m, 'airships'), 0, 'nothing here uses airships');
  m.buildings.motorworks = 0;
  assert.equal(bufferOf(m, 'motors'), (demand(m).motors || 0) * KEEP_SECONDS, 'no Motor Works, no part made here');
});

test('a short run starts the burst memory, and it counts down while the workshop runs', () => {
  const { m } = mesa('cb2');
  m.burst = {};
  for (const g of Object.keys(m.goods)) m.goods[g] = 0;
  produce(m, .25);
  assert.equal(m.burst.motorworks, BURST_SECONDS, 'short of fuel, aluminum and wire');
  Object.assign(m.goods, { fuel: 1e6, aluminum: 1e6, wire: 1e6, oil: 1e6, bauxite: 1e6, motors: 1e6, dynamos: 1e6 });
  for (let i = 0; i < 40; i++) produce(m, .25);
  assert.ok(Math.abs(m.burst.motorworks - (BURST_SECONDS - 10)) < 1e-6, 'ten seconds of running take ten off');
  for (let i = 0; i < BURST_SECONDS * 4; i++) produce(m, .25);
  assert.equal(m.burst.motorworks, undefined, 'gone once it has run five minutes');
});

test('the market sells a part only above its two minutes, and a contract never asks for them', () => {
  const { g, m } = mesa('cb3');
  m.burst = { motorworks: BURST_SECONDS };
  const keep = bufferOf(m, 'motors');
  m.sell.motors = true;
  m.goods.motors = keep * .9;
  sellSurplus(g, m, .25);
  assert.ok(Math.abs(m.goods.motors - keep * .9) < 1e-9, 'under the buffer nothing is sold');
  assert.equal(spareNow(m, 'motors'), 0);
  m.goods.motors = keep + 50;
  assert.ok(Math.abs(spareNow(m, 'motors') - 50) < 1e-6);
  for (let i = 0; i < 400; i++) sellSurplus(g, m, .25);
  assert.ok(m.goods.motors >= keep - 1e-6, 'sold down to the buffer, never below');
  assert.ok(m.goods.motors < keep + 50, 'the rest is sold');
});

test('a save from before the burst memory loads with none (save v33)', () => {
  const { g } = mesa('cb4');
  const s = JSON.parse(encode(g, 0));
  s.v = 32;
  for (const t of Object.values(s.game.towns)) delete t.burst;
  const out = migrate(s);
  assert.equal(out.v, SAVE_VERSION);
  for (const t of Object.values(out.game.towns)) assert.deepEqual(t.burst, {});
  assert.ok(decode(JSON.stringify(out)));
});
