// The Mortar's level-20 fork (PLAN.md M6b, second fork part 4, 2026-12-02): Barrage fires 3 softer shells at once
// that land in a row along the road, Shockwave fires slower and its blast throws the raiders it hits back along
// their road. On top of either level-5 path, so the Mortar has 4 ways to finish, like every tower but the Tesla Coil.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { upgradeTower, towerStats, forkNext, fight } from '../src/core/defense.js';
import { nextTowerUp } from '../src/core/automation.js';
import { FORKS, BARRAGE, PUSH } from '../src/data/towers.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { helper } from '../src/ui/coach.js';
import { options } from '../tools/balance.js';
import { migrate } from '../src/core/save.js';

const rich = g => { const t = g.town; t.coins = 1e15; for (const k of ['timber', 'copper', 'bricks', 'tools', 'planks', 'clay', 'ore']) { t.goods[k] = 1e12; t.sell[k] = false; } return t; };
const hold = t => Object.assign(t.waves, { phase: 'break', timer: 999, hold: true, foes: [], queue: [] });
const tower = (t, spot, kind, level, path = 'a', fork = null) => { t.towers = t.towers.filter(x => x.spot !== spot); const x = { spot, kind, level, path: level >= 5 ? path : null, fork, cd: 0, spent: 0, pulses: 0 }; t.towers.push(x); return x; };
/* A straight test road along x with one pit 3 off its middle (outside the Mortar's dead zone), and a vault that never falls. */
const straight = t => { t.def = { ...t.def, board: { ...t.def.board, road: [[0, 0], [60, 0]], vault: [61, 0], spots: [[30, 3]], pits: [0], river: null } }; t.vault = { hp: 1e15, max: 1e15 }; };
const foe = (id, s, extra = {}) => ({ id, kind: 'brute', lane: 0, hp: 1e9, max: 1e9, s, slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, brittle: 0, ...extra });
/* The battle on the test road with these raiders until the first volley has landed. */
const volley = (g, t, foes, shots = []) => {
  Object.assign(t.waves, { phase: 'wave', queue: [], foes, shells: [], fires: [], timer: 999, gap: 1, age: 0 });
  g.bus.on('shot', e => shots.push(e));
  for (let i = 0; i < 12; i++) { fight(g, t, .25); if (!i) shots.first = shots.length; } // the shells fly 1.5 seconds
  return shots;
};

test('a Mortar at level 19 picks Barrage or Shockwave on either path, and keeps its path', () => {
  for (const path of ['a', 'b']) for (const fork of ['a', 'b']) {
    const g = newGame('mf1' + path + fork, 'gulch'), t = rich(g); hold(t);
    const pit = t.def.board.pits[0], x = tower(t, pit, 'mortar', 19, path);
    assert.ok(forkNext(x));
    assert.equal(upgradeTower(g, t, pit), false, 'no fork named');
    assert.ok(upgradeTower(g, t, pit, fork));
    assert.equal(x.level, 20); assert.equal(x.fork, fork); assert.equal(x.path, path);
  }
  // a Mortar raised past 20 before this fork shipped (an old save: every tower loads with fork null) picks with its
  // next level and keeps its levels, and Auto-towers leaves it to the player
  const m = migrate({ v: 21, at: 0, game: { towns: { gulch: { towers: [{ spot: 3, kind: 'mortar', level: 24, path: 'b' }], waves: { phase: 'break', queue: [], foes: [] } } } } });
  assert.equal(m.game.towns.gulch.towers[0].fork, null);
  const g = newGame('mf1old', 'gulch'), t = rich(g); hold(t);
  const pit = t.def.board.pits[0], old = tower(t, pit, 'mortar', 24, 'b');
  assert.ok(forkNext(old));
  t.towers = [old];
  assert.equal(nextTowerUp(t).tower, null); assert.equal(nextTowerUp(t).needPath, 1);
  assert.ok(upgradeTower(g, t, pit, 'b')); assert.equal(old.level, 25); assert.equal(old.fork, 'b'); assert.equal(old.path, 'b');
});

test('each Mortar fork changes its stats as its card says', () => {
  const g = newGame('mf2', 'gulch'), t = rich(g), pit = t.def.board.pits[0];
  for (const path of ['a', 'b']) {
    const none = towerStats(t, tower(t, pit, 'mortar', 20, path)), ba = towerStats(t, tower(t, pit, 'mortar', 20, path, 'a')), sw = towerStats(t, tower(t, pit, 'mortar', 20, path, 'b'));
    for (const [s, F] of [[ba, FORKS.mortar.a], [sw, FORKS.mortar.b]]) for (const k of ['dmg', 'rate', 'range', 'splash']) assert.ok(Math.abs(s[k] - none[k] * (F[k] || 1)) < 1e-9, k);
    assert.equal(ba.barrage, BARRAGE.count); assert.ok(ba.dmg < none.dmg, 'Barrage: softer hits'); assert.equal(ba.push, 0);
    assert.equal(sw.push, PUSH.back); assert.ok(sw.rate < none.rate, 'Shockwave fires slower'); assert.equal(sw.barrage, 0);
    assert.equal(none.barrage, 0); assert.equal(none.push, 0);
    // a path's own power stays (Shrapnel's burning ground)
    assert.equal(ba.fire, none.fire); assert.equal(sw.fire, none.fire);
  }
});

