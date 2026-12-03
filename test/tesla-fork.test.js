// The Tesla Coil's level-20 fork (PLAN.md, second fork part 5, 2026-12-03): Sky Hunter aims at an airship in reach
// before any raider on the road and hits airships 3 times as hard; Ground Strike
// no longer reaches the sky and hits raiders on the road twice as hard. On top of either level-5 path, so the Tesla Coil has 4 ways to finish, like every
// other tower.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { upgradeTower, towerStats, forkNext, fight } from '../src/core/defense.js';
import { nextTowerUp } from '../src/core/automation.js';
import { FORKS, SKY, GROUND } from '../src/data/towers.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { migrate } from '../src/core/save.js';
import { options } from '../tools/balance.js';

const hold = t => Object.assign(t.waves, { phase: 'break', timer: 999, hold: true, foes: [], queue: [] });
const tower = (t, spot, level, path = 'b', fork = null) => { t.towers = t.towers.filter(x => x.spot !== spot); const x = { spot, kind: 'tesla', level, path: level >= 5 ? path : null, fork, cd: 0, spent: 0, pulses: 0 }; t.towers.push(x); return x; };
/* A straight test road along x with one pad 1.5 off its middle, and a vault that never falls. */
const straight = t => { t.def = { ...t.def, board: { ...t.def.board, road: [[0, 0], [60, 0]], vault: [61, 0], spots: [[30, 1.5]], pits: [], river: null } }; t.vault = { hp: 1e15, max: 1e15 }; };
const foe = (id, s, kind = 'raider') => ({ id, kind, lane: 0, hp: 1e9, max: 1e9, s, slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, brittle: 0, eat: 0 });
const battle = (t, foes) => Object.assign(t.waves, { phase: 'wave', timer: 1e9, queue: [], foes, shells: [], fires: [], hold: false, age: 0 });
const lost = f => 1e9 - f.hp;

test('a Tesla Coil at level 19 picks Sky Hunter or Ground Strike on either path, and keeps its path', () => {
  for (const path of ['a', 'b']) for (const fork of ['a', 'b']) {
    const g = newGame('tf1' + path + fork, 'gulch'), t = g.town; t.coins = 1e15; hold(t);
    const x = tower(t, 0, 19, path);
    assert.ok(forkNext(x));
    assert.equal(upgradeTower(g, t, 0), false, 'no fork named');
    assert.ok(upgradeTower(g, t, 0, fork));
    assert.equal(x.level, 20); assert.equal(x.fork, fork); assert.equal(x.path, path);
  }
  // a Tesla Coil raised past 20 before its fork shipped (old saves load every tower with fork null) picks with its next
  // level and keeps its levels; Auto-towers leaves the pick to the player
  const m = migrate({ v: 21, at: 0, game: { towns: { mesa: { towers: [{ spot: 2, kind: 'tesla', level: 24, path: 'b' }], waves: { phase: 'break', queue: [], foes: [] } } } } });
  const old = m.game.towns.mesa.towers[0];
  assert.equal(old.fork, null); assert.ok(forkNext(old));
  const g = newGame('tf2', 'gulch'), t = g.town; t.coins = 1e15; hold(t); t.towers = [{ ...old, cd: 0, spent: 0, pulses: 0 }];
  assert.equal(nextTowerUp(t).tower, null);
  assert.ok(upgradeTower(g, t, 2, 'a')); assert.equal(t.towers[0].level, 25); assert.equal(t.towers[0].fork, 'a');
});

test('Sky Hunter aims at an airship before a raider nearer the vault, and hits it 3 times as hard', () => {
  const play = fork => {
    const g = newGame('sky' + fork, 'gulch'), t = g.town; straight(t); t.towers = []; tower(t, 0, 20, 'b', fork);
    const r = foe(1, 30.8), a = foe(2, 29.4, 'airship'); battle(t, [r, a]);
    fight(g, t, .25);
    return { r, a, st: towerStats(t, t.towers[0]) };
  };
  const none = play(null), sky = play('a');
  assert.ok(lost(none.r) > 0 && lost(none.a) === 0, 'with no fork the raider nearest the vault first');
  assert.ok(lost(sky.a) > 0 && lost(sky.r) === 0, 'Sky Hunter the airship first');
  assert.ok(Math.abs(lost(sky.a) - sky.st.dmg * SKY.dmg) < 1e-3, 'and 3 times as hard');
  assert.ok(Math.abs(sky.st.dmg - none.st.dmg) < 1e-9, 'its hit on the road is the coil\'s');
  assert.equal(SKY.dmg, 3, 'the about line says 3 times');
});

test('Ground Strike hits raiders on the road twice as hard and never an airship', () => {
  const g = newGame('gs', 'gulch'), t = g.town; straight(t); t.towers = [];
  const none = towerStats(t, tower(t, 0, 20, 'a', null)), x = tower(t, 0, 20, 'a', 'b'), st = towerStats(t, x);
  assert.equal(st.air, false); assert.equal(none.air, true);
  assert.ok(Math.abs(st.dmg - none.dmg) < 1e-9, 'the same hit as the coil, doubled on the road');
  // an airship nearest the vault and two raiders on the road: the spark goes to the raiders only, each jump doubled too
  const a = foe(1, 30.8, 'airship'), r1 = foe(2, 30.2), r2 = foe(3, 29.6); battle(t, [a, r1, r2]);
  fight(g, t, .25);
  assert.equal(lost(a), 0, 'no airship');
  assert.ok(Math.abs(lost(r1) - st.dmg * GROUND.dmg) < 1e-3, 'the first raider twice as hard');
  assert.ok(Math.abs(lost(r2) - st.dmg * st.fall * GROUND.dmg) < 1e-3, 'and the jump');
  assert.equal(GROUND.dmg, 2, 'the about line says twice');
  // with only airships in reach it does nothing
  const b = foe(4, 30.5, 'airship'); battle(t, [b]); x.cd = 0;
  for (let i = 0; i < 8; i++) fight(g, t, .25);
  assert.equal(lost(b), 0);
});

test('the Tesla Coil\'s fork has its tip card, short words, and the bots weigh both sides', () => {
  const e = EXPLAINERS.find(x => x.id === 'fork-tesla');
  assert.ok(e && e.covers.includes('fork:tesla'));
  assert.ok(e.when({ forkTesla: 3 }) && !e.when({ forkTesla: null }));
  for (const k of ['a', 'b']) { assert.ok(FORKS.tesla[k].about.split(' ').length <= 10); assert.ok(!/Best at/.test(FORKS.tesla[k].about)); assert.ok(e.text.includes(FORKS.tesla[k].name)); }
  const g = newGame('tf5', 'gulch'), t = g.town; t.coins = 1e15; hold(t);
  tower(t, 0, 19, 'b');
  const ups = options(t).filter(o => o.up && o.spot === 0);
  assert.deepEqual(ups.map(o => o.path).sort(), ['a', 'b']);
});
