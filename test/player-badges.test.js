// Badges (M7, Juice and extras part 5, src/core/badges.js): earned from the game's state (or a clean boss wave's end),
// told once by a 'badge' event, never while a save loads, kept through charters and the Convention, given to an old save
// by the rule the game plays by (the v41 migration), and listed on the Menu with Pioneer only once earned.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, loadGame } from '../src/core/setup.js';
import { encode, migrate, SAVE_VERSION } from '../src/core/save.js';
import { earnedNow, bossesBeaten, hasBadge, badgeCount, badgesLeft, badgeRows, badgeTally, checkBadges, firstBadgeLine, badgeBanner, badgeLine, badgeFirstOpen, CHECK_EVERY } from '../src/core/badges.js';
import { BADGES, BADGE } from '../src/data/badges.js';
import { startWave } from '../src/core/defense.js';
import { signCharter } from '../src/core/charter.js';
import { callConvention } from '../src/core/convention.js';
import { foundCapital } from '../src/core/capital.js';
import { grantPioneer } from '../src/core/pioneer.js';
import { CONVENTION } from '../src/data/convention.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { PIONEER } from '../src/data/perks.js';
import { EXPLAINERS } from '../src/data/explainers.js';

const steps = (g, n) => { for (let i = 0; i < n; i++) g.step(); };
const heard = g => { const out = []; g.bus.on('badge', e => out.push(e)); return out; };

test('every badge has a name, a banner line and a group, with no colon or semicolon in either', () => {
  assert.equal(new Set(BADGES.map(b => b.id)).size, BADGES.length);
  for (const b of BADGES) {
    assert.ok(b.name && b.done && b.group, b.id);
    assert.doesNotMatch(b.name + b.done, /[;:]/, b.id);
  }
  assert.equal(badgeBanner('boss:wagon'), 'New badge. War wagon. You beat the war wagon.');
  for (const b of BADGES) assert.ok(b.how && !/[;:]/.test(b.how), b.id + ' how');
});

test('a boss is beaten once its town stands past its boss wave, by its best wave or its record', () => {
  const g = newGame('bd1', 'gulch'), gu = g.town;
  assert.deepEqual([...bossesBeaten(gu)], []);
  gu.bestWave = 9; assert.deepEqual([...bossesBeaten(gu)], []);
  gu.bestWave = 10; assert.deepEqual([...bossesBeaten(gu)], ['wagon']);
  gu.bestWave = 0; gu.record = 31; assert.deepEqual([...bossesBeaten(gu)], ['wagon'], 'a charter keeps its record');
  // Thunder Mesa's first boss is the war wagon and the pirate airship comes from wave 20 (bossAt)
  const m = g.addTown('mesa');
  m.bestWave = 19; assert.deepEqual([...bossesBeaten(m)], ['wagon']);
  m.bestWave = 20; assert.deepEqual([...bossesBeaten(m)].sort(), ['skypirate', 'wagon']);
  // an outpost with its own list of boss waves
  const d = g.addTown('drycreek'); d.bestWave = 10;
  assert.deepEqual([...bossesBeaten(d)], ['bandits']);
});

test('the state earns bosses, towns, charters, the Capital, the Convention and Pioneer', () => {
  const g = newGame('bd2', 'gulch');
  assert.deepEqual(earnedNow(g), ['town:gulch', 'boss:bandits'], 'a game that starts in the Gulch has it open, and so beat the bandit wagon that opens it');
  assert.deepEqual(earnedNow(newGame('bd2b')), [], 'a new game in Dry Creek has none');
  g.towns.gulch.bestWave = 10; g.towns.gulch.charters = 1;
  const r = g.addTown('ridge'); r.bestWave = CAPITAL_DEF.found.wave; g.shared.purse.coins = 1e12;
  foundCapital(g);
  const now = new Set(earnedNow(g));
  for (const id of ['boss:wagon', 'boss:train', 'charter:gulch', 'town:gulch', 'town:ridge', 'town:capital']) assert.ok(now.has(id), id);
  assert.ok(!now.has('charter:ridge') && !now.has('convention') && !now.has('pioneer') && !now.has('clean'));
  grantPioneer(g, PIONEER.from);
  g.shared.legacy.offered = true;
  const later = new Set(earnedNow(g));
  assert.ok(later.has('pioneer') && later.has('convention'));
});

