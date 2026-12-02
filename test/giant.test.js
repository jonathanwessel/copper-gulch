// The steam giant, Radium Springs' boss from wave 20 (PLAN.md M6b, Radium Springs part 2c): a slow walker in iron plates
// that take most of each hit, until at half health its boiler blows the plates off and it walks faster with little
// armor. The first boss (wave 10) stays the war wagon, as in Thunder Mesa, so every strategy's wave-10 gate is unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { startWave, fight, planWave, bossKind, nextBoss, bossWave, armorOf, speedOf, waveRun, fitsSpot } from '../src/core/defense.js';
import { FOES, STAGE_WORDS, STAGE_LINES, STAGE_AHEAD } from '../src/data/foes.js';
import { TOWNS } from '../src/data/towns/index.js';
import { GOALS } from '../src/data/goals.js';
import { FOE_ART } from '../src/art/foes.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { bossName } from '../src/ui/lost.js';
import { fightWords } from '../src/core/goals.js';
import { textIssues } from '../tools/audit.js';

const F = TOWNS.radium.found;
function radium(seed) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = F.wave; g.town.coins = F.coins * 1.1; g.shared.charter.deeds = F.deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = 4;
  assert.ok(foundTown(g, 'radium')); g.go('radium');
  return { g, t: g.towns.radium };
}
const tw = (spot, kind, level) => ({ spot, kind, level, path: level >= 5 ? 'a' : null, fork: null, cd: 0, spent: 0, pulses: 0 });
function on(t, kind, level, n) {
  const out = [];
  for (let i = 0; i < t.def.board.spots.length && out.length < n; i++) if (fitsSpot(t, i, kind)) out.push(tw(i, kind, level));
  return out;
}
/* Radium on wave w with only the boss on the road. */
function onRoad(seed, w = 20, towers = []) {
  const { g, t } = radium(seed);
  t.towers = towers; t.wave = w; t.waves.hold = false; t.waves.phase = 'break'; t.waves.timer = 0;
  assert.ok(startWave(g, t));
  t.waves.queue = [t.waves.queue.at(-1)];
  for (let i = 0; i < 20 && !t.waves.foes.length; i++) fight(g, t, .25);
  return { g, t, f: t.waves.foes[0] };
}

test('Radium meets the war wagon at wave 10 and the steam giant at every boss wave after, and no other town does', () => {
  const { t } = radium('sg1');
  assert.equal(bossKind(t, 10), 'wagon');
  assert.equal(planWave(t, 10, 'mixed').at(-1), 'wagon');
  for (const w of [20, 30, 40]) { assert.ok(bossWave(t, w)); assert.equal(bossKind(t, w), 'giant'); assert.equal(planWave(t, w, 'mixed').at(-1), 'giant'); }
  t.wave = 4; assert.equal(nextBoss(t), 'wagon'); assert.equal(bossName(t), 'war wagon');
  t.wave = 11; assert.equal(nextBoss(t), 'giant'); assert.equal(bossName(t), 'steam giant');
  for (const [id, d] of Object.entries(TOWNS)) if (id !== 'radium') assert.ok(d.boss !== 'giant' && !Object.values(d.bossAt || {}).includes('giant'), id);
});

test('the steam giant walks the road, and its plates take most of each hit until its stage', () => {
  const { g, t, f } = onRoad('sg2');
  assert.equal(f.kind, 'giant'); assert.equal(f.lane || 0, 0, 'on the road');
  const st = FOES.giant.stages[0];
  assert.ok(FOES.giant.armor >= .4 && st.armor < FOES.giant.armor / 2, 'heavy plates, then little armor');
  assert.ok(st.speed > 1, 'faster after');
  assert.equal(armorOf(f), FOES.giant.armor);
  f.hp = f.max * (st.at - .01); fight(g, t, .25);
  assert.equal(f.stage, 1); assert.equal(armorOf(f), st.armor);
  assert.ok(Math.abs(speedOf(f) - FOES.giant.speed * st.speed) < 1e-9);
  assert.equal(t.waves.foes.length, 1, 'it drops no raiders');
});

test('a few low towers let it through, and a solid defense brings it down: a gate, not a wall', () => {
  const play = towers => {
    const { g, t } = onRoad('sg3', 20, []);
    t.towers = towers(t);
    let leaked = false, fell = false;
    g.bus.on('leak', e => { if (e.boss) leaked = true; }); g.bus.on('kill', e => { if (e.kind === 'giant') fell = true; });
    for (let i = 0; i < 4 * 900 && t.waves.phase !== 'break'; i++) fight(g, t, .25);
    return { leaked, fell };
  };
  const weak = play(t => on(t, 'crossbow', 3, 2));
  assert.equal(weak.fell, false); assert.equal(weak.leaked, true);
  const strong = play(t => [...on(t, 'cannon', 18, 6), ...on(t, 'crossbow', 18, 12).slice(6)]);
  assert.equal(strong.fell, true);
});

test('the background battle plays the steam giant from a run', () => {
  const { t } = onRoad('sg4');
  t.waves.foes = []; t.waves.queue = ['giant'];
  t.towers = on(t, 'cannon', 18, 10);
  const run = waveRun(t);
  assert.ok(run.ev.some(e => e[1] === 'k' && e[2] === 'giant'), 'it fell in the run');
});

test('its words: the strip, the stage lines, the picture and the tip card', () => {
  const { t } = onRoad('sg5');
  assert.match(fightWords(t), /steam giant/);
  const step = GOALS.find(x => x.id === 'rs-boss20');
  assert.match(step.text, /steam giant/); assert.match(step.doneText, /Steam giant/);
  for (const s of [STAGE_WORDS.vent, STAGE_LINES.vent, STAGE_AHEAD.vent, step.text, step.doneText]) assert.deepEqual(textIssues(s), [], s);
  assert.equal(FOE_ART.giant.length, 12); for (const row of FOE_ART.giant) assert.equal(row.length, 12, row);
  const tip = EXPLAINERS.find(x => x.covers && x.covers.includes('boss:giant'));
  assert.ok(tip && tip.town === 'radium', 'a tip card in Radium');
  assert.deepEqual(textIssues(tip.text), []);
  assert.equal(tip.when({ wave: 18 }), false); assert.equal(tip.when({ wave: 19 }), true);
});
