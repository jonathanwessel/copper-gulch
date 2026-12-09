/* Words theme 8 (PLAN.md M7): the Perks sheet's other lines, from the fresh-eyes read of Words theme 7. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { newGame } from '../src/core/setup.js';
import { legacyFor, nextLegacyDeeds } from '../src/core/convention.js';
import { nodeExample, nodePrice, nodesTotal } from '../src/core/tree.js';
import { NODE_COST } from '../src/data/institutions.js';
import { CONVENTION } from '../src/data/convention.js';
import { legacyNextRow } from '../src/ui/sheets.js';

const offered = (deeds, seed) => {
  const g = newGame(seed, 'gulch');
  const t = g.towns[CONVENTION.town] || g.addTown(CONVENTION.town);
  t.bestWave = CONVENTION.wave; g.shared.charter.deeds = deeds;
  return g;
};

test('(1) the next Legacy is a have / need row of deeds, the need what a call pays one more Legacy at', () => {
  const g = offered(47, 'w8a');
  assert.equal(legacyFor(g), 4);
  assert.deepEqual(legacyNextRow(g), ['Deeds for 1 more Legacy', '47 / 50']);
  const h = offered(50, 'w8b');
  assert.equal(legacyFor(h), 5);
  assert.deepEqual(legacyNextRow(h), ['Deeds for 1 more Legacy', '50 / 60']);
  // the need is where the count pays one more
  h.shared.charter.deeds = 59; assert.equal(legacyFor(h), 5);
  h.shared.charter.deeds = 60; assert.equal(legacyFor(h), 6);
  assert.equal(nextLegacyDeeds(g), 50);
});

test('(6) the Capital Plans example keeps the share exactly, and its saving is the game own sum', () => {
  const g = newGame('w8c', 'gulch');
  const s = nodeExample(g, { statehouse: 'a' }, {});
  assert.deepEqual(s, { with: 39, without: 60, count: 30, saved: 312 });
  assert.equal(s.with / s.without, .65);
  // the one upgrade is a real price, and the saving is what the card's prices add up to
  assert.equal(nodePrice(g, NODE_COST.length - 1, { statehouse: 'a' }), s.with);
  assert.equal(s.saved, nodesTotal(g, {}) - nodesTotal(g, { statehouse: 'a' }));
  // with no share off there is nothing to show
  assert.equal(nodeExample(g, {}, {}), null);
});

test('(2, 4, 5) one deeds share line on the sheet, no pick sentence, the Capital card shows the price without, the Charter names its town', () => {
  const sheets = fs.readFileSync(new URL('../src/ui/sheets.js', import.meta.url), 'utf8');
  const cap = fs.readFileSync(new URL('../src/ui/capital.js', import.meta.url), 'utf8');
  assert.ok(sheets.includes("const h = !legacyLine.textContent || !conventionOffered(game);"), 'the Charter line shows only while the Legacy box hides its row');
  assert.ok(sheets.includes("for (const x of [line, dline]) if (x.hidden !== dup) x.hidden = dup;"), 'the Legacy box hides its rows by the same state');
  assert.ok(!sheets.includes('LEGACY_PICK_NOTE') && !sheets.includes('Picking costs no Legacy.'), 'no pick sentence');
  assert.ok(sheets.includes("sec('Charter · ' + town.def.name,"), 'the Charter heading names its town');
  assert.ok(!cap.includes('makes every upgrade cost') && !cap.includes('capPlans'), 'no share sentence over the tabs');
  assert.ok(cap.includes("'Influence', withoutWords(game, n))"), 'each upgrade price shows its price without the pick, under it');
});
