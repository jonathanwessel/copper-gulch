// Legacy perks (M7, the top layer part 2b, src/core/legacy.js, src/data/legacy.js): pairs picked once the empire holds
// their Legacy, cleared by each Convention, kept by the save (with a migration from v38). Old Trails and Land Claims
// change the founding rule every reader shares (foundRule); Capital Plans takes a share off every Capital upgrade's
// Influence for the life and Old Favors pays its Influence once a life.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, decode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { foundCapital } from '../src/core/capital.js';
import { canFound, nextTowns, foundRule } from '../src/core/empire.js';
import { lockedRules } from '../src/core/map.js';
import { nextStep } from '../src/core/goals.js';
import { callConvention } from '../src/core/convention.js';
import { legacyState, legacyToPick, pickLegacy, legacyPick, legacyDeedsPick, legacyPickDeeds } from '../src/core/legacy.js';
import { deedStep, deedParts } from '../src/core/charter.js';
import { DEEDS } from '../src/data/perks.js';
import { legacyDeedWords, legacyDeedsMore } from '../src/ui/sheets.js';
import { tabs, dots } from '../src/core/reveal.js';
import { founded, foundCost, foundInstitution, nodeCost, nodePrice, nodeBlock, buyNode } from '../src/core/tree.js';
import { NODE_COST, INSTITUTIONS } from '../src/data/institutions.js';
import { LEGACY_PERKS, LEGACY_PERK } from '../src/data/legacy.js';
import { TOWNS } from '../src/data/towns/index.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { CONVENTION } from '../src/data/convention.js';

/* A new life with `held` Legacy, in Dry Creek. */
function life(held = 4, seed = 'lg') {
  const g = newGame(seed);
  g.shared.legacy.held = held; g.shared.legacy.calls = 1;
  return g;
}

test('a pair opens at its Legacy, takes one pick, and a first life sees none', () => {
  const first = newGame('lg0');
  assert.equal(legacyToPick(first), 0);
  for (const p of LEGACY_PERKS) assert.equal(legacyState(first, p.id), 'locked');
  assert.equal(tabs(first, first.towns.drycreek).perks, false, 'no Perks in a first life before the charter');
  const g = life(LEGACY_PERK.trails.need);
  assert.equal(legacyState(g, 'trails'), 'open');
  assert.equal(legacyState(g, 'statehouse'), LEGACY_PERK.statehouse.need <= LEGACY_PERK.trails.need ? 'open' : 'locked');
  assert.equal(tabs(g, g.towns.drycreek).perks, true, 'Perks shows in Dry Creek in a new life');
  assert.equal(dots(g, g.towns.drycreek).perks, true, 'and calls with its dot while a pair waits');
  assert.equal(pickLegacy(g, 'statehouse', 'a'), LEGACY_PERK.statehouse.need <= LEGACY_PERK.trails.need);
  assert.equal(pickLegacy(g, 'trails', 'c'), false);
  assert.equal(pickLegacy(g, 'trails', 'b'), true);
  assert.equal(pickLegacy(g, 'trails', 'a'), false, 'a pick stays');
  assert.equal(legacyState(g, 'trails'), 'b');
  const four = life(4);
  assert.equal(legacyToPick(four), LEGACY_PERKS.length, 'the first call pays 4, so every pair is open');
});

test('Old Trails: every town not yet founded needs 10 fewer waves, on every screen alike', () => {
  const g = newGame('lg1', 'gulch'); g.shared.legacy.held = 4;
  const base = TOWNS.ridge.found;
  g.towns.gulch.bestWave = base.wave - 10; g.towns.gulch.coins = 1e6;
  assert.equal(canFound(g, 'ridge'), false);
  pickLegacy(g, 'trails', 'a');
  const f = foundRule(g, 'ridge');
  assert.equal(f.wave, base.wave - 10);
  assert.equal(TOWNS.ridge.found.wave, base.wave, 'the data is never changed');
  assert.equal(canFound(g, 'ridge'), true);
  assert.equal(nextTowns(g)[0].wave, f.wave, 'the map list');
  assert.equal(lockedRules(g, 'ridge').rules.find(r => r.kind === 'wave').wave, f.wave, 'the map card');
  // the Capital is not a town: its wave stays
  assert.equal(CAPITAL_DEF.found.wave, 30);
});

