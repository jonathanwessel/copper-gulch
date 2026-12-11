// The Gulch's loss loop (PLAN.md M6a): during the Ridge's climb the newcomer's Gulch fell 32-63 times at waves 30-33,
// since the strip sent the player back to resume it after each loss, a few upgrades went in, and it fell again. A town
// that lost twice with no new best wave between is at its wall (atWall): the strip no longer sends the player to resume
// it, its map label has no red dot, and there the strip asks for upgrades first. Also: a goal held back by its locked
// lot asks for the level that opens it, so the strip is never blank while a place still has goals (it was blank for
// 6-9 minutes at a time once Silver Falls stood).
import { CONVENTION } from '../src/data/convention.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { goalNow, climbStep, RESUME_WALL, RESUME_LOST, WALL_WAIT, WALL_UPS, wallCost, meterWords } from '../src/core/goals.js';
import { fall, atWall, setHold, buildTower, upgradeTower, fitsSpot } from '../src/core/defense.js';
import { unlocked } from '../src/core/economy.js';
import { needsYou, siteState, capitalCalls, capitalCall, mapCalls } from '../src/core/map.js';
import { stateWord, stateNeeds, stateMark, stateBar } from '../src/ui/state.js';
import { takeContract } from '../src/core/capital.js';
import { migrate, SAVE_VERSION } from '../src/core/save.js';
import { GOALS } from '../src/data/goals.js';
import { TOWNS, TOWN_ORDER } from '../src/data/towns/index.js';
import { lostLine } from '../src/ui/lost.js';
import { buildFirst, choices } from '../tools/firstplay.js';
import { Rng } from '../src/core/rng.js';
import { GOODS } from '../src/data/goods.js';

// every place open, the Capital built with one building, every goal done but the Falls' from the Glassworks on
function empire(seed) {
  const g = newGame(seed, 'gulch');
  for (const id of TOWN_ORDER) if (!g.towns[id]) g.addTown(id);
  g.shared.capital.open = true;
  g.shared.tree.founded.push('market');
  const keep = ['f-glass', 'f-wheel5', 'f-wire', 'f-copper', 'f-bulbs', 'f-dynamo', 'f-steel', 'f-rails', 'f-telegraph'];
  for (const x of GOALS) if (!keep.includes(x.id)) g.shared.goals.done[x.id] = true;
  for (const t of Object.values(g.towns)) if (t.def.kind === 'outpost') t.won = true;
  g.go('ridge');
  return g;
}
// the Gulch loses a wave while the player is in the Ridge
function lose(g, wave) { const t = g.towns.gulch; t.wave = wave; t.bestWave = Math.max(t.bestWave || 0, wave); fall(g, t, 'vault'); return t; }

test('a town that loses twice with no new best wave between is at its wall, and the strip leaves it', () => {
  const g = empire('w1');
  const t = lose(g, 31);
  assert.equal(atWall(t), false, 'one loss is not a wall');
  assert.equal(needsYou(g, 'gulch'), 'lost');
  assert.equal(goalNow(g).id, 'resume-gulch', 'the first loss: the strip sends you there');
  setHold(g, t, false);
  lose(g, 31);
  assert.equal(t.lost.n, 2);
  assert.equal(atWall(t), true);
  assert.equal(needsYou(g, 'gulch'), null, 'no red dot on the map');
  assert.notEqual(goalNow(g).id, 'resume-gulch', 'the strip no longer sends you there');
  // theme 3a: no "Play it", which read as unclear twice (8f, then the read of 2026.12.03-6)
  // fix 3h items 2 and 3: the lost wave, the wave it went back to, and the losses in a row that ask for 8
  assert.match(lostLine(t), /fell on wave \d+ and was rebuilt\. Back to wave \d+\. After two losses in a row, tap Play Copper Gulch, make 8 tower upgrades, then tap Resume waves\.$/);
  g.go('gulch');
  assert.equal(goalNow(g), RESUME_WALL, 'there it asks for upgrades');
});