test('a badge is told once by the step that earns it, and the first one names itself', () => {
  const g = newGame('bd3'), told = heard(g);
  for (const t of Object.values(g.towns)) t.waves.hold = true;
  steps(g, CHECK_EVERY);
  assert.equal(told.length, 0);
  g.town.bestWave = 10; steps(g, CHECK_EVERY);
  assert.deepEqual(told, [{ id: 'boss:bandits', n: 1 }]); told.length = 0;
  g.addTown('gulch'); g.go('gulch'); for (const t of Object.values(g.towns)) t.waves.hold = true; steps(g, CHECK_EVERY);
  assert.deepEqual(told, [{ id: 'town:gulch', n: 2 }]); told.length = 0;
  g.town.bestWave = 10;
  steps(g, CHECK_EVERY);
  assert.deepEqual(told, [{ id: 'boss:wagon', n: 3 }]);
  steps(g, CHECK_EVERY * 3);
  assert.equal(told.length, 1, 'never twice');
  assert.equal(firstBadgeLine(g), 'You beat the bandit wagon');
  g.addTown('ridge');
  steps(g, CHECK_EVERY);
  assert.deepEqual(told.map(e => e.id), ['boss:wagon', 'town:ridge']);
  assert.equal(told[1].n, 4);
  assert.equal(firstBadgeLine(g), 'You beat the bandit wagon', 'the first stays the first');
});

/* A boss wave played to its end with its raiders taken off the road, and `leaks` raiders through. */
function bossWaveEnd(seed, leaks) {
  const g = newGame(seed, 'drycreek'), d = g.town;
  d.wave = 10; d.waves.phase = 'break'; d.waves.timer = 0; d.waves.hold = false;
  assert.ok(startWave(g, d));
  d.waves.queue = []; d.waves.foes = []; d.waves.leaks = leaks;
  const told = heard(g), clears = []; g.bus.on('wave:clear', e => clears.push(e));
  // the wave ends at the first step; the state's badges are read at the next step that checks
  steps(g, CHECK_EVERY * 2);
  return { g, told, clears };
}
test('a boss wave beaten with no raider through earns Perfect boss wave, told by the wave end', () => {
  const a = bossWaveEnd('bd4', 0);
  assert.equal(a.clears.length, 1);
  assert.equal(a.clears[0].clean, true); assert.equal(a.clears[0].boss, true);
  assert.ok(hasBadge(a.g, 'clean'));
  assert.ok(hasBadge(a.g, 'boss:bandits'), 'and its boss');
  const b = bossWaveEnd('bd5', 1);
  assert.equal(b.clears[0].clean, false);
  assert.ok(!hasBadge(b.g, 'clean'), 'one raider through');
  assert.ok(hasBadge(b.g, 'boss:bandits'));
  // a wave that is not a boss wave earns nothing, clean or not
  const g = newGame('bd6', 'drycreek');
  g.bus.emit('wave:clear', { town: 'drycreek', wave: 3, clean: true, boss: false });
  assert.ok(!hasBadge(g, 'clean'));
});

test('badges are kept through a charter and through the Convention', () => {
  const g = newGame('bd7', 'gulch');
  for (const id of ['drycreek', 'ridge', 'falls', 'mesa', 'radium']) g.addTown(id);
  g.towns.gulch.bestWave = 40; g.towns.ridge.bestWave = CAPITAL_DEF.found.wave; g.shared.purse.coins = 1e12;
  foundCapital(g);
  g.towns.mesa.bestWave = 45; g.towns.radium.bestWave = CONVENTION.wave;
  for (const t of Object.values(g.towns)) t.waves.hold = true;
  steps(g, CHECK_EVERY);
  assert.ok(signCharter(g, g.towns.gulch) > 0);
  steps(g, CHECK_EVERY);
  assert.ok(hasBadge(g, 'boss:wagon') && hasBadge(g, 'charter:gulch'), 'a charter starts the town over, its badges stay');
  g.shared.charter.deeds = CONVENTION.deeds + 5;
  steps(g, CHECK_EVERY);
  assert.ok(hasBadge(g, 'convention'), 'offered');
  const before = badgeCount(g);
  assert.ok(callConvention(g) > 0);
  assert.equal(badgeCount(g), before, 'the Convention keeps every badge');
  steps(g, CHECK_EVERY * 2);
  assert.ok(hasBadge(g, 'town:radium') && hasBadge(g, 'town:capital'));
  // and a later badge is still told in the new life (the bus and this game object carry over)
  const told = heard(g);
  const back = loadGame(JSON.parse(encode(g, 0)).game);
  assert.equal(badgeCount(back), before, 'and the save');
  g.bus.emit('wave:clear', { town: 'drycreek', wave: 10, clean: true, boss: true });
  assert.deepEqual(told.map(e => e.id), ['clean']);
});