test('Land Claims: more deeds from waves in every town, a named source the charter line shows, and the founding rule stays', () => {
  const g = newGame('lg2', 'gulch'); g.shared.legacy.held = 4;
  g.addTown('ridge');
  const claims = LEGACY_PERK.trails.b, t = g.towns.gulch;
  assert.ok(claims.deeds > 0);
  const before = deedStep(t), beforeR = deedStep(g.towns.ridge);
  assert.equal(legacyDeedWords(4, legacyDeedsPick(g)), 'Your Legacy gives you 100% more deeds from waves.');
  pickLegacy(g, 'trails', 'b');
  assert.ok(Math.abs(deedStep(t) - before / (1 + claims.deeds)) < 1e-9, 'waves per deed shortened by its share');
  assert.ok(Math.abs(deedStep(g.towns.ridge) - beforeR / (1 + claims.deeds)) < 1e-9, 'in every town');
  assert.ok(t.mods.explain('deeds').parts.some(r => r.source === claims.name), 'named in the explain view');
  // the total, since the two multiply: the Legacy's 100% more and Land Claims' 50% more make 200% more
  assert.equal(legacyDeedWords(4, legacyDeedsPick(g)), 'Your Legacy and Land Claims give you ' + Math.round((2 * (1 + claims.deeds) - 1) * 100) + '% more deeds from waves.');
  assert.equal(legacyDeedsMore(4, legacyPickDeeds(g)), Math.round((g.towns.ridge.mods.factor('deeds') - 1) * 100) + '% more', 'the Legacy row shows what the towns get');
  assert.match(claims.about, new RegExp(Math.round(claims.deeds * 100) + '% more deeds from waves'), 'its line says its own number');
  // a town founded after the pick gets it too, and a save keeps it
  g.addTown('falls');
  assert.ok(Math.abs(deedStep(g.towns.falls) - beforeR / (1 + claims.deeds)) < 1e-9, 'a town founded later, with the Legacy too');
  const back = loadGame(decode(encode(g)).game);
  assert.ok(Math.abs(deedStep(back.towns.gulch) - beforeR / (1 + claims.deeds)) < 1e-9, 'after a save and load (the Legacy set on load too)');
  // the founding rule is the data's own
  assert.equal(foundRule(g, 'mesa').deeds, TOWNS.mesa.found.deeds);
  assert.equal(foundRule(g, 'mesa').wave, TOWNS.mesa.found.wave);
  // Old Trails pays no deeds
  const o = newGame('lg2b', 'gulch'); o.shared.legacy.held = 4; pickLegacy(o, 'trails', 'a');
  assert.ok(Math.abs(deedStep(o.towns.gulch) - before) < 1e-9);
  assert.equal(legacyDeedsPick(o), null);
});

