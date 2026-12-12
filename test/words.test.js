// The words players see now, pinned in one place (roadmap review, 2026-11-20: one label reworded by a review used to
// break up to ten older review tests that each pinned its old words). When a review changes a label, change it here
// and nowhere else; older tests check what the words must do (short, plain, no colon), not the words themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { oldWavesLabel } from '../src/core/explain.js';
import { STOCK_LABEL, STOCK_CHOICES, stockWords } from '../src/ui/sheets.js';
import { splitLive, MODE_LINES, goodsSwitch, rateWords, rateShort } from '../src/ui/format.js';
import { textIssues } from '../tools/audit.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { EATS_ARMOR, eatWords } from '../src/data/towers.js';
import { EFFECT_WORDS, fxLeft } from '../src/ui/foe.js';
import { STAGE_WORDS, STAGE_LINES } from '../src/data/foes.js';
import { BEST_LABEL } from '../src/ui/wave.js';
import { priceRow, charterWords, boomWords, paysLine, moveArrows } from '../src/ui/sheets.js';
import { moreWord } from '../src/ui/explain.js';
import { sayable } from '../src/audio/speech.js';

test('the words on screen today', async () => {
  assert.equal(oldWavesLabel(), 'Charter boost'); assert.equal(oldWavesLabel({ wave: 7 }), 'Charter boost');
  assert.equal(STOCK_LABEL, 'Stock for towers');
  assert.deepEqual(STOCK_CHOICES.map(c => c[1]), ['Normal', 'Lots']);
  assert.equal(stockWords({ stock: 'lots' }), '4 upgrades');
  // clarity fix 8a: a row too small for a step says its number, and a card says a rate in words
  assert.deepEqual(splitLive(5.49, [4.79, .66, .04]).rows, ['4.8', '0.6', '2/min']);
  assert.deepEqual(['116', '2/min'].map(rateWords), ['116 a second', '2 a minute']);
  assert.deepEqual(['116', '2/min'].map(rateShort), ['+116/s', '+2/min']);
  // clarity fix 8d: the two names flagged three times are gone; those modes show their picture and their line
  assert.deepEqual(MODE_LINES, { always: 'Sells spare goods whenever you have some.', skip: 'Stops selling while the price is down.', boom: 'Sells only while the price is up.', off: 'Never sells spare goods.' });
  assert.equal(goodsSwitch({ selling: true }), 'Sell spare · Sells spare goods whenever you have some.');
  // the raider card (owner, 2026-11-22)
  assert.deepEqual(EFFECT_WORDS, { frozen: 'Frozen', poison: 'Poisoned', rot: 'Rotting', spread: 'Spreads poison', fire: 'On fire', slow: 'Slowed', brittle: 'Takes more damage', jam: 'Jams towers' });
  assert.equal(fxLeft(null), 'No end'); assert.equal(fxLeft(3.2), '4s');
  for (const s of Object.values(EFFECT_WORDS)) assert.deepEqual(textIssues(s), [], s);
  // the boss bar's stages (owner, 2026-11-22)
  assert.deepEqual(STAGE_WORDS, { crew: 'Crew off, slower', horsemen: 'Horsemen off, slower', plates: 'Plates off, faster', steam: 'Full steam, faster', bail: 'Crew off, sinking', vent: 'Plates off, faster' });
  // clarity fix 8b: the raider card says the stage in a sentence, a bonus says how much it adds, a boom says its time with a noun
  assert.deepEqual(STAGE_LINES, { crew: 'The crew jumped off. The wagon is slower.', horsemen: 'The horsemen rode off. The wagon is slower.', plates: 'Its plates fell off. It is faster.', steam: 'It is at full steam. It is faster.', bail: 'The crew slid down to the road. The airship flies low now, and every tower can hit it.', vent: 'Its boiler blew the plates off. It is faster.' });
  for (const s of Object.values(STAGE_LINES)) assert.deepEqual(textIssues(s), [], s);
  assert.deepEqual([1.5, 1.1, .9].map(moreWord), ['50% more', '10% more', '10% less']);
  assert.deepEqual([boomWords(1.6, '1:11'), boomWords(.6, '0:30')], ['Price up for 1:11 more', 'Price down for 0:30 more']);
  // clarity fix 9: the Perks sheet's two plain lines
  assert.deepEqual(charterWords('Copper Gulch'), { keep: 'Copper Gulch starts over at wave 1 with no buildings, goods or research. Signing keeps your coins, your deeds and your other towns.', deed: 'Each deed gives you 25% more coins in every town.' });
  for (const v of Object.values(charterWords('Iron Ridge'))) assert.deepEqual(textIssues(v), [], v);
  // the review of 2026.11.22-12: the tower that hits a raider hardest is a labeled row, a crashed price says it once
  assert.equal(BEST_LABEL, 'Weak to'); // clarity fix 8d: a fact about the raider, not a pick of towers
  // clarity fix 8d: the town's Save for towers choices say what they keep, one stat name for vault and stockpile, the won
  // line, and the charter step's two taps
  {
    const { stockLine } = await import('../src/ui/sheets.js'), { CAN_TAKE } = await import('../src/ui/map.js'), { WON_LINE } = await import('../src/ui/state.js');
    assert.deepEqual(['normal', 'lots'].map(stockLine), ['Keeps goods for 2 upgrades of every tower.', 'Keeps goods for 4 upgrades of every tower.']);
    assert.equal(CAN_TAKE, 'Can take');
    assert.equal(WON_LINE, 'Won. Small raids still come here.');
    for (const s of [stockLine('normal'), stockLine('lots'), CAN_TAKE, WON_LINE]) assert.deepEqual(textIssues(s), [], s);
  }
  assert.deepEqual(priceRow(.02, .01), ['Under 1 coin each', '']);
  assert.deepEqual(priceRow(12, .5), ['12 coins each', 'Down 50%']);
  assert.deepEqual(priceRow(.5, 1.3), ['Under 1 coin each', 'Up 30%']);
  // the speaker button reads the card's own words (owner, 2026-11-22)
  assert.equal(sayable('Big Shell', 'Hits x2 · slower'), 'Big Shell. Hits 2 times, slower.');
  for (const s of ['Won last time', 'Save for towers', BEST_LABEL, 'Read cards aloud', 'Read aloud', 'Stop reading', 'Starts the next research in this town by itself.', 'Up next', 'Coins a second', ...Object.values(MODE_LINES)]) assert.deepEqual(textIssues(s), [], s);
});