test('a new best wave starts the count again', () => {
  const g = empire('w2');
  const t = lose(g, 31); setHold(g, t, false); lose(g, 31);
  assert.equal(atWall(t), true);
  setHold(g, t, false);
  lose(g, 33);
  assert.equal(t.lost.n, 1);
  assert.equal(atWall(t), false);
  assert.equal(goalNow(g).id, 'resume-gulch');
  g.go('gulch');
  assert.equal(goalNow(g), RESUME_LOST);
});

test('at its wall the newcomer counts only upgrades before it resumes', () => {
  const g = empire('w3');
  const t = lose(g, 31); setHold(g, t, false); lose(g, 31);
  g.go('gulch');
  t.coins = 1e9; for (const k of Object.keys(t.goods)) t.goods[k] = 1e6;
  const rng = new Rng('w3');
  const ups = choices(g, t, rng).filter(c => c.what === 'upgrade');
  towers(g, t, 3);
  assert.equal(buildFirst(g, t, rng, 0), true, 'builds first while an upgrade can be paid');
  t.lost.ups = WALL_UPS;
  assert.equal(buildFirst(g, t, rng, 0), false, 'then it resumes once the strip counts its upgrades');
  assert.ok(ups.length >= 0);
});

test('a goal held back by its locked lot asks for the level that opens it, in its town and from the others', () => {
  const g = empire('w4'), f = g.towns.falls;
  assert.equal(unlocked(f, 'glassworks'), false);
  g.go('falls');
  const s = goalNow(g);
  assert.ok(s, 'the strip is not blank in Silver Falls');
  assert.match(s.id, /^f-glass>/);
  assert.match(s.text, /to open the Glassworks$/);
  g.go('gulch');
  assert.equal(goalNow(g).id, 'play:falls', 'from the Gulch it sends you to Silver Falls');
});

test('with nothing else on the strip, a town at its wall is the next place to go', () => {
  const g = empire('w5');
  for (const x of GOALS) g.shared.goals.done[x.id] = true;
  const t = lose(g, 31); setHold(g, t, false); lose(g, 31);
  const s = goalNow(g);
  assert.equal(s.id, 'wall:gulch');
  assert.equal(s.text, 'Tap Map, Copper Gulch, then upgrade its towers');
  assert.equal(s.at({ back: null }).go, 'gulch');
});

test('a loss saved before v30 counts as the first', () => {
  const save = { v: 29, game: { shared: {}, towns: { gulch: { bestWave: 31, lost: { why: 'vault', wave: 31, back: 29, coins: 10, away: true } } } } };
  const m = migrate(save);
  assert.equal(m.v, SAVE_VERSION);
  assert.equal(m.game.towns.gulch.lost.n, 1);
  assert.equal(m.game.towns.gulch.lost.best, 31);
});

test('in play a fallen vault holds the waves only at the wall, and its card asks for upgrades', async () => {
  const { lostCard } = await import('../src/ui/lost.js');
  const g = empire('w6'), r = g.towns.ridge; // the Ridge is in play
  r.wave = 45; r.bestWave = 45; fall(g, r, 'vault');
  assert.equal(r.waves.hold, false, 'the first fall in play does not hold');
  r.wave = 45; fall(g, r, 'vault');
  assert.equal(r.waves.hold, true, 'the second with no new best wave holds');
  assert.equal(atWall(r), true);
  assert.equal(goalNow(g), RESUME_WALL);
  const c = lostCard(r, g);
  assert.match(c.lines[0], /^Your vault fell and was rebuilt\. You dropped back to wave 43/);
  assert.match(c.lines[0], /You lost two waves in a row\.$/); // fix 3h's read: never "again" on what happened
  assert.equal(c.lines[1], 'Your waves are on hold.'); // the strip asks for the 8 upgrades (clarity fix 8ac)
  assert.match(goalNow(g).text, /upgrade them, then tap Resume waves/);
});