test('Capital Plans takes a share off every Capital upgrade for the life, read by every price, and builds nothing', () => {
  const off = LEGACY_PERK.statehouse.a.nodeOff;
  assert.ok(off > 0 && off < 1);
  const g = newGame('lg3', 'gulch'); g.shared.legacy.held = 4;
  g.addTown('ridge'); g.towns.ridge.bestWave = CAPITAL_DEF.found.wave; g.shared.purse.coins = 1e6;
  foundCapital(g);
  assert.ok(foundInstitution(g, 'bank'));
  assert.equal(nodeCost(g, 'bank'), NODE_COST[0], 'full price before the pick');
  pickLegacy(g, 'statehouse', 'a');
  g.step();
  assert.equal(g.shared.tree.founded.length, 1, 'Capital Plans builds nothing');
  for (let n = 0; n < NODE_COST.length; n++) assert.equal(nodePrice(g, n), Math.round(NODE_COST[n] * (1 - off)), 'upgrade ' + (n + 1));
  assert.equal(nodeCost(g, 'bank'), nodePrice(g, 0));
  // a buy spends the lower price, and the next one is lower too
  const c = g.shared.capital; c.influence = nodePrice(g, 0);
  assert.equal(nodeBlock(g, 'bank'), null, 'the lower price is enough');
  assert.ok(buyNode(g, 'bank'));
  assert.equal(c.influence, 0);
  assert.equal(nodeCost(g, 'bank'), nodePrice(g, 1));
  // the save keeps it, Old Favors and no pick leave the prices whole
  assert.equal(nodeCost(loadGame(decode(encode(g, 0)).game), 'bank'), nodePrice(g, 1));
  const o = newGame('lg3b', 'gulch'); o.shared.legacy.held = 4; pickLegacy(o, 'statehouse', 'b');
  assert.equal(nodePrice(o, 0), NODE_COST[0]);
  assert.equal(nodePrice(newGame('lg3c'), 4), NODE_COST[4]);
  // a Convention clears it with the picks
  g.addTown('radium'); g.towns.radium.bestWave = CONVENTION.wave; g.shared.charter.deeds = 45;
  assert.ok(callConvention(g) > 0);
  assert.equal(nodePrice(g, 0), NODE_COST[0]);
});

test('Old Favors pays its Influence once a life', () => {
  const g = newGame('lg4', 'gulch'); g.shared.legacy.held = 4;
  g.addTown('ridge'); g.towns.ridge.bestWave = CAPITAL_DEF.found.wave; g.shared.purse.coins = 1e6;
  pickLegacy(g, 'statehouse', 'b');
  foundCapital(g);
  const inf0 = g.shared.capital.influence;
  g.step(); g.step(); g.step();
  assert.equal(g.shared.capital.influence - inf0 >= LEGACY_PERK.statehouse.b.influence - 1e-9, true);
  assert.ok(g.shared.capital.influence - inf0 < LEGACY_PERK.statehouse.b.influence * 2, 'once');
  const saved = loadGame(decode(encode(g, 0)).game);
  const inf1 = saved.shared.capital.influence;
  saved.step();
  assert.ok(saved.shared.capital.influence - inf1 < 1, 'not again after a load');
  assert.equal(g.shared.tree.founded.length, 0, 'Old Favors builds nothing');
});

test('a Convention clears the picks, and the save keeps them', () => {
  const g = life(4, 'lg5');
  pickLegacy(g, 'trails', 'a'); pickLegacy(g, 'statehouse', 'b');
  const back = loadGame(decode(encode(g, 0)).game);
  assert.equal(legacyPick(back, 'trails'), 'a');
  assert.equal(legacyPick(back, 'statehouse'), 'b');
  // a call, from a game at the offer
  back.addTown('radium'); back.towns.radium.bestWave = CONVENTION.wave; back.shared.charter.deeds = 45;
  assert.ok(callConvention(back) > 0);
  assert.equal(legacyPick(back, 'trails'), null);
  assert.equal(legacyToPick(back), LEGACY_PERKS.length, 'every pair open again in the new life');
});

test('a v38 save loads with no picks, and a new life in it can pick', () => {
  assert.ok(SAVE_VERSION >= 39);
  const g = life(5, 'lg6');
  const s = JSON.parse(encode(g, 0));
  s.v = 38; delete s.game.shared.legacy.picks; delete s.game.shared.legacy.favors;
  const m = migrate(s);
  assert.equal(m.v, SAVE_VERSION);
  assert.deepEqual(m.game.shared.legacy.picks, {});
  const back = loadGame(m.game);
  assert.equal(legacyToPick(back), LEGACY_PERKS.length);
  assert.ok(pickLegacy(back, 'trails', 'b'));
  // a v38 save from a first life
  const f = JSON.parse(encode(newGame('lg7'), 0)); f.v = 38; delete f.game.shared.legacy.picks;
  assert.equal(legacyToPick(loadGame(migrate(f).game)), 0);
});