test('the explainers name the controls by their words on screen', async () => {
  const by = id => EXPLAINERS.find(e => e.id === id).text;
  assert.match(by('reserve'), /switch Save for towers off/);
  assert.match(by('boom'), /then Sell spare, to pick when it sells/);
  const { priceWord } = await import('../src/ui/sheets.js');
  assert.deepEqual([1.6, 1, .6].map(priceWord), ['Up 60%', 'Full price', 'Down 40%']);
  assert.match(by('stock'), /^Tap Lots/);
  assert.match(by('mortar'), /A dark spot shows where each one will land/);
  assert.match(by('map'), /Under each town you see if it is fighting/);
  // the Vault sheet's words (gets in, hits left), with no line about the screen (clarity fix 8g); its spotlight on the heart ties the two
  assert.equal(by('vault'), 'Raiders that get in take hits off your vault. At 0 hits left you lose coins and go back two waves. Each wave you beat mends it a little.');
  assert.equal(EXPLAINERS.find(e => e.id === 'vault').at().vault, true); // the vault it names (clarity fix 8l)
  assert.doesNotMatch(by('towers'), /vault/); // shown first in Dry Creek, which has a stockpile
});

test('the Still card says what its poison does to armor', () => {
  assert.equal(eatWords(.5), 'Lose half their armor');
  assert.equal(EATS_ARMOR.from, 10);
  assert.equal(eatWords(1), 'Lose all their armor');
  assert.equal(eatWords(.3), 'Lose 30% of their armor');
  for (const s of ['Poisoned raiders', eatWords(EATS_ARMOR.share)]) assert.deepEqual(textIssues(s), [], s);
});