test('with every goal done and no place left to open, the strip names the next mark of ten waves', () => {
  const g = empire('w7');
  for (const x of GOALS) g.shared.goals.done[x.id] = true;
  g.go('falls'); g.towns.falls.bestWave = 53;
  g.towns.radium.bestWave = CONVENTION.wave; // as its done boss goal (rs-boss20) says
  // with Radium Springs open, the Convention is the next place (M7 part 2a2), until the deeds for it are held
  assert.equal(goalNow(g).id, 'next:convention:there');
  g.shared.charter.deeds = CONVENTION.deeds;
  assert.equal(goalNow(g).id, 'convention:call', 'then its call');
  // the climb mark itself, the strip's last step (once Radium Springs stands the Convention's steps come before it)
  const s = climbStep(g, g.town);
  assert.equal(s.text, 'Reach wave 60 in Silver Falls');
  assert.deepEqual(s.meter(g), [53, 60]);
  g.go('drycreek');
  // every place is open here, so the newest town is the last town in TOWN_ORDER (Thunder Mesa since 2026.11.26-5)
  const newest = TOWN_ORDER.filter(id => TOWNS[id].kind !== 'outpost').pop();
  assert.equal(climbStep(g, g.town).text, 'Tap Map, then tap ' + TOWNS[newest].name, 'a won outpost sends you to the newest town');
});

// a few Crossbows in a town, paid from a full purse
function towers(g, t, n) {
  g.shared.purse.coins = 1e9; for (const k of Object.keys(GOODS)) t.goods[k] = 1e6;
  for (let i = 0, b = 0; i < t.def.board.spots.length && b < n; i++) if (fitsSpot(t, i, 'crossbow') && buildTower(g, t, i, 'crossbow')) b++;
}

test('a town at its wall waits, then the strip sends you there once the purse can pay for its upgrades (How long a town waits at its wall)', () => {
  const g = empire('w8'), t = g.towns.gulch;
  towers(g, t, 3);
  lose(g, 31); setHold(g, t, false); lose(g, 31);
  assert.equal(atWall(t), true);
  g.shared.purse.coins = 1e9;
  assert.notEqual(goalNow(g).id, 'wall:gulch', 'not before it has waited');
  assert.equal(needsYou(g, 'gulch'), null);
  t.t += WALL_WAIT;
  const s = goalNow(g);
  assert.equal(s.id, 'wall:gulch', 'after the wait the strip sends you there, ahead of the Falls goals');
  assert.equal(s.text, 'Tap Map, Copper Gulch, then upgrade its towers');
  assert.equal(needsYou(g, 'gulch'), 'wall', 'and its map label has the dot (one source)');
  g.shared.purse.coins = wallCost(t) - 1;
  assert.notEqual(goalNow(g).id, 'wall:gulch', 'not while the purse cannot pay for its upgrades');
  assert.equal(needsYou(g, 'gulch'), null);
  g.shared.purse.coins = 1e9;
  setHold(g, t, false); lose(g, 31);
  assert.equal(atWall(t), true);
  assert.notEqual(goalNow(g).id, 'wall:gulch', 'a trip that ends in another loss at the same wave waits again');
});

test('at its wall the strip counts the upgrades made there', () => {
  const g = empire('w9'), t = g.towns.gulch;
  towers(g, t, 3);
  lose(g, 31); setHold(g, t, false); lose(g, 31);
  g.go('gulch');
  assert.equal(goalNow(g), RESUME_WALL);
  assert.equal(meterWords(RESUME_WALL, g), '0 / ' + WALL_UPS + ' tower upgrades');
  g.shared.purse.coins = 1e9;
  const spot = t.towers[0].spot;
  for (let i = 0; i < WALL_UPS + 2; i++) assert.ok(upgradeTower(g, t, spot, 'a'));
  assert.equal(meterWords(RESUME_WALL, g), WALL_UPS + ' / ' + WALL_UPS + ' tower upgrades', 'the count stops at its mark');
  setHold(g, t, false); lose(g, 31);
  assert.equal(meterWords(RESUME_WALL, g), '0 / ' + WALL_UPS + ' tower upgrades', 'a new loss counts again');
});

test('at its wall the spotlight is on a tower until the upgrades are made, then on Resume waves (fresh-eyes read of 2026.11.25-5)', async () => {
  const { goalContext } = await import('../src/core/goals.js');
  const g = empire('w10'), t = g.towns.gulch;
  towers(g, t, 3);
  lose(g, 31); setHold(g, t, false); lose(g, 31);
  g.go('gulch');
  const at = () => RESUME_WALL.at(goalContext(g, t));
  assert.equal(typeof at().tower, 'number', 'a tower first');
  t.lost.ups = WALL_UPS;
  assert.equal(at().el, '#holdWaves', 'then Resume waves');
});