test('each Legacy line carries its own number, and the Capital card says Capital Plans beside its prices', async () => {
  const { withoutWords } = await import('../src/ui/capital.js');
  const [trails, state] = LEGACY_PERKS;
  assert.ok(trails.a.about.includes(trails.a.found.wave + ' waves sooner in the town before'), trails.a.about);
  assert.ok(trails.b.about.includes(Math.round(trails.b.deeds * 100) + '% more deeds'), trails.b.about);
  assert.ok(state.a.about.includes(Math.round(state.a.nodeOff * 100) + '% less Influence'), state.a.about);
  // its total moved to the worked example (Words theme 6: "312 less in all" read as 312 off each upgrade), so the line
  // carries no second number
  assert.ok(!/in all|\d+ less/.test(state.a.about.replace(/\d+% less/, '')), state.a.about);
  assert.ok(state.b.about.includes(state.b.influence + ' Influence'), state.b.about);
  // the fresh-eyes read of 2026.12.08-2: "Start new towns 10 waves sooner" read as a town that starts at wave 11, and
  // "The Capital gets 150 Influence" did not say what Influence is for
  assert.ok(/in the town before/.test(trails.a.about) && !/^Start/.test(trails.a.about));
  assert.ok(/upgrades/.test(state.b.about));
  const g = life(4, 'lg8');
  assert.equal(withoutWords(g, 0), '');
  pickLegacy(g, 'statehouse', 'b');
  assert.equal(withoutWords(g, 0), '', 'Old Favors takes nothing off');
  const h = life(4, 'lg9');
  pickLegacy(h, 'statehouse', 'a');
  // Words theme 8: the price without the pick under each price, from the price's own function
  assert.equal(withoutWords(h, 0), '(' + NODE_COST[0] + ' without Capital Plans)');
  assert.equal(withoutWords(h, 3), '(' + NODE_COST[3] + ' without Capital Plans)');
});