test('shots read one way for every tower, whole shots a minute (clarity fix 8j)', async () => {
  const { shotsWord } = await import('../src/ui/explain.js');
  assert.equal(shotsWord(.96), '58 a minute');
  assert.equal(shotsWord(.5), '30 a minute');
  assert.equal(shotsWord(1.4), '84 a minute');
  assert.equal(shotsWord(.001), '1 a minute');
});

test('the sell modes say what each does, and a boom never reads as a drop (review of 2026.11.23-1)', async () => {
  const { MODE_LINES, priceNote } = await import('../src/ui/format.js');
  const { slotWords } = await import('../src/ui/sheets.js');
  assert.deepEqual(MODE_LINES, { always: 'Sells spare goods whenever you have some.', skip: 'Stops selling while the price is down.', boom: 'Sells only while the price is up.', off: 'Never sells spare goods.' });
  for (const k of Object.keys(MODE_LINES)) { assert.ok(MODE_LINES[k], k); assert.deepEqual(textIssues(MODE_LINES[k]), [], k); assert.ok(MODE_LINES[k].split(' ').length <= 8, k); }
  assert.equal(priceNote({ have: 50, price: .00005, boom: true }), null, 'in a boom the rows say why it is low, never a sentence under Price up (read of 2026.11.25-8)');
  assert.ok(!/comes back/.test(priceNote({ have: 0, price: .00005, boom: true })));
  assert.equal(slotWords({ town: 'gulch', wave: 12, coins: 4321 }, true), 'Copper Gulch · Wave 12 · 4.32K coins');
});

test('a coin goal says how long is left if you save (clarity fix 2, reworded by the review of 2026.11.23-3)', async () => {
  const { readyWords } = await import('../src/core/goals.js');
  assert.equal(readyWords(80), 'about 1 minute to go');
  assert.equal(readyWords(100), 'about 2 minutes to go');
  assert.equal(readyWords(30), 'under a minute to go');
  assert.equal(readyWords(4500), 'about 1 hour 15 minutes to go');
});

test('the strip lines of clarity fix 3b part 2', async () => {
  const { CAPITAL_HOLD } = await import('../src/core/goals.js');
  const { GOALS } = await import('../src/data/goals.js');
  assert.equal(CAPITAL_HOLD.text, 'Save coins to build the Capital'); // clarity fix 8x: the save's words, with its own Hold waves button
  assert.ok(CAPITAL_HOLD.hold && CAPITAL_HOLD.saveNeed > 0 && !CAPITAL_HOLD.need);
  // part 2b: the Capital's gate passing
  const { capitalReadyWords } = await import('../src/ui/capital.js');
  assert.equal(capitalReadyWords({ town: 'ridge', coins: 25000 }), 'Save 25K coins to build the Capital on the Map.');
  assert.deepEqual(textIssues(capitalReadyWords({ town: 'ridge', coins: 25000 })), []);
  const text = id => GOALS.find(g => g.id === id).text;
  assert.equal(text('r-steel'), 'Tap the Steel Mill lot, then tap Build');
  assert.equal(text('r-five8'), 'Upgrade 5 towers to level 8');
  assert.equal(text('r-three10'), 'Upgrade 3 towers to level 10');
});

