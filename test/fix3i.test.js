// Evaluation 3 fix 3i: the ladder after a loss, its third read, changed in form, not words. Every count of the tower
// upgrades a loss waits for takes one form (upsCount, "0 / 1 tower upgrade", "0 / 8 tower upgrades") on the strip, on
// Auto's card on the map and on Auto's line; a boss that got through says it lost the wave with hits left on the map
// card as on the in-town card; and the Auto switch is named for both losses it covers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { RESUME_LOST, RESUME_WALL, goalNow, meterWords, upsCount, WALL_UPS } from '../src/core/goals.js';
import { newGame } from '../src/core/setup.js';
import { fall, buildTower, upgradeTower, towerAt, setHold } from '../src/core/defense.js';
import { autoOf, setAuto, retryUps, retryState } from '../src/core/automation.js';
import { foundTown } from '../src/core/empire.js';
import { foundCapital } from '../src/core/capital.js';
import { foundInstitution } from '../src/core/tree.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { GOODS } from '../src/data/goods.js';
import { lostLine, lostCard, retryStat, retryWaitWords } from '../src/ui/lost.js';
import { EXPLAINERS } from '../src/data/explainers.js';
import { RETRY_NAME } from '../src/data/automation.js';
import { textIssues } from '../tools/audit.js';

const rich = t => { t.coins = 1e12; for (const k of Object.keys(GOODS)) t.goods[k] = 1e9; };
const lose = (g, t, why = 'boss') => { t.wave = 12; t.bestWave = 12; t.waves.phase = 'wave'; fall(g, t, why); };

test('one form for every count of the upgrades a loss waits for', () => {
  assert.equal(upsCount(0, 1), '0 / 1 tower upgrade');
  assert.equal(upsCount(3, 8), '3 / 8 tower upgrades');
  assert.equal(upsCount(9, 8), '8 / 8 tower upgrades', 'the count stops at its mark');
});

test('after a first loss the strip counts to 1, and a new tower counts as one, as for Auto', () => {
  const g = newGame('fix3i', 'gulch'), t = g.town; rich(t);
  lose(g, t);
  assert.equal(goalNow(g), RESUME_LOST);
  assert.equal(meterWords(RESUME_LOST, g), '0 / 1 tower upgrade');
  const spot = t.def.board.spots.findIndex((s, i) => !towerAt(t, i) && buildTower(g, t, i, 'crossbow'));
  assert.ok(spot >= 0, 'built a tower');
  assert.equal(meterWords(RESUME_LOST, g), '1 / 1 tower upgrade');
  upgradeTower(g, t, spot);
  assert.equal(meterWords(RESUME_LOST, g), '1 / 1 tower upgrade', 'never past its mark');
});

test('at the wall the strip names towers in its count', () => {
  const g = newGame('fix3i-wall', 'gulch'), t = g.town; rich(t);
  lose(g, t, 'vault'); lose(g, t, 'vault');
  assert.equal(goalNow(g), RESUME_WALL);
  assert.equal(meterWords(RESUME_WALL, g), '0 / ' + WALL_UPS + ' tower upgrades');
});

test("Auto's card on the map and Auto's line count in the strip's form, never an order", () => {
  // the Gulch with the Capital and the War Office (Auto opens there), two towers, away in Iron Ridge
  const g = newGame('fix3i-auto', 'gulch'), G = g.town;
  G.bestWave = 20; G.coins = 1e9;
  foundTown(g, 'ridge'); g.towns.ridge.bestWave = CAPITAL_DEF.found.wave; setHold(g, g.towns.ridge, true);
  foundCapital(g); foundInstitution(g, 'war'); g.active = 'gulch';
  G.towers = [0, 1].map(spot => ({ spot, kind: 'crossbow', level: 5, path: 'a', cd: 0, spent: 0, pulses: 0 }));
  G.coins = 1e6; G.wave = 14; G.bestWave = 13; g.active = 'ridge';
  setAuto(g, G, 'retry', true); setAuto(g, G, 'towers', true); autoOf(g, G).wait = 1e9;
  fall(g, G, 'vault');
  // a vault that fell on a plain wave brings no boss back: the card names the wave it tries, as the box below does
  assert.equal(lostCard(G, g).lines[1], 'It tries wave 14 again after 1 tower upgrade.');
  g.step(.25);
  assert.equal(retryState(g, G), 'again');
  const rs = retryStat(g, G);
  assert.deepEqual(rs, { label: 'Back from wave 14', value: '0 / 1 tower upgrade', sub: 'Then it tries wave 14 again' });
  assert.equal(rs.value, upsCount(...retryUps(g, G)));
  assert.equal(retryWaitWords(g, G), '1 tower upgrade');
  const sheets = fs.readFileSync('src/ui/sheets.js', 'utf8');
  assert.ok(sheets.includes("'Back from wave ' + bw + ' · ' + upsCount(...retryUps(game, town))"), "Auto's line is the card's box in one line");
  assert.ok(!/Build or upgrade a tower'/.test(fs.readFileSync('src/ui/lost.js', 'utf8')), 'no order as a value');
});

test('a boss that got through says it lost the wave with hits left, on the map card as in town', () => {
  const town = { def: { name: 'Copper Gulch', short: 'Copper Gulch', boss: 'wagon' }, lost: { why: 'boss', wave: 20, back: 18, coins: 0 }, waves: {} };
  const loses = 'That loses the wave, even with hits left.';
  assert.ok(lostLine(town).includes('got through on wave 20. ' + loses));
  assert.ok(lostCard(town).lines[0].includes(loses));
  town.lost.why = 'vault';
  assert.ok(!lostLine(town).includes(loses), 'a fallen vault had no hits left');
});

test('the Auto switch is named for both losses, and its tip card says the same name', () => {
  assert.equal(RETRY_NAME, 'Try lost waves again');
  // the switch's line on the Auto sheet is read from the screen in tools/shots.js (auto-retry), not from the source
  const ex = EXPLAINERS.find(e => e.id === 'retry');
  assert.ok(ex.text.startsWith('Tap Auto and turn on ' + RETRY_NAME + '.'));
  assert.ok(ex.say({ boss: 'war wagon' }).startsWith('Tap Auto and turn on ' + RETRY_NAME + '.'));
  assert.ok(!/Fight the|Try the boss/.test(ex.text + ex.say({ boss: 'war wagon' })));
});

test('the new lines pass the words audit', () => {
  const town = { def: { name: 'Copper Gulch', short: 'Copper Gulch', boss: 'wagon' }, lost: { why: 'boss', wave: 20, back: 18 }, waves: {} };
  const ex = EXPLAINERS.find(e => e.id === 'retry');
  for (const s of [RESUME_LOST.text, RETRY_NAME, lostLine(town), upsCount(0, 1), upsCount(2, 8), ex.text, 'Back from wave 20 · 0 / 1 tower upgrade']) assert.deepEqual(textIssues(s), [], s);
});
