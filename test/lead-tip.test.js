// Polish judgment part 2b: a lit button. After a first loss the strip's step points at a tower until its one upgrade is
// made, then at Resume waves, from the same function as the wall's step, so the held Resume waves never leads while the
// strip still counts 0 / 1 tower upgrade (retry-tip). And a tip card's spotlight leads the top bar as the goal does:
// the play screen asks the coach what it names (shell.tipAt, passed in by main.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RESUME_LOST, RESUME_WALL, WALL_UPS, goalNow, goalContext } from '../src/core/goals.js';
import { newGame } from '../src/core/setup.js';
import { fall, buildTower, towerAt, setHold } from '../src/core/defense.js';
import { GOODS } from '../src/data/goods.js';

const rich = t => { t.coins = 1e12; for (const k of Object.keys(GOODS)) t.goods[k] = 1e9; };
const lose = (g, t) => { t.wave = 12; t.bestWave = 12; t.waves.phase = 'wave'; fall(g, t, 'boss'); };

test('after a first loss the step points at a tower until one upgrade is made, then at Resume waves', () => {
  const g = newGame('lead-tip', 'gulch'), t = g.town; rich(t);
  const spot = t.def.board.spots.findIndex((s, i) => !towerAt(t, i) && buildTower(g, t, i, 'crossbow'));
  assert.ok(spot >= 0, 'built a tower');
  lose(g, t);
  assert.equal(goalNow(g), RESUME_LOST);
  assert.deepEqual(RESUME_LOST.at(goalContext(g, t)), { tower: spot }, 'a tower while the strip counts 0 / 1');
  t.lost.ups = 1;
  assert.deepEqual(RESUME_LOST.at(goalContext(g, t)), { el: '#holdWaves' }, 'then Resume waves');
});

test('with no tower to upgrade the step points at Resume waves', () => {
  const g = newGame('lead-tip2', 'gulch'), t = g.town; rich(t);
  lose(g, t);
  assert.equal(t.towers.length, 0);
  assert.deepEqual(RESUME_LOST.at(goalContext(g, t)), { el: '#holdWaves' });
});

test('the first loss and the wall point the same way, each up to its own count', () => {
  const g = newGame('lead-tip3', 'gulch'), t = g.town; rich(t);
  t.def.board.spots.findIndex((s, i) => !towerAt(t, i) && buildTower(g, t, i, 'crossbow'));
  lose(g, t);
  const c = goalContext(g, t);
  for (const ups of [0, 1, WALL_UPS - 1, WALL_UPS]) {
    t.lost.ups = ups;
    assert.equal('tower' in RESUME_LOST.at(c), ups < 1, 'first loss at ' + ups);
    assert.equal('tower' in RESUME_WALL.at(c), ups < WALL_UPS, 'wall at ' + ups);
  }
  setHold(g, t, false);
});

test('the play screen leads with a tip card\'s spotlight, and main.js passes the coach\'s target in', () => {
  const play = fs.readFileSync(new URL('../src/ui/play.js', import.meta.url), 'utf8');
  const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(play, /shell\.tipAt\(\)/, 'play.js asks for the tip\'s target');
  assert.match(main, /tipAt:\s*\(\)\s*=>\s*\(?CG\.coach/, 'main.js passes it from the coach');
});
