// Words theme 4 (fresh-eyes reads of 2026.12.07-8 and of this box's own shots): the Convention's tip card and its Perks
// section say one fact one way, the tip card does not repeat the Goal bar, the Legacy's coins row names its source, and
// no line reads as the old deeds coming back or adding to the Legacy after they are gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EXPLAINERS } from '../src/data/explainers.js';
import { conventionWords, charterWords, legacyAfterLabel } from '../src/ui/sheets.js';
import { LEGACY_PERKS } from '../src/data/legacy.js';
import { textIssues } from '../tools/audit.js';

const tip = EXPLAINERS.find(e => e.id === 'convention').text, newLife = EXPLAINERS.find(e => e.id === 'legacy').text;
const cw = conventionWords();

test('the tip card and the Perks sheet name the new start the same way', () => {
  for (const t of [tip, cw.reset]) {
    assert.match(t, /start over in Dry Creek\./, t);
    assert.doesNotMatch(t, /outpost|no other towns/, t);
  }
});

test('the tip card does not repeat the Goal bar', () => {
  assert.doesNotMatch(tip, /Tap Perks, then tap Call the Convention/);
});

test('the Legacy names its own source, and the gone deeds never read as coming back', () => {
  assert.match(legacyAfterLabel(0), /^Legacy /);
  assert.doesNotMatch(charterWords('Radium Springs').deed, /Legacy/);
  for (const t of [tip, cw.legacy, cw.keep]) assert.doesNotMatch(t, /on top of your deeds|Deeds come back/, t);
  assert.doesNotMatch(newLife, /^You called/);
  // Land Claims' line never reads as getting half your deeds (M7 part 3c changed its effect to more deeds from waves)
  assert.doesNotMatch(LEGACY_PERKS[0].b.about, /half/);
  for (const t of [tip, newLife, cw.reset, cw.keep, cw.legacy]) assert.deepEqual(textIssues(t), [], t);
});