test('a v40 save gets the badges its state shows, quietly, and keeps playing for the rest', () => {
  const g = newGame('bd8', 'gulch');
  g.towns.gulch.bestWave = 25; g.towns.gulch.charters = 1; g.addTown('ridge');
  const s = JSON.parse(encode(g, 0));
  s.v = 40; delete s.game.shared.badges;
  const m = migrate(s);
  assert.equal(m.v, SAVE_VERSION);
  assert.deepEqual(m.game.shared.badges, { got: {} });
  const old = loadGame(m.game);
  for (const id of ['boss:wagon', 'charter:gulch', 'town:gulch', 'town:ridge']) assert.ok(hasBadge(old, id), id);
  const told = heard(old);
  for (const t of Object.values(old.towns)) t.waves.hold = true;
  steps(old, CHECK_EVERY);
  assert.equal(told.length, 0, 'the badges a save brings are not told as new');
  assert.ok(badgesLeft(old).includes('clean'));
  assert.ok(!badgesLeft(old).includes('pioneer'), 'Pioneer is left out of what is left');
});

test('the Menu lists every group, Pioneer only once earned, and counts what it lists', () => {
  const g = newGame('bd9');
  let rows = badgeRows(g);
  assert.deepEqual(rows.map(r => r.id), ['boss', 'town', 'charter', 'feat']);
  assert.ok(!rows.flatMap(r => r.badges).some(b => b.id === 'pioneer'));
  assert.deepEqual(badgeTally(g), { got: 0, of: BADGES.length - 1 });
  grantPioneer(g, PIONEER.from); checkBadges(g);
  rows = badgeRows(g);
  assert.ok(rows.flatMap(r => r.badges).find(b => b.id === 'pioneer').got);
  assert.deepEqual(badgeTally(g), { got: 1, of: BADGES.length });
});

test('the Badges card waits for a town and its first minutes, and says the first badge or the count', () => {
  const e = EXPLAINERS.find(x => x.id === 'badges');
  assert.ok(e && e.covers.includes('system:badges'));
  assert.equal(e.when({ badges: 0, outpost: false, t: 999 }), false);
  assert.equal(e.when({ badges: 1, outpost: true, t: 999 }), false, 'not in Dry Creek, whose won card sends the player on');
  assert.equal(e.when({ badges: 1, outpost: false, t: 60 }), false);
  assert.equal(e.when({ badges: 1, outpost: false, t: 300 }), true);
  assert.equal(e.say({ badges: 1, badgeFirst: BADGE['boss:bandits'].done }).split('.')[0], 'You beat the bandit wagon and earned a badge');
  assert.match(e.say({ badges: 7 }), /^You earned 7 badges so far\./);
  // the line under the chips: what earned it, or what earns it; before a tap, the first not earned
  const g = newGame('bd10', 'gulch'); checkBadges(g);
  assert.equal(badgeFirstOpen(g), 'boss:wagon');
  assert.equal(badgeLine(g, 'boss:bandits'), 'You beat the bandit wagon.', 'the Gulch open means the bandit wagon fell (fix 3b item 1)');
  assert.equal(badgeLine(g, 'town:gulch'), 'You opened Copper Gulch.');
  assert.equal(badgeLine(g, 'charter:ridge'), 'Not yet. Sign a charter in Iron Ridge. Charters open later in the game.');
  assert.equal(badgeBanner('charter:ridge'), 'New badge. Iron Ridge charter. You signed a charter in Iron Ridge.', 'a charter chip says which Iron Ridge it is');
  // the first card names its first few badges
  assert.equal(e.say({ badges: 3, badgeDones: ['You opened Copper Gulch', 'You beat the bandit wagon', 'You beat the war wagon'] }).split('. You keep')[0], 'You earned 3 badges. You opened Copper Gulch. You beat the bandit wagon. You beat the war wagon');
  assert.equal(e.say({ badges: 2, badgeDones: ['You opened Copper Gulch', 'You beat the war wagon'] }).split('. You keep')[0], 'You earned 2 badges. You opened Copper Gulch. You beat the war wagon');
});
