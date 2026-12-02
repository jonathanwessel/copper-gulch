// Clarity fix 8ae: the old-waves bonus row on a tower's Damage breakdown. Drawn as the wave bar's gold number, it was
// still read as nothing a player knows after six wordings, so it folds behind a tap like a price's causes: the row keeps
// its gold number and its amount (a bonus never stacks out of sight), and a tap on it opens one short line of what it
// does. The wave card, which the gold wave number opens, says the same line from the same function.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { signCharter } from '../src/core/charter.js';
import { explainTower, oldWavesWords, oldWavesLine, oldWavesLabel, oldWavesUntil } from '../src/core/explain.js';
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

test('the old-waves row carries one short line of what it does', () => {
  const { t } = oldTown(), row = explainTower(t, t.towers[0]).dmg.rows.find(r => r.old);
  assert.ok(row, 'the row is there');
  // clarity fix 8an: the label names the bonus, and the open line says only how long it lasts, from the wave card's source
  assert.equal(row.words, oldWavesLine(t));
  assert.equal(row.label, oldWavesLabel(t));
  assert.match(row.label, new RegExp(OLD_GROUND.dmg + ' times harder'));
  assert.ok(oldWavesWords(t).includes(oldWavesUntil(t)) && row.words.includes(oldWavesUntil(t)), 'one source for how long');
  assert.doesNotMatch(row.words, /times harder/, 'the line never says the label again');
  // clarity fix 8ar: it said only when the bonus ends, never why the towers hit harder
  assert.match(row.words, /^This wave is below your best[.] /, 'says why');
  assert.ok(row.words.split(' ').length <= 12, 'short');
  assert.doesNotMatch(row.words, /[;:]/);
});

test('the wave card says the same line while the bonus lasts, and not after', () => {
  const { t } = oldTown();
  Object.assign(t.waves, { phase: 'break', timer: 30, hold: false });
  assert.ok(waveInfo(t).lines.includes(oldWavesWords(t)));
  t.wave = t.record + 1;
  assert.ok(!waveInfo(t).lines.some(l => /times harder/.test(l)));
});