test('a Barrage lands its 3 shells in a row along the road, the middle one where a single shell would', () => {
  const g = newGame('mf3', 'gulch'), t = rich(g); straight(t);
  const x = tower(t, 0, 'mortar', 20, 'a', 'a'), st = towerStats(t, x);
  const hit = [];
  g.bus.on('land', e => hit.push(e.at));
  const shots = volley(g, t, [foe(1, 30)]);
  const first = shots.slice(0, shots.first);
  assert.equal(first.length, 3);
  const xs = first.map(e => e.to[0]).sort((a, b) => a - b), gap = BARRAGE.gap * st.splash;
  assert.ok(Math.abs(xs[1] - 30) < 1e-6, 'the middle shell on the raider (it stands still)');
  assert.ok(Math.abs(xs[2] - xs[1] - gap) < 1e-6 && Math.abs(xs[1] - xs[0] - gap) < 1e-6, 'a blast and a bit apart: ' + xs.join(', '));
  assert.ok(first.every(e => Math.abs(e.to[1]) < 1e-9), 'every shell on the road');
  assert.ok(hit.length >= 3, 'all three land');
  // a single shell (no fork) fires one
  const g2 = newGame('mf3b', 'gulch'), t2 = rich(g2); straight(t2); tower(t2, 0, 'mortar', 20, 'a');
  assert.equal(volley(g2, t2, [foe(1, 30)]).first, 1);
  // near the road's start the shell behind is kept on the road, never before it
  const g3 = newGame('mf3c', 'gulch'), t3 = rich(g3); straight(t3); t3.def.board.spots[0] = [3, 3]; tower(t3, 0, 'mortar', 20, 'a', 'a');
  assert.ok(volley(g3, t3, [foe(1, 1.5)]).filter(e => e.spot === 0).every(e => e.to[0] >= 0));
});

test('a Barrage spreads its hits: it beats a single shell on a long row of raiders, and loses to it on one raider', () => {
  const dealt = (fork, foes) => {
    const g = newGame('mf4' + fork + foes.length, 'gulch'), t = rich(g); straight(t);
    tower(t, 0, 'mortar', 20, 'a', fork);
    volley(g, t, foes);
    return foes.reduce((a, f) => a + (1e9 - f.hp), 0);
  };
  const row = () => Array.from({ length: 11 }, (_, i) => foe(i + 1, 25 + i)), one = () => [foe(1, 30)];
  const ra = dealt('a', row()), rn = dealt(null, row());
  assert.ok(ra > rn * 1.1, 'the row ' + ra + ' ' + rn);
  assert.ok(dealt('a', one()) < dealt(null, one()) * .7, 'the lone raider');
});

test('a Shockwave throws the raiders it hits back along their road, a boss less far, once in a while', () => {
  const g = newGame('mf5', 'gulch'), t = rich(g); straight(t);
  tower(t, 0, 'mortar', 20, 'a', 'b');
  const a = foe(1, 30), b = foe(2, 30.5, { kind: 'wagon' }), far = foe(3, 50);
  volley(g, t, [a, b, far]);
  assert.ok(Math.abs(a.s - (30 - PUSH.back)) < 1e-9, 'thrown back ' + a.s);
  assert.ok(Math.abs(b.s - (30.5 - PUSH.back * PUSH.boss)) < 1e-9, 'the boss less far ' + b.s);
  assert.equal(far.s, 50, 'one out of the blast stays');
  assert.ok(a.pushT > 0);
  // a shell landing on it within PUSH.again seconds of a throw hurts it but does not throw it again; after that it does
  const land = () => { t.towers = []; t.waves.shells = [{ spot: 0, by: 'mortar', at: [a.s, 0], t: .01, dmg: 10, splash: .5, fire: false, push: PUSH.back }]; const s1 = a.s, hp1 = a.hp; fight(g, t, .25); return { moved: s1 - a.s, hurt: hp1 - a.hp }; };
  a.pushT = PUSH.again - .5; let r = land();
  assert.ok(r.hurt > 0 && r.moved === 0, 'not thrown twice in ' + PUSH.again + ' s');
  a.pushT = 0; r = land();
  assert.ok(Math.abs(r.moved - PUSH.back) < 1e-9, 'thrown again after');
  // never thrown back past the road's start
  const g2 = newGame('mf5b', 'gulch'), t2 = rich(g2); straight(t2); t2.def.board.spots[0] = [3, 3]; tower(t2, 0, 'mortar', 20, 'a', 'b');
  const c = foe(1, .4); volley(g2, t2, [c]); assert.ok(c.s >= 0);
  // without the fork nobody moves
  const g3 = newGame('mf5c', 'gulch'), t3 = rich(g3); straight(t3); tower(t3, 0, 'mortar', 20, 'a');
  const d = foe(1, 30); volley(g3, t3, [d]); assert.equal(d.s, 30);
});

test('the Mortar fork has its tip card, and the bots weigh both sides', () => {
  const e = EXPLAINERS.find(x => x.id === 'fork-mortar');
  assert.ok(e && e.covers.includes('fork:mortar'));
  for (const f of Object.values(FORKS.mortar)) { assert.ok(e.text.includes(f.name)); assert.ok(f.about.split(/\s+/).length <= 10); }
  const g = newGame('mf6', 'gulch'), t = rich(g); hold(t);
  const pit = t.def.board.pits[0]; tower(t, pit, 'mortar', 19);
  assert.equal(helper(t).forkMortar, pit);
  const ups = options(t).filter(o => o.up && o.spot === pit);
  assert.deepEqual(ups.map(o => o.path).sort(), ['a', 'b']);
  assert.ok(ups.every(o => o.value > 0));
});
