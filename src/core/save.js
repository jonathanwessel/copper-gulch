/* The save format. A save is JSON: { v, at, game }. `v` is the shape's version: any change to the shape bumps it and
   adds a migration from the version before, so every old save still loads. `at` is the wall-clock time of the save
   in ms (passed in; the core never reads the clock), used for offline catch-up.
   Storage itself (cg-* keys, slots, export and import) belongs to the interface; this module only encodes. */

import { GOALS } from '../data/goals.js';

import { LAWS } from '../data/laws.js';
export const SAVE_VERSION = 41;

/* MIGRATIONS[n] turns a version-n save into version n+1. Version 0 is the bare game object with no wrapper. */
export const MIGRATIONS = {
  0: s => ({ v: 1, at: s.at || 0, game: s.game || s }),
  // v2: waves can be held (town.waves.hold), and the explainers seen are kept (game.shared.seen)
  1: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t.waves && t.waves.hold === undefined) t.waves.hold = false;
    g.shared = g.shared || {}; g.shared.seen = g.shared.seen || {};
    return { ...s, v: 2, game: g };
  },
  // v3: lobbed shells in the air and burning ground are part of a town's waves
  2: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t.waves) { t.waves.shells = t.waves.shells || []; t.waves.fires = t.waves.fires || []; }
    return { ...s, v: 3, game: g };
  },
  // v4: each good has a "Keep for towers" switch, on unless the good is listed in town.reserveOff
  3: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) t.reserveOff = t.reserveOff || {};
    return { ...s, v: 4, game: g };
  },
  // v5: town research runs one item at a time (town.lab); a town that already has its Sawmill has research open
  4: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) {
      t.research = t.research || {}; t.lab = t.lab || null; t.flags = t.flags || {};
      if ((t.buildings || {}).saw > 0) t.flags['open:research'] = true;
    }
    return { ...s, v: 5, game: g };
  },
  // v6: charters and deeds (game.shared.charter); no deeds yet, the charter not yet offered, no perks picked
  5: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    g.shared.charter = { deeds: 0, signed: 0, offered: false, perks: {}, last: null, ...(g.shared.charter || {}) };
    return { ...s, v: 6, game: g };
  },
  // v7: a wave keeps its age (town.waves.age, seconds since it started), so the next one keeps the wave pace
  6: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t.waves && t.waves.age === undefined) t.waves.age = 0;
    return { ...s, v: 7, game: g };
  },
  // v8: the game starts in Dry Creek Outpost. A game already in Copper Gulch gets the outpost as won and running
  // (its buildings at level 5 and two Crossbows); loadGame opens it from game.shared.grant.
  7: s => {
    const g = s.game || {}, towns = g.towns || {};
    if (towns.gulch && !towns.drycreek) { g.shared = g.shared || {}; g.shared.grant = { ...(g.shared.grant || {}), drycreek: true }; }
    return { ...s, v: 8, game: g };
  },
  // v9: a town counts the coins its outposts' sales paid in (town.fromOutposts), which deeds leave out
  8: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t.fromOutposts === undefined) t.fromOutposts = 0;
    return { ...s, v: 9, game: g };
  },
  // v10: the goal strip (game.shared.goals). A game already in Copper Gulch has done Dry Creek's goals; one past the
  // Gulch's first war wagon, or one that signed a charter, needs no goals at all.
  9: s => {
    const g = s.game || {}, towns = g.towns || {}, sh = g.shared = g.shared || {};
    const goals = sh.goals = { done: {}, visited: {}, off: false, ...(sh.goals || {}) };
    if (towns.gulch) {
      goals.visited.gulch = true;
      for (const x of GOALS) if (x.town === 'drycreek') goals.done[x.id] = true;
      if ((towns.gulch.bestWave || 0) >= 10 || ((sh.charter || {}).signed || 0) > 0) goals.off = true;
    }
    return { ...s, v: 10, game: g };
  },
  // v11: a town remembers its best wave from before its last charter (town.record), so those waves can be called at
  // once. A town that signed a charter takes it from the last charter's wave when that charter was its own.
  10: s => {
    const g = s.game || {}, last = ((g.shared || {}).charter || {}).last;
    for (const [id, t] of Object.entries(g.towns || {})) if (t.record === undefined) t.record = last && last.town === id && t.charters ? last.wave || 0 : 0;
    return { ...s, v: 11, game: g };
  },
  // v12: one coin purse for the whole empire (game.shared.purse): every town's coins added up; recent earnings start at 0
  11: s => {
    const g = s.game || {}, sh = g.shared = g.shared || {};
    let n = (sh.purse && sh.purse.coins) || 0;
    for (const t of Object.values(g.towns || {})) { n += t.coins || 0; delete t.coins; if (t.recent === undefined) t.recent = 0; }
    sh.purse = { coins: n };
    return { ...s, v: 12, game: g };
  },
  // v13: game.prev, the last place in play before this one (the top bar's back button); old saves start with none
  12: s => {
    const g = s.game || {};
    if (g.prev === undefined) g.prev = null;
    return { ...s, v: 13, game: g };
  },
  // v14: the Capital (game.shared.capital, src/core/capital.js): not built yet in every old save; the game fills in the
  // rest of its state (the contract board, its random stream) when it loads
  13: s => {
    const g = s.game || {}, sh = g.shared = g.shared || {};
    if (!sh.capital) sh.capital = { open: false, influence: 0, earned: 0, filled: 0, offers: [], active: null };
    return { ...s, v: 14, game: g };
  },
  // v15: institutions and the Empire tree (game.shared.tree, src/core/tree.js): none founded in every old save
  14: s => {
    const g = s.game || {}, sh = g.shared = g.shared || {};
    if (!sh.tree) sh.tree = { founded: [], nodes: {}, spent: 0 };
    return { ...s, v: 15, game: g };
  },
  // v16: Automation (game.shared.auto, src/core/automation.js): every switch Off in every old save
  15: s => {
    const g = s.game || {}, sh = g.shared = g.shared || {};
    if (!sh.auto) sh.auto = {};
    return { ...s, v: 16, game: g };
  },
  // v17: Keep trying the boss (src/core/automation.js): the switch Off and no try running in every old save
  16: s => {
    const g = s.game || {}, sh = g.shared = g.shared || {};
    for (const a of Object.values(sh.auto || {})) { if (a.retry === undefined) a.retry = false; if (a.boss === undefined) a.boss = null; }
    return { ...s, v: 17, game: g };
  },
  // v18: Silver Falls has 3 mortar pits, not 4 (src/data/towns/falls.js): the east pit by the rock cut (old 13) is gone,
  // and pit 13 is now the pit by the vault (old 15). A Mortar by the vault keeps its place under its new number. A Mortar
  // on the east pit moves to the pit by the vault when that is free; when it is not, it comes down with every coin spent
  // on it back in the purse.
  17: s => {
    const g = s.game || {}, f = g.towns && g.towns.falls;
    if (f && Array.isArray(f.towers)) {
      const east = f.towers.find(t => t.spot === 13), south = f.towers.find(t => t.spot === 15);
      if (east && south) {
        f.towers = f.towers.filter(t => t !== east);
        const sh = g.shared = g.shared || {}; sh.purse = sh.purse || { coins: 0 }; sh.purse.coins = (sh.purse.coins || 0) + (east.spent || 0);
      }
      if (south) south.spot = 13; // the east Mortar alone keeps number 13, which is now the pit by the vault
    }
    return { ...s, v: 18, game: g };
  },
  // v19: the Goods sheet's "Keep for towers · Normal / Lots" (src/core/defense.js, towerReserve): every town of an old save on Normal
  18: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t && t.stock !== 'lots') t.stock = 'normal';
    return { ...s, v: 19, game: g };
  },
  // v20: research can line up one item while another runs (src/core/research.js, town.labNext): none lined up yet
  19: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t && t.labNext === undefined) t.labNext = null;
    return { ...s, v: 20, game: g };
  },
  // v21: a wave keeps how many raiders it started with (waves.size, for the map's progress bar): a wave on the road
  // counts what is left
  20: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) {
      const w = t && t.waves;
      if (w && w.size === undefined) w.size = w.phase === 'wave' ? (w.queue || []).length + (w.foes || []).length : 0;
    }
    return { ...s, v: 21, game: g };
  },
  // v22: the second fork at level 20 (src/data/towers.js, FORKS): every tower has taken none yet, and no raider rots
  21: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) {
      for (const x of (t && t.towers) || []) if (x.fork === undefined) x.fork = null;
      for (const f of (t && t.waves && t.waves.foes) || []) if (f.rot === undefined) f.rot = 0;
    }
    return { ...s, v: 22, game: g };
  },
  // v23: poison eats armor (src/data/towers.js, EATS_ARMOR): a raider keeps the share of its armor its poison eats
  22: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) for (const f of (t && t.waves && t.waves.foes) || []) if (f.eat === undefined) f.eat = 0;
    return { ...s, v: 23, game: g };
  },
  // v24: Call to arms (src/core/arms.js): no town has called its workers out yet
  23: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t && !t.arms) t.arms = { t: 0, cd: 0, clock: 0 };
    return { ...s, v: 24, game: g };
  },
  // v25: Keep trying the boss plays the wave before the lost one again (src/core/automation.js): no loss waiting to be
  // taken up (auto.fell), and a try in progress has not sent its auto:retry yet (boss.go). A town held after a loss with
  // the switch on plays on by itself once it loads.
  24: s => {
    const g = s.game || {};
    for (const a of Object.values((g.shared && g.shared.auto) || {})) { if (!a) continue; if (a.fell === undefined) a.fell = 0; if (a.boss && a.boss.go === undefined) a.boss.go = false; }
    return { ...s, v: 25, game: g };
  },
  // v26: booms and busts (src/core/market.js): the market's boom clock starts as in a new game (8 minutes, counted once
  // a second town is open), no boom on yet. Its own
  // random stream is made from the game's seed when it loads (market.setup). Sell modes need nothing: town.sell keeps
  // false for Off and gains 'skip' or 'boom'.
  25: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const m = g.shared.market = g.shared.market || { rate: {}, event: {}, sold: {} };
    if (m.wait === undefined) { m.wait = 480; m.boom = null; m.last = null; m.event = {}; }
    return { ...s, v: 26, game: g };
  },
  // v27: town orders (src/core/orders.js): their clock starts as in a new game (a minute, counted once two towns have
  // beaten wave 10), no town has a board or reputation yet. The random stream is made from the seed when it loads.
  26: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    g.shared.orders = g.shared.orders || { wait: 60, towns: {} };
    return { ...s, v: 27, game: g };
  },
  // v28: rush and big contracts at the Capital (src/core/capital.js, kinds): no kind is open yet and none was missed.
  // A save already past a kind's count opens it on its first step, with its card, so it is news there too.
  27: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const c = g.shared.capital;
    if (c) { c.opened = c.opened || {}; c.missed = c.missed || 0; }
    return { ...s, v: 28, game: g };
  },
  // v29: a town remembers the towers it had before its last charter (town.plan, src/core/charter.js). A town signed
  // before this version has none to remember, so its plan is empty and the strip asks for nothing.
  28: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t && !Array.isArray(t.plan)) t.plan = [];
    return { ...s, v: 29, game: g };
  },
  // v30: a town's last loss counts the losses in a row with no new best wave between (town.lost.n and best, atWall in
  // src/core/defense.js). A loss saved before this version counts as the first.
  29: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t && t.lost && t.lost.n === undefined) { t.lost.n = 1; t.lost.best = t.bestWave || 0; }
    return { ...s, v: 30, game: g };
  },
  // v31: the Airfield (src/core/air.js), one per empire. No save before this version has one, so it is not built yet.
  30: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    g.shared.air = g.shared.air || { built: false, patrol: null, clock: 0 };
    return { ...s, v: 31, game: g };
  },
  // v32: each of the Airfield's planes has a job, patrol or freight (the airfield, part 2). A built Airfield from
  // before keeps every plane on patrol, as it flew.
  31: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const a = g.shared.air = g.shared.air || { built: false, patrol: null, clock: 0 };
    a.jobs = Array.isArray(a.jobs) ? a.jobs : ['patrol', 'patrol']; a.trip = a.trip || 0; a.flown = a.flown || {}; a.last = a.last || null;
    return { ...s, v: 32, game: g };
  },
  // v33: town.burst, the seconds left in which a workshop that ran short counts as running in bursts, so the part it
  // makes keeps two minutes of use (bufferOf, src/core/economy.js; the Airship Works box). An old save starts with none.
  32: s => {
    const g = s.game || {};
    for (const t of Object.values(g.towns || {})) if (t && typeof t === 'object') t.burst = t.burst || {};
    return { ...s, v: 33, game: g };
  },
  // v34: the Airfield's upgrades and Auto patrol (the airfield, part 3). An old Airfield has none of the upgrades, none
  // under way, and Auto patrol off, so its planes stay where the player sent them.
  33: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const a = g.shared.air = g.shared.air || { built: false, patrol: null, clock: 0, jobs: ['patrol', 'patrol'], trip: 0, flown: {}, last: null };
    a.ups = a.ups || { planes: 0, payload: 0, range: 0 }; a.work = a.work || null; a.auto = !!a.auto; a.autoClock = a.autoClock || 0;
    return { ...s, v: 34, game: g };
  },
  // v35: the Stock Exchange's shares (Market depth part 3a, src/core/stocks.js). No save before this version holds any;
  // the income behind each town's price starts at 0 and builds up from the next step.
  34: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const k = g.shared.stocks = g.shared.stocks || {};
    for (const f of ['held', 'rate', 'best', 'seen']) k[f] = k[f] || {};
    return { ...s, v: 35, game: g };
  },
  // v36: news on the shares (Market depth part 3b). An older save has no news on; its news clock and random stream
  // start the first step the Stock Exchange stands (newsTick in src/core/stocks.js).
  35: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const k = g.shared.stocks = g.shared.stocks || {};
    for (const f of ['held', 'rate', 'best', 'seen']) k[f] = k[f] || {};
    k.news = k.news || null;
    return { ...s, v: 36, game: g };
  },
  // v37: laws (M7, the top layer part 1, src/core/laws.js). No save before this version has picked one. A pair whose
  // town and wave the save is already past opens at once and counts as told (seen), so an updated game gets every choice
  // it is past with the Laws card once, not a toast for each pair at its first step.
  36: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const l = g.shared.laws = g.shared.laws || {};
    l.picked = l.picked || {}; l.seen = l.seen || [];
    const towns = g.towns || {};
    for (const law of LAWS) {
      const t = towns[law.opens.town];
      if (t && Math.max(t.bestWave || 0, t.record || 0) >= law.opens.wave && !l.seen.includes(law.id)) l.seen.push(law.id);
    }
    return { ...s, v: 37, game: g };
  },
  // v38: the Convention and its Legacy (M7, the top layer part 2a2, src/core/convention.js). No save before this version
  // has called it, so it holds no Legacy; a save already past the offer is told it at its first step (offered false).
  37: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const l = g.shared.legacy = g.shared.legacy || {};
    l.held = l.held || 0; l.calls = l.calls || 0; l.offered = !!l.offered; l.last = l.last || null;
    return { ...s, v: 38, game: g };
  },
  // v39: Legacy perks (M7, the top layer part 2b, src/core/legacy.js). No save before this version has picked one, and
  // a save in a life after a Convention gets every pair its Legacy reaches open to pick.
  38: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const l = g.shared.legacy = g.shared.legacy || { held: 0, calls: 0, offered: false, last: null };
    l.picks = l.picks || {}; l.favors = !!l.favors;
    return { ...s, v: 39, game: g };
  },
  // v40: the old-save bonus (M7, src/core/pioneer.js). No save before this version has had it; the interface gives it
  // once per device, to the game that loads first after the release (src/main.js).
  39: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    g.shared.pioneer = { deeds: 0, ...(g.shared.pioneer || {}) };
    return { ...s, v: 40, game: g };
  },
  // v41: badges (M7, Juice and extras part 5, src/core/badges.js). No save before this version holds any. The badges its
  // state already shows (bosses past, towns founded, charters signed, the Convention, Pioneer) are given when it loads,
  // quietly, by the rule the game plays by (badges.load), so the migration keeps no second copy of that rule.
  40: s => {
    const g = s.game || {};
    g.shared = g.shared || {};
    const b = g.shared.badges = g.shared.badges || {};
    b.got = b.got || {};
    return { ...s, v: 41, game: g };
  },
};

export function migrate(save) {
  let s = save && typeof save === 'object' ? save : null;
  if (!s) throw new Error('Not a save');
  if (s.v === undefined) s = { v: 0, game: s };
  if (s.v > SAVE_VERSION) throw new Error('This save is from a newer version of the game');
  while (s.v < SAVE_VERSION) {
    const step = MIGRATIONS[s.v];
    if (!step) throw new Error('No migration from save version ' + s.v);
    s = step(s);
  }
  return s;
}

export function encode(game, at) { return JSON.stringify({ v: SAVE_VERSION, at, game: game.toJSON() }); }

/* Parse and migrate a saved string; returns { v, at, game } with game as plain data (Game.fromJSON builds it). */
export function decode(text) {
  let raw;
  try { raw = JSON.parse(text); } catch (e) { throw new Error('The save is damaged (not JSON)'); }
  return migrate(raw);
}
