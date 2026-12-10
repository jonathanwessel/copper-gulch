/* Evaluation 3 fix 3d (PLAN.md M8, REVIEW.md theme 3): the Convention read as a loss. The Perks sheet now says where
   Legacy comes from and lists what goes and what stays, side by side, and each perk pair's heading names which perk of
   yours it is, so a picked pair above an open one never reads as a swap. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { legacyFor, callConvention } from '../src/core/convention.js';
import { CONVENTION } from '../src/data/convention.js';
import { DEEDS, PERKS } from '../src/data/perks.js';
import { LEGACY_PERKS } from '../src/data/legacy.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { conventionWords, conventionLists, pairHead, PAIR_PICK } from '../src/ui/sheets.js';
import { textIssues } from '../tools/audit.js';

const offered = (deeds, seed) => {
  const g = newGame(seed, 'gulch');
  const t = g.towns[CONVENTION.town] || g.addTown(CONVENTION.town);
  t.bestWave = CONVENTION.wave; g.shared.charter.deeds = deeds;
  return g;
};

test('the sheet and the tip card say where Legacy comes from, from the call own rate', () => {
  const g = offered(45, 'cl1'), cw = conventionWords(), tip = EXPLAINERS.find(e => e.id === 'convention').text;
  for (const t of [cw.source, tip]) assert.match(t, new RegExp('Every ' + CONVENTION.perDeeds + ' deeds you hold give 1 Legacy'), t);
  // the rate the line names is the one the call pays
  assert.equal(legacyFor(g), Math.floor(45 / CONVENTION.perDeeds));
  for (const t of [cw.reset, cw.source, tip]) assert.deepEqual(textIssues(t), [], t);
});

test('the Gone list names every big thing a call resets, and the deeds and the Legacy in one unit', () => {
  const g = offered(45, 'cl2'), { gone, keep } = conventionLists(g);
  assert.equal(gone[0], '45 deeds · ' + Math.round(DEEDS.income * 100 * 45) + '% more coins');
  assert.equal(keep[0], '4 Legacy · 100% more coins');
  // what callConvention resets (GDD.md, What it resets), each named in the list
  const all = gone.join(' ');
  for (const w of ['town', 'outpost', 'Coins', 'Influence', 'Research', 'laws', 'shares', 'Capital', 'Airfield', 'deed perks']) assert.match(all, new RegExp(w), w);
  // and what it keeps: the Legacy's two shares, the perk pairs it opens, badges, stats and settings
  assert.deepEqual(keep.slice(1), ['100% more deeds from waves', '2 Legacy perks to pick', 'Badges and stats', 'Settings']);
  for (const t of [...gone, ...keep]) assert.deepEqual(textIssues(t), [], t);
  // a short list: no item longer than a phone's half column holds in two lines
  for (const t of [...gone, ...keep]) assert.ok(t.length <= 30, t);
});

test('the coins once the deeds come back are the game own factor, deeds and Legacy multiplied', () => {
  const g = offered(45, 'cl4'), t = g.towns[CONVENTION.town];
  assert.equal(conventionLists(g).again, 'With 45 deeds again, you make 100% more coins than now.');
  g.systems.forEach(s => s.load && s.load(t, g));
  const before = t.mods.factor('income');
  // the deeds are in it, as the line's "45 deeds" counts them
  assert.equal(t.mods.explain('income').parts.find(p => p.source === 'Deeds').mul, 1 + DEEDS.income * 45);
  // the same deeds and the Legacy the call pays, in the same town: the factor the line names
  g.shared.legacy.held = legacyFor(g); g.systems.forEach(s => s.load && s.load(t, g));
  assert.equal(Math.round((t.mods.factor('income') / before - 1) * 100), 100);
  assert.deepEqual(textIssues(conventionLists(g).again), []);
  // no deeds held, no line
  assert.equal(conventionLists(offered(0, 'cl5')).again, '');
});

test('the lists follow the call: what the call keeps is what the new life holds', () => {
  const g = offered(52, 'cl3'), { keep } = conventionLists(g);
  const n = legacyFor(g);
  assert.equal(keep[0], n + ' Legacy · ' + n * 25 + '% more coins');
  callConvention(g);
  assert.equal(g.shared.legacy.held, n);
  // the deeds, the towns but Dry Creek, Influence and the purse are gone, as the list says
  assert.equal(g.shared.charter.deeds, 0);
  assert.deepEqual(Object.keys(g.towns), [CONVENTION.start]);
  // a later call's list counts the Legacy held too
  g.shared.charter.deeds = 45; const t = g.towns[CONVENTION.town] || g.addTown(CONVENTION.town); t.bestWave = CONVENTION.wave;
  assert.equal(conventionLists(g).keep[0], (n + 4) + ' Legacy · ' + (n + 4) * 25 + '% more coins');
});

test('a pair heading names which perk of yours it is, in every state, on deed and Legacy perks alike', () => {
  assert.equal(pairHead(0, 'a'), 'Your first deed perk · Picked');
  assert.equal(pairHead(1, 'open', '', 'Legacy'), 'Your second Legacy perk · ' + PAIR_PICK);
  assert.equal(pairHead(2, 'locked', '3 deeds'), 'Your third deed perk · Needs 3 deeds');
  // every pair of either list has an ordinal, and no heading is the bare "Your perk" that read as a swap
  for (const n of [PERKS.length, LEGACY_PERKS.length]) for (let i = 0; i < n; i++) for (const st of ['a', 'b', 'open', 'locked']) {
    const h = pairHead(i, st, 'x', n === PERKS.length ? 'deed' : 'Legacy');
    assert.doesNotMatch(h, /undefined|^Your perk/, h);
    assert.deepEqual(textIssues(h), [], h);
  }
});
