// Clarity fix 8ae: the old-waves bonus row on a tower's Damage breakdown. Drawn as the wave bar's gold number, it was
// still read as nothing a player knows after six wordings, so it folds behind a tap like a price's causes: the row keeps
// its gold number and its amount (a bonus never stacks out of sight), and a tap on it opens one short line of what it
// does. The wave card, which the gold wave number opens, says the same line from the same function.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { signCharter } from '../src/core/charter.js';
import { explainTower, oldWavesWords, oldWavesLabel } from '../src/core/explain.js';
import { OLD_GROUND } from '../src/core/defense.js';
import { waveInfo } from '../src/ui/wave.js';

const oldTown = () => {
  const g = newGame('8ae', 'gulch'), t = g.town;
  t.bestWave = 57; t.lifetime = 1e6;
  assert.ok(signCharter(g, t) > 0);
  g.step(.25);
  t.towers.push({ spot: 3, kind: 'crossbow', level: 1, path: null, cd: 0, spent: 0, pulses: 0 });
  return { g, t };
};

// Words theme 2 part 1b (2026-12-04): the open line was read as a rule book a fourth time, so the row names its source as
// its siblings do, with its amount and nothing to open. Seen red on the last release (the label and the line).
test('the old-waves row names its source like the rows beside it, with no line to open', () => {
  const { t } = oldTown(), rows = explainTower(t, t.towers[0]).dmg.rows, row = rows.find(r => r.old);
  assert.ok(row, 'the row is there');
  assert.equal(row.label, oldWavesLabel(t));
  assert.equal(row.label, 'Charter boost');
  assert.equal(row.words, undefined, 'no line under it');
  assert.ok(rows.indexOf(row) === rows.length - 1, 'last, since it multiplies what is above it');
});

test('the wave card says the same line while the bonus lasts, and not after', () => {
  const { t } = oldTown();
  Object.assign(t.waves, { phase: 'break', timer: 30, hold: false });
  assert.ok(waveInfo(t).lines.includes(oldWavesWords(t)));
  t.wave = t.record + 1;
  assert.ok(!waveInfo(t).lines.some(l => /times harder/.test(l)));
});
