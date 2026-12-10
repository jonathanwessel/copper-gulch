// Words theme 2 part 2b2 (2026-12-07): the raider card's reward, a tower's level row, the lost toast on the map and a
// town at its wall on the map label, each probed on the shots of 2026.12.07-4 first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { explainTower } from '../src/core/explain.js';
import { foeView } from '../src/ui/foe.js';
import { lostToast } from '../src/ui/lost.js';
import { stateWord, stateMark, stateBar } from '../src/ui/state.js';
import { textIssues } from '../tools/audit.js';

test('the raider card says what beating it pays, and when', () => {
  const g = newGame('w2b2a', 'gulch'), t = g.town;
  t.wave = 8;
  Object.assign(t.waves, { phase: 'wave', queue: [], hold: true, foes: [], fires: [], shells: [] });
  const f = { id: 7, kind: 'brute', lane: 0, hp: 50, max: 80, s: 6, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
  t.waves.foes.push(f);
  const w = foeView(t, f).worth;
  assert.match(w, /^You get \d+ coins? when it falls[.]$/);
  assert.doesNotMatch(w, /Worth/);
  assert.deepEqual(textIssues(w), [], w);
});

test('a level row names every level it adds', () => {
  const g = newGame('w2b2b', 'gulch');
  const row = L => explainTower(g.town, { kind: 'cannon', level: L }).dmg.rows.map(r => r.label);
  assert.deepEqual(row(1), ['Level 1']);
  assert.deepEqual(row(2), ['Level 1', 'Level 2']);
  assert.deepEqual(row(6), ['Level 1', 'Levels 2 to 6']);
});

test('the lost toast on the map says what a tap on the town shows, in one step', () => {
  const town = { def: { name: 'Thunder Mesa', short: 'Thunder Mesa', boss: 'wagon' }, lost: { why: 'vault', back: 18, wave: 20 }, wave: 18 };
  const s = lostToast(town, false, null, true);
  assert.equal(s, 'Thunder Mesa lost wave 20 and went back to wave 18. Tap Thunder Mesa to see what happened.');
  assert.doesNotMatch(s, /see it[.]/);
});

test('a town at its wall is On hold with an up mark, and its bar counts the upgrades', () => {
  const s = { state: 'hold', wall: [3, 8], needs: false };
  assert.equal(stateWord(s), 'On hold');
  assert.equal(stateMark(s), 'up');
  assert.equal(stateBar(s, 0), 3 / 8);
  const plain = { state: 'hold', wall: null, needs: true };
  assert.equal(stateMark(plain), 'pause');
  assert.equal(stateBar(plain, 0), null);
});
