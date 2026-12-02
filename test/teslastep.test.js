// The Mesa's strip asks for a Tesla Coil before the airships (PLAN.md M6b, found with part 2b): from wave 7 a Tesla
// Coil on the pad that reach the most of the sky lane, from wave 11 one of them to its path, then the first pirate
// airship. tools/mesa-newcomer.js plays the newcomer through them from six Falls-era games.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { goalNow, goalContext } from '../src/core/goals.js';
import { skyReach, fitsSpot, isPit, towerOpen } from '../src/core/defense.js';
import { GOALS, TESLA_ASK, TESLA_FROM, TESLA_PATH_FROM } from '../src/data/goals.js';
import { TOWNS } from '../src/data/towns/index.js';

const F = TOWNS.mesa.found;
function mesa(seed = 'tesla-step') {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls');
  g.towns.falls.bestWave = F.wave; g.town.coins = F.coins * 1.1;
  g.shared.tree.founded.push('transport'); g.shared.tree.nodes.transport = 3; g.shared.charter.deeds = F.deeds || 0;
  foundTown(g, 'mesa'); g.go('mesa');
  const t = g.towns.mesa;
  t.flags['open:tesla'] = true;
  return { g, t };
}
const step = id => GOALS.find(x => x.id === id);
const tw = (spot, kind, level, path = null) => ({ spot, kind, level, path, fork: null, cd: 0, spent: 0, pulses: 0 });

test('the Tesla step waits for wave 7, then comes first in the Mesa', () => {
  const { g, t } = mesa();
  assert.ok(towerOpen(t, 'tesla'));
  t.bestWave = TESLA_FROM - 1;
  assert.equal(step('m-tesla').ready(goalContext(g, t)), false);
  t.bestWave = TESLA_FROM;
  const first = GOALS.find(x => x.town === 'mesa' && !g.shared.goals.done[x.id] && (!x.ready || x.ready(goalContext(g, t))));
  assert.equal(first.id, 'm-tesla');
});

test('its spotlight is on the free pad that reaches the most of the sky lane', () => {
  const { g, t } = mesa();
  const c = goalContext(g, t), spot = step('m-tesla').at(c).spot, spots = t.def.board.spots;
  assert.ok(skyReach(t, spot) > 0, 'the lit pad reaches the sky');
  for (let i = 0; i < spots.length; i++) if (!isPit(t, i) && fitsSpot(t, i, 'tesla')) assert.ok(skyReach(t, i) <= skyReach(t, spot) + 1e-9, 'pad ' + i + ' reaches more');
  // and the first free pad by number reaches less, so the choice matters on this board
  assert.ok(skyReach(t, c.freeSpot()) < skyReach(t, spot));
  // once that pad is taken it lights the next best one
  t.towers.push(tw(spot, 'tesla', 1));
  const next = step('m-tesla').at(goalContext(g, t)).spot;
  assert.notEqual(next, spot);
  assert.ok(skyReach(t, next) > 0);
});

test('a Tesla clears it, then a path, then the pirate airship', () => {
  const { g, t } = mesa();
  t.bestWave = TESLA_PATH_FROM;
  const c = () => goalContext(g, t);
  assert.equal(TESLA_ASK, 1);
  assert.equal(step('m-tesla').done(c()), false);
  t.towers.push(tw(0, 'tesla', 4));
  assert.equal(step('m-tesla').done(c()), true);
  t.towers.push(tw(1, 'tesla', 1));
  // the path step lights the highest Tesla with no path, and clears once one has a path
  assert.equal(step('m-teslapath').ready(c()), true);
  assert.equal(step('m-teslapath').at(c()).tower, 0);
  t.towers[0].level = 5; t.towers[0].path = 'a';
  assert.equal(step('m-teslapath').done(c()), true);
  assert.equal(step('m-pirate').done(c()), false);
  t.bestWave = 20;
  assert.equal(step('m-pirate').done(c()), true);
});

test('the strip in play shows the Tesla step at wave 7', () => {
  const { g, t } = mesa();
  t.bestWave = TESLA_FROM;
  const s = goalNow(g);
  assert.ok(s && s.id.startsWith('m-tesla'), 'strip shows ' + (s && s.id));
});

test('a board with no sky reaches nothing', () => {
  const g = newGame('no-sky', 'gulch');
  assert.equal(skyReach(g.towns.gulch, 0), 0);
});

