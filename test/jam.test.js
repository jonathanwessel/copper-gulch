// Radium Springs, part 2b (PLAN.md M6b): the static field, as Jammers. A Jammer rides the road from waves.jamFrom, every
// waves.jamEvery-th raider, only in a town that sends them (Radium Springs). Every JAM.every seconds it sends a pulse
// that stops each tower within JAM.reach from firing for JAM.seconds; a tower farther off keeps firing, a frozen Jammer
// sends nothing, and no tower stays jammed after the wave. The raider card, the tower card and the background battle
// all read the same state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { planWave, jamWave, wavesOf, fight, waveRun, startWave, foeStatus, jamLeft, lanesOf } from '../src/core/defense.js';
import { pointAt, dist } from '../src/core/path.js';
import { STEP } from '../src/core/clock.js';
import { TOWNS, TOWN_ORDER } from '../src/data/towns/index.js';
import { FOES, WAVE_TYPES, JAM } from '../src/data/foes.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { foeView, foeLines, jamWords } from '../src/ui/foe.js';
import { waveLines } from '../src/ui/wave.js';
import { textIssues } from '../tools/audit.js';

const F = TOWNS.radium.found;
function radium(seed) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = F.wave; g.town.coins = F.coins * 1.1; g.shared.charter.deeds = F.deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = 4;
  assert.ok(foundTown(g, 'radium')); g.go('radium');
  return g;
}
const tower = (spot, kind = 'crossbow', level = 10) => ({ spot, kind, level, path: 'a', fork: null, cd: 0, spent: 1, pulses: 0 });
/* A raider of `kind` on the road at s, frozen in place when `hold` (so it stays in reach), with health that lasts. */
function put(t, kind, s, hold = false) {
  const f = { id: t.waves.nextId++, kind, lane: 0, hp: 1e9, max: 1e9, s, slow: 0, slowT: 0, frozenT: hold ? 1e6 : 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
  t.waves.foes.push(f); return f;
}
/* The road point nearest a pad, and its distance along the road. */
function nearest(t, spot) {
  const road = lanesOf(t)[0], p = t.def.board.spots[spot];
  let best = 0, bd = Infinity;
  for (let s = 0; s <= road.length; s += .05) { const d = dist(pointAt(road, s), p); if (d < bd) { bd = d; best = s; } }
  return { s: best, d: bd };
}

test('only Radium Springs sends Jammers, every jamEvery-th raider from jamFrom, never in an airship\'s place', () => {
  assert.deepEqual(TOWN_ORDER.filter(id => TOWNS[id].waves && TOWNS[id].waves.jamEvery), ['radium']);
  const g = radium('jam1'), t = g.town, W = wavesOf(t);
  assert.ok(W.jamFrom > 10, 'after the first boss wave, so every strategy\'s wave-10 gate is the road\'s alone');
  for (let w = 1; w < W.jamFrom; w++) for (const type of Object.keys(WAVE_TYPES)) assert.ok(!planWave(t, w, type).includes('jammer'), 'wave ' + w);
  for (let w = W.jamFrom; w < W.jamFrom + 20; w++) {
    assert.ok(jamWave(t, w));
    const q = planWave(t, w, 'mixed');
    q.forEach((k, i) => { if (k === 'jammer') assert.equal((i + 1) % W.jamEvery, 0, 'wave ' + w + ' place ' + i); });
    assert.ok(q.includes('jammer'), 'wave ' + w);
    assert.ok(q.includes('airship'), 'its airships still fly, wave ' + w);
  }
  // the other towns never do; seen red: Jammers set on the Gulch's waves bring them there
  for (const id of ['gulch', 'ridge', 'falls', 'mesa']) for (let w = 1; w <= 60; w++) assert.ok(!planWave(g.towns[id], w, 'mixed').includes('jammer'), id + ' ' + w);
  const gu = g.towns.gulch, d = gu.def;
  gu.def = { ...d, waves: { ...(d.waves || {}), jamEvery: 4, jamFrom: 3 } };
  try { assert.ok(planWave(gu, 6, 'mixed').includes('jammer')); } finally { gu.def = d; }
});

test('a Jammer\'s pulse stops the towers in its reach for JAM.seconds, and they fire again after; towers farther off keep firing', () => {
  const g = radium('jam2'), t = g.town, B = t.def.board;
  // a pad by the road, its nearest road point, and a pad well out of the pulse's reach from there that still reaches the road
  const pads = B.spots.map((_, i) => i).filter(i => !B.pits.includes(i));
  const near = pads.map(i => ({ i, ...nearest(t, i) })).filter(x => x.d < 2.1).sort((a, b) => a.d - b.d)[0];
  const at = pointAt(lanesOf(t)[0], near.s);
  const far = pads.map(i => ({ i, ...nearest(t, i) })).find(x => x.i !== near.i && dist(B.spots[x.i], at) > JAM.reach + .3 && x.d < 2.1);
  assert.ok(near && far, 'two pads to test with');
  t.towers = [tower(near.i), tower(far.i)];
  Object.assign(t.waves, { phase: 'wave', queue: [], foes: [], shells: [], fires: [], timer: 99, type: 'mixed', gap: 1 });
  put(t, 'raider', near.s, true); put(t, 'raider', far.s, true);
  const jammer = put(t, 'jammer', near.s); jammer.jamCd = STEP / 2;
  const shots = [], jams = [];
  g.bus.on('shot', e => { if (e.town === t.id) shots.push([t.waves.age, e.spot]); });
  g.bus.on('jam', e => { if (e.town === t.id) jams.push(e); });
  fight(g, t, STEP);
  assert.equal(jams.length, 1, 'one pulse');
  assert.deepEqual(jams[0].spots, [near.i], 'it jams only the tower in its reach');
  // the step it lands in counts toward the jam
  assert.ok(Math.abs(jamLeft(t.towers[0]) - (JAM.seconds - STEP)) < 1e-9 && jamLeft(t.towers[1]) === 0, String(jamLeft(t.towers[0])));
  jammer.frozenT = 1e6; // hold it in place, and a frozen Jammer sends no more pulses
  shots.length = 0;
  for (let n = 0; n < (JAM.seconds - .5) / STEP; n++) fight(g, t, STEP);
  assert.ok(!shots.some(s => s[1] === near.i), 'the jammed tower holds its fire');
  assert.ok(shots.some(s => s[1] === far.i), 'the tower out of reach keeps firing');
  assert.equal(jams.length, 1, 'no pulse while frozen');
  for (let n = 0; n < 1.5 / STEP; n++) fight(g, t, STEP);
  assert.equal(jamLeft(t.towers[0]), 0);
  assert.ok(shots.some(s => s[1] === near.i), 'it fires again once the jam ends');
});

test('the cards read one state: the raider card names the jam, the wave card the Jammers, and no jam lasts past the wave', () => {
  const g = radium('jam3'), t = g.town;
  const f = put(t, 'jammer', 3);
  assert.ok(foeStatus(t, f).effects.some(e => e.key === 'jam'));
  const v = foeView(t, f);
  assert.ok(v.effects.some(e => e.key === 'jam' && e.word && e.left === ''));
  for (const line of foeLines(t, f)) assert.deepEqual(textIssues(line), [], line);
  assert.ok(!foeStatus(t, put(t, 'raider', 3)).effects.some(e => e.key === 'jam'), 'a plain raider jams nothing');
  assert.equal(jamWords(2.2), 'Fires again in 3 sec');
  assert.equal(jamWords(.1), 'Fires again in 1 sec');
  // the Jammer's own card says once how long a tower stays jammed (clarity fix 8aw)
  assert.equal(v.effects.find(e => e.key === 'jam').word, 'Jams towers for ' + JAM.seconds + ' sec, every ' + JAM.every + ' sec');
  // the wave card of a wave that brings them names them; one before does not
  t.waves.phase = 'break'; t.waves.foes = [];
  t.wave = wavesOf(t).jamFrom - 1; assert.ok(!waveLines(t).join(' ').includes('Jammers'));
  t.wave = wavesOf(t).jamFrom; assert.ok(waveLines(t).join(' ').includes('Jammers'), waveLines(t).join(' | '));
  // a wave that ends leaves no tower jammed through the break
  t.towers = [tower(0)]; t.towers[0].jamT = 2;
  Object.assign(t.waves, { phase: 'wave', queue: [], foes: [], shells: [], fires: [], timer: 0 });
  fight(g, t, STEP);
  assert.equal(t.waves.phase, 'break'); assert.equal(jamLeft(t.towers[0]), 0);
});

test('the background battle counts the jam: a wave with Jammers against the same towers goes worse with the pulse on', () => {
  const play = reach => {
    const g = radium('jam4'), t = g.town, B = t.def.board;
    t.towers = B.spots.map((_, i) => i).filter(i => !B.pits.includes(i)).slice(0, 5).map(i => tower(i, 'crossbow', 6));
    t.wave = 16; t.waves.phase = 'break'; t.waves.timer = 0;
    const keep = JAM.reach; JAM.reach = reach;
    try { assert.ok(startWave(g, t)); assert.ok(t.waves.queue.includes('jammer')); return waveRun(t); } finally { JAM.reach = keep; }
  };
  const on = play(JAM.reach), off = play(0);
  const leaked = r => r.ev.filter(e => e[1] === 'l').length, dealt = r => Object.values(r.dealt).reduce((a, b) => a + b, 0);
  assert.ok(leaked(on) > leaked(off) || on.age > off.age + 1, `with the pulse ${leaked(on)} through in ${on.age.toFixed(1)} s, without ${leaked(off)} in ${off.age.toFixed(1)} s`);
  assert.ok(dealt(on) <= dealt(off) + 1e-6 || leaked(on) > leaked(off));
});

test('the Jammer has its explainer, spotlit on the Jammer itself, in plain words', () => {
  const e = EXPLAINERS.find(x => x.covers.includes('jam'));
  assert.ok(e && e.town === 'radium');
  assert.ok(e.when({ jamOut: 4 }) && !e.when({ jamOut: null }));
  assert.deepEqual(e.at({ jamOut: 4 }), { foe: 4, reach: true });
  assert.deepEqual(textIssues(e.text), []);
  assert.ok(e.text.includes(JAM.seconds + ' sec.'), 'the card form, Words theme 2 part 1a'); // the voice reads it as seconds (test/words2a.test.js)
  assert.doesNotMatch(e.text, /is coming/, 'what it does, not a story (clarity fix 8aw)');
  assert.ok(FOES.jammer.jam && !FOES.jammer.boss && !FOES.jammer.air);
});

test('the vault card lists the Jammer only where Jammers come', async () => {
  const { explainVault } = await import('../src/core/explain.js');
  const g = radium('jam5');
  assert.ok(explainVault(g.towns.radium).raiders.some(r => r.kind === 'jammer'));
  for (const id of ['gulch', 'ridge', 'falls', 'mesa']) assert.ok(!explainVault(g.towns[id]).raiders.some(r => r.kind === 'jammer'), id);
});