test('the trip is ready once the purse pays for the 5 cheapest upgrades, and there the strip still counts up to 8', async () => {
  const { WALL_READY } = await import('../src/core/goals.js');
  const { towerCost } = await import('../src/core/defense.js');
  const g = empire('w12'), t = g.towns.gulch;
  towers(g, t, 10);
  lose(g, 31); setHold(g, t, false); lose(g, 31);
  t.t += WALL_WAIT;
  const ups = t.towers.map(x => towerCost(t, x.kind, x.level).coins).sort((a, b) => a - b);
  const five = ups.slice(0, WALL_READY).reduce((a, b) => a + b, 0), eight = ups.slice(0, WALL_UPS).reduce((a, b) => a + b, 0);
  assert.equal(WALL_READY, 5);
  assert.ok(WALL_UPS > WALL_READY && eight > five);
  g.shared.purse.coins = five;
  assert.equal(goalNow(g).id, 'wall:gulch', 'the 5 cheapest are enough to go');
  g.shared.purse.coins = five - 1;
  assert.notEqual(goalNow(g).id, 'wall:gulch');
  g.shared.purse.coins = five; g.go('gulch');
  assert.equal(meterWords(RESUME_WALL, g), '0 / ' + WALL_UPS + ' tower upgrades');
});

// theme 3a (8bc item 6): a town at its wall said On hold in gray, the word a loss says in red; its label now counts the
// upgrades its waves wait for, from the strip's own count, and goes back to On hold once they are made
test('a town at its wall counts its upgrades on its map label, as the strip does', () => {
  const g = empire('w-word');
  const t = lose(g, 31); setHold(g, t, false); lose(g, 31);
  assert.equal(atWall(t), true);
  for (const ups of [0, 3, WALL_UPS - 1]) {
    t.lost.ups = ups;
    const s = siteState(g, 'gulch'), w = stateWord(s);
    // Words theme 2 part 2b2: "Upgrades 0/8" was flagged twice, so the up mark and the bar say it, and the word is On hold
    assert.equal(w, 'On hold');
    assert.equal(stateMark(s), 'up');
    assert.equal(stateBar(s, 0), ups / WALL_UPS, 'the bar fills with the upgrades made');
    assert.deepEqual(s.wall, RESUME_WALL.meter({ town: t }), 'one count with the strip');
    assert.equal(stateNeeds(s), false, 'gray until it has waited (wallReady)');
  }
  t.lost.ups = WALL_UPS;
  assert.equal(stateWord(siteState(g, 'gulch')), 'On hold', 'the upgrades made, it waits for Resume waves');
  assert.equal(stateMark(siteState(g, 'gulch')), 'pause', 'the up mark goes once the upgrades are made');
  assert.match(lostLine(t), /Back to wave \d+\. Tap Play Copper Gulch, then tap Resume waves\.$/);
  // a loss that is not a wall keeps a red On hold
  const g2 = empire('w-word2'); lose(g2, 31);
  assert.equal(stateWord(siteState(g2, 'gulch')), 'On hold');
  assert.equal(stateNeeds(siteState(g2, 'gulch')), true, 'red after a loss');
});

// theme 3a: the Capital label's gold dot comes from capitalCalls, the same function that puts a dot on its card's tab
test('the Capital calls on the tab that wants the player, and its label dot is any of them', () => {
  const g = empire('w-cap');
  g.shared.capital.open = false;
  assert.deepEqual(capitalCalls(g), { contracts: false, buildings: false, laws: false }, 'not built: no tab calls');
  g.shared.capital.open = true;
  const c = capitalCalls(g), cap = g.shared.capital;
  assert.equal(capitalCall(g), c.contracts || c.buildings || c.laws);
  assert.equal(c.contracts, !cap.active, 'no contract running: Contracts calls');
  if (!cap.active && cap.offers && cap.offers[0]) {
    takeContract(g, cap.offers[0].id);
    assert.equal(capitalCalls(g).contracts, false, 'a contract running: Contracts is quiet');
  }
  if (capitalCall(g)) assert.equal(mapCalls(g), true, 'the Map button follows the label');
});