test('the strip lines of the newcomer climb fix', async () => {
  const { REBUILD_WORDS } = await import('../src/core/goals.js');
  const lines = [
    [REBUILD_WORDS.build('stone pad', 'Frost Lens'), 'Tap the stone pad and build a Frost Lens again'],
    [REBUILD_WORDS.build('Mortar pit', 'Mortar'), 'Tap the Mortar pit and build a Mortar again'],
    [REBUILD_WORDS.swap('Crossbow', 'Frost Lens'), 'Tap the Crossbow, tap Sell, then build a Frost Lens there'],
    [REBUILD_WORDS.play('Silver Falls'), 'Tap Map, then tap Silver Falls'],
  ];
  for (const [got, want] of lines) { assert.equal(got, want); assert.deepEqual(textIssues(got), [], got); }
});

test('the strip lines of the Gulch loss loop fix', async () => {
  const { RESUME_WALL, WALL_WORDS } = await import('../src/core/goals.js');
  const { lostCard } = await import('../src/ui/lost.js');
  const lines = [
    [RESUME_WALL.text, 'Tap towers and upgrade them, then tap Resume waves'],
    [WALL_WORDS.go('Copper Gulch'), 'Tap Map, Copper Gulch, then upgrade its towers'],
    [lostCard({ def: { name: 'Iron Ridge', boss: 'train' }, lost: { why: 'vault', wave: 45, back: 43, coins: 0 }, waves: {} }).lines[0], 'Your vault fell and was rebuilt. You dropped back to wave 43.'],
  ];
  for (const [got, want] of lines) { assert.equal(got, want); assert.deepEqual(textIssues(got), [], got); }
});

test('the vault has one word for its count (hits) and one for its loss (fell), clarity fix 8i', async () => {
  const { newGame } = await import('../src/core/setup.js');
  const { researchDoneWords } = await import('../src/ui/play.js');
  const { explainVault } = await import('../src/core/explain.js');
  const { RESEARCH } = await import('../src/data/research.js');
  const t = newGame('words-8i', 'gulch').town;
  assert.match(researchDoneWords(t, { id: 'walls', level: 1 }), /^Thick Walls level 1 is done. A full vault takes [0-9]+ hits now.$/);
  assert.equal(explainVault(t).rows[0].label, 'Starts with');
  for (const [id, r] of Object.entries(RESEARCH)) if (/vault/.test(r.about || '')) assert.ok(!/heart|break/.test(r.about), id + ': ' + r.about);
});

test('the price has one pair of words, up and down, clarity fix 8i', async () => {
  const { priceNote, LOW_NOTE } = await import('../src/ui/format.js');
  const { foremanLine } = await import('../src/ui/explain.js');
  assert.equal(LOW_NOTE, 'The price is down because you sold a lot.');
  assert.equal(priceNote({ have: 50, price: .00005 }), LOW_NOTE);
  assert.equal(priceNote({ have: 50, price: .00005, bust: true }), null); // clarity fix 8r: the demand row says it with its time
  assert.equal(foremanLine('flooded', 'timber'), 'Foreman paused while the timber price is down.');
  for (const s of [LOW_NOTE, foremanLine('flooded', 'timber')]) { assert.ok(!/ low|comes back/.test(s), s); assert.deepEqual(textIssues(s), [], s); }
});

test('the boss tip card names the boss on the bar, never the word boss, clarity fix 8i', () => {
  const e = EXPLAINERS.find(x => x.id === 'boss-bar');
  assert.equal(e.head({ boss: 'armored train' }), 'The armored train');
  // clarity fix 8y: what its stage does, then what its card shows
  assert.equal(e.say({ boss: 'armored train', bossKind: 'train' }), 'At half health its armor plates fall off, and it speeds up. Tap its bar at the top to see how hurt it is, its armor and what it is weak to.');
  assert.equal(e.say({ boss: 'bandit wagon', bossKind: 'bandits' }), 'At half health two horsemen ride off it, and the wagon slows down. Tap its bar at the top to see how hurt it is, its armor and what it is weak to.');
  for (const s of [e.title, e.text, ...['wagon', 'bandits', 'train', 'steamer', 'skypirate', 'giant'].map(k => e.say({ boss: k, bossKind: k })).filter(Boolean)]) { assert.ok(!/boss/i.test(s), s); assert.deepEqual(textIssues(s), [], s); }
});