// Radium Springs part 2a2: Radium's strip goes on past its Tesla step as the Mesa's does, a Tesla Coil to its path and
// then the wave-20 boss, so a newcomer stays for the first airship waves (tools/radium-newcomer.js)
test('Radium Springs asks for a Tesla path and its wave-20 boss after its Tesla step', () => {
  const R = TOWNS.radium.found, g = newGame('tesla-radium', 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = R.wave; g.town.coins = R.coins * 1.1; g.shared.charter.deeds = R.deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = 4;
  assert.ok(foundTown(g, 'radium')); g.go('radium');
  const t = g.towns.radium, c = () => goalContext(g, t);
  t.flags['open:tesla'] = true;
  const ids = GOALS.filter(x => x.town === 'radium').map(x => x.id);
  // after the guard on the road (part 3), the Tesla step, its path and the boss
  assert.deepEqual(ids.slice(0, 4), ['rs-guard', 'rs-tesla', 'rs-teslapath', 'rs-boss20'], 'right after the Tesla step');
  assert.equal(step('rs-teslapath').text, step('m-teslapath').text, 'the same words as in the Mesa');
  t.bestWave = TESLA_PATH_FROM - 1;
  t.towers.push(tw(0, 'tesla', 4));
  assert.equal(step('rs-teslapath').ready(c()), false);
  assert.equal(step('rs-boss20').ready(c()), false);
  t.bestWave = TESLA_PATH_FROM;
  assert.equal(step('rs-teslapath').ready(c()), true);
  assert.equal(step('rs-teslapath').at(c()).tower, 0);
  // the strip in play shows the path step once the Tesla is built
  g.shared.goals.done['rs-tesla'] = true; g.shared.goals.done['rs-guard'] = true;
  const s = goalNow(g);
  assert.ok(s && s.id.startsWith('rs-teslapath'), 'strip shows ' + (s && s.id));
  t.towers[0].level = 5; t.towers[0].path = 'a';
  assert.equal(step('rs-teslapath').done(c()), true);
  assert.equal(step('rs-boss20').done(c()), false);
  t.bestWave = 20;
  assert.equal(step('rs-boss20').done(c()), true);
});

// Seen twice (the Mesa, 2026.11.27-2, then Radium Springs, part 2a2): a town with airships whose strip stopped after its
// Tesla step left a newcomer's first airship waves to level-1 Teslas. Every town with a sky lane carries the three
// steps, in order, before its other steps.
test('every town with a sky lane asks for a Tesla, its path and the wave-20 boss, in that order', () => {
  const sky = Object.keys(TOWNS).filter(id => TOWNS[id].board && TOWNS[id].board.sky);
  assert.ok(sky.length >= 2, 'the Mesa and Radium Springs have a sky lane');
  for (const id of sky) {
    const mine = GOALS.filter(x => x.town === id);
    const tesla = mine.findIndex(x => x.kind === 'tesla'), path = mine.findIndex(x => x.text === step('m-teslapath').text);
    assert.ok(tesla >= 0, id + ' asks for a Tesla Coil');
    assert.equal(path, tesla + 1, id + ' asks for its path next');
    const boss = mine[path + 1];
    assert.ok(boss && boss.done({ bestWave: 20 }) && !boss.done({ bestWave: 19 }), id + ' then asks for wave 20');
  }
});

// The wave-20 step is a filler: while a Radium building waits to be opened (the Rocket Works behind the Radio Works'
// level 5), the strip shows the way to open it, and the boss step only when no lot is waiting (part 2a2: ahead of the
// opener it held the active player's Rocket Works past its hour on seed 4)
test('Radium\'s wave-20 step gives way to a building waiting to be opened', () => {
  const R = TOWNS.radium.found, g = newGame('tesla-radium-fill', 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = R.wave; g.town.coins = R.coins * 1.1; g.shared.charter.deeds = R.deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = 4;
  assert.ok(foundTown(g, 'radium')); g.go('radium');
  const t = g.towns.radium;
  assert.equal(step('rs-boss20').filler, true);
  t.bestWave = TESLA_PATH_FROM;
  for (const x of GOALS) if (x.town === 'radium' && x.id !== 'rs-boss20') g.shared.goals.done[x.id] = true;
  // every other step done and no lot waiting: the boss step shows
  let s = goalNow(g, false);
  assert.ok(s && s.id.startsWith('rs-boss20'), 'strip shows ' + (s && s.id));
  // with the Rocket Works step still open and its lot locked, the way to open it comes first
  delete g.shared.goals.done['rs-rockets'];
  s = goalNow(g, false);
  assert.ok(s && !s.id.startsWith('rs-boss20'), 'strip shows ' + (s && s.id));
});
