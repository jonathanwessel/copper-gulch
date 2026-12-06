// Clarity fix 8ai and 8aj (the words, the won outposts' labels, the map card's foot and the dots), from the fresh-eyes
// reads of the map shots of 2026.11.28-4 and 2026.11.29-1. The placement items went to box 8al.
import test from 'node:test';
import assert from 'node:assert/strict';
import { wonLabel, coinsCard, coinsStat, badgeRates } from '../src/ui/map.js';
import { CAPITAL_ABOUT } from '../src/data/capital.js';
import { wallUpsWords } from '../src/ui/lost.js';
import { textIssues } from '../tools/audit.js';

test('8ai (5): the card lines say what happens, not how it works', () => {
  // reworded by clarity fix 8av item 5 into the form every place card leads with
  assert.equal(CAPITAL_ABOUT, 'Buys goods from your towns for coins.'); // Words theme 2 part 2a: no Influence before the Capital is built
  assert.doesNotMatch(CAPITAL_ABOUT, /which/);
  // the wall counts upgrades, as the strip's "0 / 8 upgrades" does, never "8 times" (8 upgrades or 8 each?)
  const t = { lost: { ups: 0 } };
  assert.equal(wallUpsWords(t), '8 tower upgrades');
  t.lost.ups = 7; assert.equal(wallUpsWords(t), '1 more tower upgrade');
  for (const s of [CAPITAL_ABOUT, wallUpsWords({ lost: { ups: 3 } })]) { assert.deepEqual(textIssues(s), [], s); assert.doesNotMatch(s, /times/); }
});

test('8ai (4): a won outpost label has no wave word, a town keeps its wave', () => {
  assert.equal(wonLabel({ won: true, wave: 10 }), true);
  assert.equal(wonLabel({ won: false, wave: 10 }), false);
  assert.equal(wonLabel(null), false);
});

test('8ai (3): a town card reads its coins from the label\'s own words', () => {
  // the shots at three sizes are three games at three moments, so their rates differ; within one screen the card and
  // the label read one number from one place
  const infos = { gulch: { income: 14.2 }, drycreek: { income: 5.1, won: true, inPlay: true } }, r = badgeRates(19.3, infos);
  assert.equal(coinsCard(r, 'gulch'), coinsStat(r, 'gulch'));
  assert.equal('+' + r.nums.gulch + '/s', r.words.gulch);
});