test('the words of clarity fixes 8j and 8k', async () => {
  const { waveTimer, roadLine } = await import('../src/ui/wave.js');
  const { repLine, boomWords } = await import('../src/ui/sheets.js');
  const { foremanLine } = await import('../src/ui/explain.js');
  const { levelsDone } = await import('../src/ui/format.js');
  const { shotsWord } = await import('../src/ui/explain.js');
  assert.equal(waveTimer({ phase: 'break', hold: false, timer: 117 }), 'in 1:57');
  assert.equal(shotsWord(1.4), '84 a minute');
  assert.deepEqual([0, 30, 64, 100].map(repLine), ['Fill orders to raise it. Rush orders come at 60.', 'Orders pay 15% more. Rush orders come at 60.', 'Orders pay 32% more. Rush orders come too.', 'Orders pay 50% more. Rush orders come too.']);
  assert.equal(boomWords(1.6, '1:11', .3), 'Demand high for 1:11 more. Price still down.');
  assert.equal(boomWords(1.6, '1:11', 1.2), 'Price up for 1:11 more');
  assert.equal(roadLine(1, 0), '1 on the road. No more to come.');
  assert.equal(foremanLine('flooded', 'timber', '99%'), 'Foreman paused while the timber price is down 99%.');
  assert.equal(levelsDone(2, 5), 'Level 2 of 5');
  for (const s of [repLine(0), repLine(64), boomWords(1.6, '1:11', .3), roadLine(1, 0), foremanLine('flooded', 'timber', '99%')]) assert.deepEqual(textIssues(s), [], s);
});

test('the words of clarity fix 8o', async () => {
  const { ARMS_NAME, ARMS_GO } = await import('../src/ui/sheets.js');
  const { MODE_WORDS } = await import('../src/ui/format.js');
  const { GOALS } = await import('../src/data/goals.js');
  // one name for Call to arms on screen: the side button, its sheet and its tip card
  assert.equal(ARMS_NAME, 'To arms');
  assert.equal(ARMS_GO, 'Call workers out');
  const tip = Object.values(EXPLAINERS).find(e => /workers fight on the road/.test(e.text || ''));
  assert.equal(tip.title, ARMS_NAME);
  assert.match(tip.text, /^Tap To arms /);
  // every sell mode says a short word beside its picture, read on after "Sell spare"
  assert.deepEqual(MODE_WORDS, { always: 'Always', skip: 'Unless down', boom: 'When up', off: 'Off' });
  for (const w of Object.values(MODE_WORDS)) { assert.ok(w.split(' ').length <= 2, w); assert.deepEqual(textIssues('Sell spare ' + w.toLowerCase()), [], w); }
  // a done step says what was done, never "started" beside Done
  assert.equal(GOALS.find(g => g.id === 'g-research').doneText, 'Research picked');
  for (const g of GOALS) if (g.doneText) assert.doesNotMatch(g.doneText, /started|starting|begun/i, g.id);
});

test('clarity fixes 8q and 8r: the price rows, the Capital label and the red line', async () => {
  const { newGame } = await import('../src/core/setup.js');
  const { explainPrice } = await import('../src/core/explain.js');
  const { EXPLAINERS } = await import('../src/data/explainers.js');
  const g = newGame('w8r', 'gulch'), t = g.town;
  g.shared.market.event = { timber: 1.6 }; g.shared.market.boom = { good: 'timber', f: 1.6, left: 71 };
  assert.deepEqual(explainPrice(g, t, 'timber').rows.slice(0, 2).map(r => r.label), ['Usual price', 'Demand high']);
  g.shared.market.event = { timber: .6 };
  assert.equal(explainPrice(g, t, 'timber').rows[1].label, 'Demand low');
  const short = EXPLAINERS.find(e => e.id === 'short');
  assert.equal(short.text, 'A red line under a building level means it ran out of what it needs. Tap the building to see what it is missing.');
  assert.deepEqual(textIssues(short.text), []);
});

