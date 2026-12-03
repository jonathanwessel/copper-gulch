// Clarity fix 8bb (PLAN.md M6b), from the fresh-eyes read of the Mortar's fork: every fork's tip card opens with the
// same words, naming both sides (the title already says level 20; "is a choice of two" read as a manual), the two Choose buttons of a pick
// card stand level in landscape, and the goods strip's last chip says what it opens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXPLAINERS } from '../src/data/explainers.js';
import { FORKS } from '../src/data/towers.js';
import { TOWERS } from '../src/data/towers.js';

test('every fork tip card opens "Its next upgrade is" with both sides named', () => {
  const kinds = Object.keys(FORKS);
  assert.ok(kinds.length >= 5);
  for (const k of kinds) {
    const e = EXPLAINERS.find(x => x.covers.includes(k === 'still' ? 'fork' : 'fork:' + k));
    assert.ok(e, 'a tip card for the ' + k + ' fork');
    const [a, b] = Object.values(FORKS[k]).map(P => P.name);
    assert.ok(e.text.startsWith('Its next upgrade is ' + a + ' or ' + b + '. '), e.text);
    assert.doesNotMatch(e.text, /choice of two/);
    assert.ok(e.text.endsWith(' to pick.') && TOWERS[k].name.endsWith(e.text.slice(e.text.lastIndexOf('Tap the ') + 8, -9)), e.text);
  }
});

test('a pick card\'s rows keep their height in landscape, and the strip\'s last chip names goods', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /\.card > \.pathbar > \.option \{ display: grid; grid-template-columns: 1fr auto; align-items: center; align-content: start;/);
  const play = fs.readFileSync(new URL('../src/ui/play.js', import.meta.url), 'utf8');
  assert.ok(play.includes("more + (more === 1 ? ' more good' : ' more goods')"));
});