test('a Legacy side shows a worked example before a pick, from the rule it changes (Words theme 5)', async () => {
  const { legacyExample, LEGACY_PICK_ROWS } = await import('../src/ui/sheets.js');
  const { foundExample } = await import('../src/core/legacy.js');
  // a new life in Dry Creek: the next town not yet founded is Iron Ridge, paid for by Copper Gulch
  const g = life(4, 'lg10');
  const ex = foundExample(g, 'trails', 'a');
  assert.deepEqual(ex, { town: TOWNS.ridge.name, from: TOWNS.gulch.name, wave: TOWNS.ridge.found.wave - 10, base: TOWNS.ridge.found.wave, coins: TOWNS.ridge.found.coins, deeds: 0 });
  // the price stays, in the strip's unit (fix 3j part 2 item 7: the coins goal beside the example read as the perk doing nothing)
  assert.equal(legacyExample(g, 'trails', 'a'), 'Start Iron Ridge after wave 10 in Copper Gulch, not wave 20. It still costs 15K coins.');
  assert.equal(foundExample(g, 'trails', 'b'), null, 'Land Claims changes no wave');
  assert.equal(foundExample(g, 'statehouse', 'a'), null);
  // Land Claims counts the deeds one best wave pays, without it and with it (Words theme 7: two shares read as a
  // mismatch), from the charter's own count: a town at that wave pays the same once the side is picked
  const line = legacyExample(g, 'trails', 'b');
  const h = life(4, 'lg11'); pickLegacy(h, 'trails', 'b');
  const atWave = (game, w) => { const t = game.towns.gulch || game.addTown('gulch'); const old = t.bestWave; t.bestWave = w; const n = deedParts(t).wave; t.bestWave = old; return n; };
  const w = DEEDS.wave + 2 * DEEDS.waveStep;
  const past = (game) => atWave(game, w) - atWave(game, DEEDS.wave);
  assert.equal(line, 'With your 4 Legacy, every 10 waves past wave ' + DEEDS.wave + ' pay ' + past(g) + ' deeds, or ' + past(h) + ' with Land Claims.');
  assert.equal(line, 'With your 4 Legacy, every 10 waves past wave 33 pay 4 deeds, or 6 with Land Claims.');
  // the two counts keep the side's share exactly (the read of Words theme 7: 5 and 7 did not)
  assert.equal(past(h), past(g) * (1 + LEGACY_PERK.trails.b.deeds));
  assert.ok(legacyDeedsMore(4, legacyPickDeeds(h)) === '200% more');
  // Capital Plans: one upgrade whose rounded price keeps the share exactly (Words theme 8: 588 against 900 is not 35%;
  // rule 39), and the whole saving with no total beside it, in Influence, to weigh against Old Favors
  const off = LEGACY_PERK.statehouse.a.nodeOff, top = NODE_COST[NODE_COST.length - 1], cut = Math.round(top * (1 - off));
  assert.equal(cut, top * (1 - off), 'the two prices keep the share');
  const full = INSTITUTIONS.length * NODE_COST.reduce((n, c) => n + c, 0);
  const cutAll = INSTITUTIONS.length * NODE_COST.reduce((n, c) => n + Math.round(c * (1 - off)), 0);
  assert.equal(legacyExample(g, 'statehouse', 'a'), 'So an upgrade priced at ' + top + ' Influence costs ' + cut + '. All 30 upgrades together save you ' + (full - cutAll) + ' Influence.');
  assert.equal(legacyExample(g, 'statehouse', 'a'), 'So an upgrade priced at 60 Influence costs 39. All 30 upgrades together save you 312 Influence.');
  assert.ok(INSTITUTIONS.every(i => i.nodes.length === NODE_COST.length), 'every building has the same upgrades, so each building reads the same');
  assert.equal(legacyExample(g, 'statehouse', 'b'), '', 'Old Favors says its pot on its line');
  // still the same once picked: the example never counts the side twice
  const p = life(4, 'lg14'); pickLegacy(p, 'statehouse', 'a');
  assert.equal(legacyExample(p, 'statehouse', 'a'), legacyExample(g, 'statehouse', 'a'));
  // one source: the example is what foundRule says once the side is picked
  const k = newGame('lg12', 'gulch'); k.shared.legacy.held = 4; k.addTown('ridge');
  const e2 = foundExample(k, 'trails', 'a');
  assert.equal(e2.town, TOWNS.falls.name, 'the next town not yet founded');
  pickLegacy(k, 'trails', 'a');
  assert.equal(foundRule(k, 'falls').wave, e2.wave);
  assert.equal(TOWNS.falls.found.wave, e2.base);
  assert.equal(legacyExample(k, 'trails', 'a'), 'Start Silver Falls after wave ' + e2.wave + ' in Iron Ridge, not wave ' + e2.base + '. It still costs 1M coins and ' + foundRule(k, 'falls').deeds + ' deeds.', 'still shown once picked');
  // every town founded: no example
  const all = newGame('lg13', 'gulch'); all.shared.legacy.held = 4;
  for (const id of Object.keys(TOWNS)) if (!all.towns[id]) all.addTown(id);
  assert.equal(foundExample(all, 'trails', 'a'), null);
  assert.deepEqual(LEGACY_PICK_ROWS, [['Picking a perk costs', 'Nothing'], ['A picked perk stays', 'Until your next Convention']]);
  // one pick in each pair (Words theme 6: "Pick one" read as one pick in all)
  const { PAIR_PICK } = await import('../src/ui/sheets.js');
  assert.equal(PAIR_PICK, 'Pick one of these two');
});