test('the Mesa strip asks for Tesla Coils before the airships', async () => {
  const { TESLA_WORDS } = await import('../src/data/goals.js');
  assert.deepEqual(TESLA_WORDS, {
    text: 'Build a Tesla Coil to stop airships at wave 11', done: 'Tesla Coil built',
    path: 'Raise a Tesla Coil here to level 5', pathDone: 'Tesla Coil upgrade picked',
    pirate: 'Stop the pirate airship at wave 20', pirateDone: 'Pirate airship stopped',
    giant: 'Stop the steam giant at wave 20', giantDone: 'Steam giant stopped',
  });
  for (const w of Object.values(TESLA_WORDS)) assert.deepEqual(textIssues(w), []);
});

test('the Tesla path step says the coil is here, in one step (Evaluation 3 fix 3a item 5)', async () => {
  // Radium's strip read "Raise a Tesla Coil to level 5, pick its upgrade" while the Mesa had a level-19 coil: the step
  // names this town, and reaching level 5 is the pick (PATH_LEVEL), so no comma joins a second step
  const { TESLA_WORDS } = await import('../src/data/goals.js'), { PATH_LEVEL } = await import('../src/data/towers.js');
  assert.ok(TESLA_WORDS.path.includes(" here "));
  assert.ok(!TESLA_WORDS.path.includes(','));
  assert.ok(TESLA_WORDS.path.endsWith('level ' + PATH_LEVEL));
});

test('the one price of both upgrade choices has no label (clarity fix 8be item 4)', async () => {
  const F = await import('../src/ui/format.js');
  assert.equal(F.PICK_PRICE, undefined);
});

test('the steps to a Capital building a town needs are short', async () => {
  const { INST_WORDS } = await import('../src/core/goals.js');
  assert.equal(INST_WORDS.build('Rail Office', 'open', 'Thunder Mesa'), 'Build the Rail Office in the Capital to open Thunder Mesa');
  assert.equal(INST_WORDS.up('Rail Office', 'open', 'Thunder Mesa'), 'Upgrade the Rail Office in the Capital to open Thunder Mesa');
  for (const w of [INST_WORDS.build('Rail Office', 'open', 'Thunder Mesa'), INST_WORDS.up('Rail Office', 'open', 'Thunder Mesa')]) assert.deepEqual(textIssues(w), []);
});

test('the Capital label says what its goods are for', async () => {
  const { sentWords } = await import('../src/ui/capital.js');
  assert.equal(sentWords({ got: 2080.4, need: 8200, good: 'rails' }), '2.08K / 8.2K'); // clarity fix 8x: the good's picture and a bar say the rest
  assert.deepEqual(textIssues(sentWords({ got: 108.7, need: 270, good: 'timber' })), []);
});

test('the price rows on the Goods sheet (clarity fix 8aa)', () => {
  assert.equal(paysLine('Under 1 coin each'), 'Pays under 1 coin each');
  assert.equal(paysLine('2 coins each'), 'Pays 2 coins each');
  assert.deepEqual([.9, .5, .1, 1.1, 1.5, 2].map(m => moveArrows(m).words), ['Pays a little less', 'Pays less', 'Pays much less', 'Pays a little more', 'Pays more', 'Pays much more']);
});

test('the Airfield plane jobs and freight line (the airfield, part 2)', async () => {
  const { JOB_WORDS, PATROL_HEAD, freightWords } = await import('../src/ui/air.js');
  assert.deepEqual(JOB_WORDS, { patrol: ['Patrol', 'Shoots raiders over one town'], freight: ['Freight', 'Brings goods that run out. Can cost coins'] });
  assert.equal(PATROL_HEAD, 'Where to patrol');
  for (const [a, b] of Object.values(JOB_WORDS)) { assert.deepEqual(textIssues(a), [], a); assert.deepEqual(textIssues(b), [], b); assert.ok(b.split(' ').length <= 8, b); }
  const g = air => ({ shared: { air: { built: true, jobs: ['patrol', 'freight'], ...air } } });
  assert.equal(freightWords({ shared: { air: { built: true, jobs: ['patrol', 'patrol'] } } }), '', 'no freight plane, no line');
  assert.equal(freightWords(g({ last: null })), 'No building has run out yet.');
  assert.equal(freightWords(g({ last: { town: 'mesa', good: 'aluminum', n: 1200, coins: 32760, from: null } })), 'Last trip brought 1.2K aluminum to Thunder Mesa. It cost 32.8K coins.');
  assert.equal(freightWords(g({ last: { town: 'mesa', good: 'rubber', n: 300, coins: 0, from: 'tarseep' } })), 'Last trip brought 300 rubber to Thunder Mesa from Tar Seep.');
  for (const s of [freightWords(g({ last: null })), freightWords(g({ last: { town: 'mesa', good: 'rubber', n: 300, coins: 0, from: 'tarseep' } }))]) assert.deepEqual(textIssues(s), [], s);
});

test('the Airfield upgrades and Auto patrol (the airfield, part 3)', async () => {
  const { AUTO_WORDS, UPS_HEAD, UP_GO, UP_SENDING, upLine } = await import('../src/ui/air.js');
  const { AIR_UPS } = await import('../src/data/air.js');
  assert.deepEqual(AUTO_WORDS, ['Auto patrol', 'Moves the patrol to whichever of your towns has the fewest Hits left.']);
  assert.equal(UPS_HEAD, 'Upgrades'); assert.equal(UP_GO, 'Upgrade'); assert.equal(UP_SENDING, '');
  assert.deepEqual(Object.fromEntries(Object.entries(AIR_UPS).map(([k, u]) => [k, [u.name, u.about]])), {
    planes: ['More planes', 'One more plane.'],
    payload: ['Bigger loads', 'Patrol shots hit harder. Freight planes carry more.'],
    range: ['More trips', 'Freight planes fly more often.'],
  });
  for (const u of Object.values(AIR_UPS)) for (const s of [u.name, u.about]) { assert.deepEqual(textIssues(s), [], s); assert.ok(s.split(' ').length <= 8, s); }
  for (const s of AUTO_WORDS) assert.deepEqual(textIssues(s), [], s);
  const g = ups => ({ shared: { air: { built: true, jobs: ['patrol', 'patrol'], ups } } });
  assert.equal(upLine(g({ planes: 0 }), 'planes'), 'Level 1');
  assert.equal(upLine(g({ planes: 1 }), 'planes'), 'Level 2');
  assert.equal(upLine(g({ planes: 2 }), 'planes'), 'Top level');
});

test('an Airfield upgrade under way says what was sent, not what you have (one name, one meaning)', async () => {
  const { sentWords } = await import('../src/ui/air.js');
  assert.equal(sentWords(1.6, 12), '1 of 12');
  assert.equal(sentWords(0, 40), '0 of 40');
  const { upLine } = await import('../src/ui/air.js');
  const g = work => ({ shared: { air: { built: true, jobs: ['patrol', 'patrol'], ups: { planes: 0, payload: 0, range: 0 }, work } } });
  assert.equal(upLine(g({ id: 'planes', level: 1, got: {} }), 'planes'), 'Level 1 under way');
  assert.equal(upLine(g({ id: 'planes', level: 1, got: {} }), 'payload'), 'Level 1 after More planes');
  assert.equal(upLine(g(null), 'payload'), 'Level 1');
});

test('the laws words (M7, the top layer part 1)', async () => {
  const { nextLawWords, lawOpenToast } = await import('../src/ui/capital.js');
  const { LAWS } = await import('../src/data/laws.js');
  assert.deepEqual(LAWS.map(l => [l.a.name, l.b.name]), [['Free Market', 'Planned Economy'], ['Militia', 'Standing Army'], ['Open Borders', 'Protectionism']]);
  assert.equal(lawOpenToast({ pair: 'trade' }), '');
  assert.equal(lawOpenToast({ pair: 'army' }), 'A new law is open. Tap Map, then Capital, then Laws.');
  assert.equal(lawOpenToast({ pair: 'army' }, true), 'A new law is open. Tap Capital, then Laws.');
  const g = { towns: { mesa: { bestWave: 14 } }, shared: { capital: { open: true }, laws: { picked: {}, seen: [] } } };
  assert.equal(nextLawWords(g), 'Beat wave 20 in Thunder Mesa to open the next pair of laws. It has beaten up to wave 14 so far.');
  g.towns.mesa.bestWave = 0;
  assert.equal(nextLawWords(g), 'Beat wave 20 in Thunder Mesa to open the next pair of laws. It has not beaten a wave yet.');
  for (const l of LAWS) for (const s of ['a', 'b']) assert.deepEqual(textIssues(l[s].about), [], l[s].about);
});

test('the Deeds box says where a deed comes from while none is held (fix 3j part 2 item 4)', async () => {
  const { DEED_HOW } = await import('../src/ui/sheets.js');
  assert.deepEqual(DEED_HOW, ['Deeds come from', 'Signing a charter']);
  for (const w of DEED_HOW) assert.deepEqual(textIssues(w), [], w);
});

test('the controller card names one control a line, in plain words (Controller hints item 3)', () => {
  const e = EXPLAINERS.find(x => x.id === 'gamepad'), lines = e.text.split(String.fromCharCode(10));
  assert.equal(e.list, true);
  assert.deepEqual(lines, ['Move the box with the D-pad or left stick.', 'A opens the building, lot or stone pad.', 'B closes a card.', 'LB and RB jump between buttons, such as Menu.', 'A presses it. The D-pad brings back the box.', 'Right stick moves the view. LT and RT zoom.', 'Y presses Call now. X presses Map.', 'Start pauses the game.']);
  // before the Map button shows, the card does not name it (the first read of part 3: "X presses Map" with no Map on
  // screen), and it keeps the list form; with Map there, its own text
  const before = e.say({ map: false }).split(String.fromCharCode(10));
  assert.ok(!before.some(l => /\bX\b|\bMap\b/.test(l)), before.join(' | '));
  assert.ok(before.length <= 8 && before.every(l => l.length <= 48 && !/^(Then|And|So|But|Or)\b/.test(l)));
  assert.equal(e.say({ map: true }), null);
  assert.ok(lines.every(l => !/\bthe map\b/.test(l)), 'the right stick names the view, since Map is a button on the card');
  // the reads' vague words stay gone ("the pad" alone reads as the controller, "pick a button on screen" read two ways),
  // and each line fits a phone card's width
  for (const l of lines) { assert.ok(l.length <= 48, l); assert.doesNotMatch(l, /go through|what it is on|the triggers|the pad\b|light the next|Y is |pick a button/, l); assert.deepEqual(textIssues(l), [], l); }
  // the card draws every key it names as a key (coach.js keys), and the way back to the box is on it (part 2 item 2)
  // X too (Controller hints part 3 item 2: it pressed Map and no line said so)
  for (const k of ['A', 'B', 'LB', 'RB', 'X', 'Y', 'Start', 'D-pad']) assert.ok(e.keys.includes(k), k);
  assert.ok(lines.some(l => /brings back the box/.test(l)));
  // no line leans on the one before (part 3 item 3: "Then A presses it." read as a stiff line on its own)
  for (const l of lines) assert.doesNotMatch(l, /^(Then|And|So|But|Or)\b/, l);
  // read aloud as sentences, the line breaks a pause
  assert.equal(sayable(e.title, e.text), 'Playing with a controller. ' + lines.join(' '));
});
