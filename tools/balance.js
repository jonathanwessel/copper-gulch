// node tools/balance.js [--seeds 6] [--minutes 90]: plays the start of the game with a steady, sensible player (no
// waiting, no mistakes) straight on the simulation core: a new game in Dry Creek Outpost until it is won, then Copper
// Gulch from the moment it opens, with Dry Creek working in the background. It checks the pacing targets so far:
//   Dry Creek: the first tower under 1 minute, won in 8-12 minutes, no breach in waves 1-3;
//   Copper Gulch (counted from when it opens): wave 10 cleared in 7-9 minutes, no breach in waves 1-3, the first
//   charter offered at 35-45 minutes. The player signs the first charter once it pays a deed (--sign n: once it pays n), picks the
//   first side of every perk pair it can, and plays on; it reports how long the new charter takes to get back to the
//   old one's best wave.
// It calls the next wave early (Call now) when its towers are clearly ahead (CALL_AGE); --no-call turns that off.
// The player picks towers the way a careful player would: every open tower kind on every empty pad it fits (mortar
// pits included), and every upgrade, scored by damage per coin over the stretch of road that pad covers. It reports
// which kinds it bought and which kind did the most damage in each wave.
// Tower variety (a release gate since the M1 target): every tower kind is the best buy at some point in the first
// hour, and no single kind does the most damage in every wave.
// Prints a table per seed and "ok" or the misses.
import { newGame } from '../src/core/setup.js';
import { GOALS } from '../src/data/goals.js';
import { goalNow, goalContext, WALL_UPS } from '../src/core/goals.js';
import { build, cost, unlocked, missing, output, uses, buildingsOf, isOutpost, gridOf, onGrid, isGrid } from '../src/core/economy.js';
import { price as marketPrice } from '../src/core/market.js';
import { RUSH, rushOf, setHold, bestFactor, oldGround, buildTower, upgradeTower, towerCost, towerStats, canPay, towerAt, towerOpen, fitsSpot, roadOf, isPit, callEarly, bossWave, wavesOf, lanesOf, airWave, forkNext, forkOf, hurtFactor, foeStatus, bossKind } from '../src/core/defense.js';
import { pointAt, dist } from '../src/core/path.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { GOODS } from '../src/data/goods.js';
import { TOWERS, PATHS, PATH_LEVEL, POISON_SECONDS, FORKS, FORK_LEVEL, EATS_ARMOR, HURT, BARRAGE, PUSH, SKY, GROUND } from '../src/data/towers.js';
import { itemsOf, researchBlock, researchCost, startResearch, researchLevel } from '../src/core/research.js';
import { RESEARCH as RESEARCH_DATA } from '../src/data/research.js';
import { canHire, hireCost, hireForeman, setForeman, foremanWait, nextGain, wanted, importShort } from '../src/core/foremen.js';
import { deedsFor, deedsHeld, signCharter, pickPerk, perkState } from '../src/core/charter.js';
import { conventionOffered } from '../src/core/convention.js';
import { checkBadges, badgesLeft } from '../src/core/badges.js';
import { PERKS } from '../src/data/perks.js';
import { FOES, WAVE_TYPES } from '../src/data/foes.js';
import { TOWNS, TOWN_ORDER, laneDefs } from '../src/data/towns/index.js';
import { canFound, foundTown, nodesHeld, foundRule } from '../src/core/empire.js';
import { canFoundCapital, foundCapital, capitalOf, takeContract, spareRate as capSpare } from '../src/core/capital.js';
import { CAPITAL_DEF } from '../src/data/capital.js';
import { foundCost, foundBlock, foundInstitution, nodeBlock, nodeCost, buyNode, founded } from '../src/core/tree.js';
import { armsBlock, callToArms, armsOpen } from '../src/core/arms.js';
import { airBlock, buildAirfield, setPatrol, patrolOf, airBuilt, setJob, autoPick, planeCount, jobCount, upLevel, upCost, upBlock, startUp } from '../src/core/air.js';
import { AIR, AIR_UPS, UP_ORDER } from '../src/data/air.js';
import { ordersOf, takeOrder } from '../src/core/orders.js';
import { ORDERS } from '../src/data/orders.js';
import { spareRate } from '../src/core/capital.js';
import { INSTITUTIONS } from '../src/data/institutions.js';
import { encode, decode } from '../src/core/save.js';
import { shareRecord, sharesTick, shareSummary, stocksSave, shareWait } from './shares.js';
import { loadGame } from '../src/core/setup.js';
import { LAWS } from '../src/data/laws.js';
import { lawOpen, lawPicked, pickLaw } from '../src/core/laws.js';

const ARMS_BOT = !process.argv.includes('--noarms');
const ORDERS_BOT = !process.argv.includes('--noorders');
// Market depth part 2b: how a bot picks each good's sell mode, run every 10 seconds of play (null: every good stays on
// Always, as the release bots play). tools/mode-probe.js sets it for an A/B of the modes.
export const SELL_BOT = { policy: null };
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
const SEEDS = arg('seeds', 6), MINUTES = arg('minutes', 90), SIGN_AT = arg('sign', 1), EMPIRE_SEEDS = arg('empire-seeds', 6);
// the Iron Ridge strategy gate: a median over 6 seeds (2026.11.22-3: over 3 it moved about 10% with any change, and booms
// and busts tipped economy's Ridge wave 10 from 12% to 30% behind; over 6 they read 12% and 15%)
const RIDGE_SEEDS = arg('ridge-seeds', 6);
let CALL = !process.argv.includes('--no-call');
export const setCall = on => { CALL = on; };
const SPACING = 1.1; // about how far apart raiders ride, in world units

/* Each lane's share of a wave's raiders, in the order of lanesOf: every boatEvery-th raider rides the river, every
   airEvery-th flies the sky once airships come (airWave; Thunder Mesa from M6b part 2b), the rest ride the road. */
export function laneShares(town, w = town.wave) {
  const keys = laneDefs(town.def.board).map(l => l.key), W = wavesOf(town);
  const boat = keys.includes('river') ? 1 / (W.boatEvery || 3) : 0, air = keys.includes('sky') && airWave(town, w) ? 1 / W.airEvery : 0;
  return keys.map(k => (k === 'river' ? boat : k === 'sky' ? air : 1 - boat - air));
}
/* The sky lane (part 2b): only a tower that reaches the sky hits airships, and nothing else stops one, so a careful
   player counts the sky a tower covers AIR_NEED times its share of the wave, and more while airships get through: times
   1 + AIR_LEAK x the share of the last waves' airships that reached the vault (skyLeak), which a player sees happen.
   (A guess from standing below read 95% with one Tesla Coil where 30-40% got through, and built a second Tesla before
   wave 10 on every seed, which put the Mesa's wave 10 at 9.2-9.3 minutes.) */
export let AIR_NEED = 1, AIR_LEAK = 15;
/* Airships seen reaching each town's vault: { flew, got } per wave, fading by AIR_FADE a wave (play() fills it). */
const AIR_SEEN = new WeakMap(), AIR_FADE = .7;
export function seeAir(town, what) {
  const a = AIR_SEEN.get(town) || { flew: 0, got: 0 };
  if (what === 'wave') { a.flew *= AIR_FADE; a.got *= AIR_FADE; } else a[what]++;
  AIR_SEEN.set(town, a);
}
export function skyLeak(town) { const a = AIR_SEEN.get(town); return a && a.flew > .5 ? a.got / a.flew : 0; }
/* Road units inside a ring [lo, hi] around a spot (memoized per board: spot numbers repeat across towns, and a run
   that played Iron Ridge first used to read the Ridge's numbers for the Gulch's pads). A river town counts the river
   too, each lane weighted by the share of raiders that ride it (every boatEvery-th raider comes by boat), and a town
   with a sky counts the sky lane only for a tower that reaches it (air), AIR_NEED times.
   Each memo works from the rounded numbers it is kept under (snap), never the exact ones: a memo kept under 3.46 that
   held whatever reach in 3.455-3.465 came first gave a seed other numbers after another seed had run in the same
   process (the climb probe's shared state box, PLAN.md M6b: seed 3 read Silver Falls never after seeds 1 and 2 and
   at 463 minutes alone, from Iron Ridge's charter on). */
export const snap = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const COVER = new WeakMap();
export function cover(town, spot, lo, hi, air = false) {
  const b = town.def.board, shares = laneShares(town).map(x => snap(x, 3)), need = air && b.sky ? snap(AIR_NEED * (1 + AIR_LEAK * skyLeak(town)), 2) : 0;
  lo = snap(lo, 2); hi = snap(hi, 2);
  const key = spot + ':' + lo + ':' + hi + ':' + (air ? 1 : 0) + ':' + shares.join(',') + ':' + need;
  if (!COVER.has(b)) COVER.set(b, new Map());
  const m = COVER.get(b);
  if (!m.has(key)) {
    const lanes = lanesOf(town), keys = laneDefs(b).map(l => l.key), p = b.spots[spot]; let n = 0;
    lanes.forEach((r, i) => {
      const w = keys[i] === 'sky' ? shares[i] * need : shares[i];
      if (!(w > 0)) return;
      for (let s = 0; s <= r.length; s += .1) { const d = dist(p, pointAt(r, s)); if (d >= lo && d <= hi) n += .1 * w; }
    });
    m.set(key, n);
  }
  return m.get(key);
}
/* Where on the road a spot's reach [lo, hi] lies: { first, mid } as shares of the road (0 at the entrance, 1 at the
   vault): the first point in reach and the middle of the stretch in reach (memoized like cover). */
const ALONG = new WeakMap();
export function along(town, spot, lo, hi) {
  lo = snap(lo, 2); hi = snap(hi, 2);
  const b = town.def.board, key = spot + ':' + lo + ':' + hi;
  if (!ALONG.has(b)) ALONG.set(b, new Map());
  const m = ALONG.get(b);
  if (!m.has(key)) {
    const r = lanesOf(town)[0], p = b.spots[spot]; let first = null, sum = 0, n = 0;
    for (let s = 0; s <= r.length; s += .1) { const d = dist(p, pointAt(r, s)); if (d >= lo && d <= hi) { first ??= s; sum += s; n++; } }
    m.set(key, { first: first === null ? 1 : first / r.length, mid: n ? sum / n / r.length : 1, length: r.length });
  }
  return m.get(key);
}
/* Raiders still standing (M6a, the active bot's Frost Lens near the vault, 2026.11.26-3): a slow only helps raiders
   that are still on the road, and where the towers have already worn a wave down few are left. standShare gives the
   share of a pad's reach, weighted by the raiders still standing there: each lane's road in 0.25 steps, where a careful
   player adds up the hits a raider of the coming wave takes on its way (each tower's hits a second that land, past
   armor, times the time it gives each raider, SPACING / its speed, spread over the road in its reach) and counts it
   standing while that sum is under its health: 1 / (1 + (STAND_EFF * hits / health) ^ 4), never under STAND_FLOOR.
   That share of tower time undercounts how long a real wave stays in reach (raiders ride bunched and slowed), so
   STAND_EFF scales it, read off tools/frost-pads.js --standeff on seed 1: at 1 every pad read 99-100%, at 6 the land
   road is nearly empty past its middle (pad 13 9%, pad 7 8%) and the Frost Lens did 32% of the Falls damage with none
   built late by the vault, at 10 and 16 its share fell to 13% and 8%.
   So a town that wears its waves down early (the active bot's Silver Falls) has an empty road by the vault, and a town
   with few strong towers that only just holds (min-max) has raiders standing to the end. A first try that spread the
   town's fire as a share of its own total emptied every town's road the same way, and min-max opened Silver Falls 1.5
   hours later (7.4 h to 8.9 h, seed 1 never), since its few towers only just hold. Only the slowing towers use it
   (worth below); every other kind's guess was set by runs of the waves as it is. Memoized per town on its towers and
   wave. */
export let STAND_FLOOR = .02, STAND_EFF = 6;
const STAND = new WeakMap(), STEP_S = .25;
/* The coming wave's raider on a lane: its health and speed, by the wave kinds open at wave w (boats on the river). */
function laneFoe(town, w, lane = 'road') {
  if (lane === 'river') return { hp: wavesOf(town).hp(w) * FOES.boat.hp, speed: FOES.boat.speed };
  if (lane === 'sky') return { hp: wavesOf(town).hp(w) * FOES.airship.hp, speed: FOES.airship.speed };
  let n = 0, hp = 0, sp = 0;
  for (const T of Object.values(WAVE_TYPES)) if (w >= T.from) for (const [k, c] of Object.entries(T.mix)) if (w >= FOES[k].from && !FOES[k].water) { n += c; hp += c * FOES[k].hp * (T.hp || 1); sp += c * FOES[k].speed; }
  return n ? { hp: wavesOf(town).hp(w) * hp / n, speed: sp / n } : { hp: wavesOf(town).hp(w), speed: 1 };
}
function standing(town) {
  const w = town.wave + 2, key = w + ':' + town.towers.map(t => t.spot + t.kind + t.level + (t.path || '') + (t.fork || '')).join(','), got = STAND.get(town);
  if (got && got.key === key) return got.lanes;
  const b = town.def.board, keys = laneDefs(b).map(l => l.key), share = {}, lanes = lanesOf(town).map((r, li) => {
    const n = Math.floor(r.length / STEP_S) + 1, hits = new Float64Array(n), pts = [], foe = laneFoe(town, w, keys[li]);
    for (let i = 0; i < n; i++) pts.push(pointAt(r, i * STEP_S));
    for (const t of town.towers) {
      const st = towerStats(town, t), p = b.spots[t.spot], lo = st.minRange || 0, inside = [];
      if (keys[li] === 'sky' && !st.air) continue; // only a tower that reaches the sky wears down airships
      for (let i = 0; i < n; i++) { const d = dist(p, pts[i]); if (d >= lo && d <= st.range) inside.push(i); }
      if (!inside.length) continue;
      share[t.kind] ??= hitShare(town, t.kind, w);
      const hit = (st.dmg * st.rate * (st.rockets || 1) * (st.splash ? Math.max(1, 2 * st.splash / SPACING) : 1) * share[t.kind] + (st.poison || 0) + (st.rot || 0)) * SPACING / foe.speed;
      for (const i of inside) hits[i] += hit / inside.length;
    }
    const up = new Float64Array(n); let run = 0;
    for (let i = 0; i < n; i++) { up[i] = STAND_FLOOR + (1 - STAND_FLOOR) / (1 + (STAND_EFF * run / foe.hp) ** 4); run += hits[i]; }
    return { pts, up };
  });
  STAND.set(town, { key, lanes });
  return lanes;
}
export function standShare(town, spot, lo, hi) {
  const p = town.def.board.spots[spot], all = standing(town), shares = laneShares(town), keys = laneDefs(town.def.board).map(l => l.key);
  let n = 0, up = 0;
  all.forEach((L, li) => {
    // a slow reaches only the raiders on the ground: the slowing towers never reach the sky
    const w = keys[li] === 'sky' ? 0 : shares[li];
    L.pts.forEach((q, i) => { const d = dist(p, q); if (d >= lo && d <= hi) { n += w; up += w * L.up[i]; } });
  });
  return n ? up / n : 1;
}
/* Slow Rot keeps ticking after a raider leaves the tower's reach: a careful player counts ROT_LIVES of the road left
   after it. At .5 it picked Last Call on 34 of 36 pads of the late Ridge, where a run of the waves showed Slow Rot dealing
   twice as much at the first pads; at 1 the picks matched those runs while Last Call hit 0.4 times as hard at the
   entrance. With Last Call on hurt raiders (2026.11.22-6, a normal hit on a fresh one) 1 picked Last Call on 33 of 36
   Ridge pads against a 19-17 split in the runs; at 2.2 (and HURT_AT .5) the guess agrees with the runs on 107 of 148
   Ridge and Falls pads over seeds 1 and 2 (98 at 1), against 102 at 1.6 and 106 at 3. */
export let ROT_LIVES = 2.2;
/* The share of a tower kind's hit that lands on the coming wave: armor shrugs some off (poison gets past it) and the
   kind's best raiders take more (bestFactor), weighted by health and averaged over the wave kinds open at wave w. A
   boss wave adds its boss: the town's own wagon, in a wave of about count(w) raiders. */
export function hitShare(town, kind, w, poison = false, eat = 0, boss = 1) {
  const kinds = Object.values(WAVE_TYPES).filter(T => w >= T.from);
  const f = k => (poison ? 1 : 1 - FOES[k].armor * (1 - eat)) * (poison || kind !== 'still' ? bestFactor(kind, k) : 1) * (FOES[k].boss ? boss : 1);
  let hp = 0, a = 0;
  for (const T of kinds) { let h = 0, x = 0; for (const [k, n] of Object.entries(T.mix)) if (w >= FOES[k].from) { h += n * FOES[k].hp; x += n * FOES[k].hp * f(k); } if (h) { hp += 1; a += x / h; } }
  let share = hp ? a / hp : 1;
  if (bossWave(town, w)) { const b = bossKind(town, w), bh = FOES[b].hp, rest = wavesOf(town).count(w); share = (share * rest + bh * f(b)) / (rest + bh); }
  return share;
}
/* A careful player buys for the next few waves, not just the coming one, so the boss is seen coming (HORIZON waves). */
export const HORIZON = 5;
const ahead = (town, kind, w, poison, eat = 0, boss = 1) => { let a = 0; for (let k = 0; k < HORIZON; k++) a += hitShare(town, kind, w + k, poison, eat, boss); return a / HORIZON; };
/* Rocket Battery (FORKS.cannon.a): worth counts raiders as a dense column, where one shell's blast finds several, but
   real raiders ride apart, so a careful player counts each rocket as ROCKET_HITS of the raiders its small blast would
   find in that column (set from tools/fork-runs.js, so the guess picks the side the runs of the waves pick). */
export let ROCKET_HITS = 1.3;
/* Piercing Bolts (FORKS.crossbow.a): a bolt goes on through raiders in a row, and they ride in a row toward the tower
   only where the road runs at it, so a careful player counts 1 + (PIERCE.count - 1) * PIERCE_LINE * the share of the
   road in reach that runs toward or away from the pad (lineShare) raiders a bolt. */
export let PIERCE_LINE = 1;
/* Sharpshooter (FORKS.crossbow.b) aims at the toughest raider in reach: its hits land on brutes and the boss (the boss
   SHARP_BOSS times its share of the wave), they lose the Crossbow's bonus on horsemen, and the more road it covers the
   more raiders it picks the toughest from: SHARP_COVER more a road unit in reach over SHARP_FROM. All set from
   tools/fork-runs.js (2026.11.22-8: with nothing that depends on the pad, the guess took one side for a whole town). */
export let SHARP_BOSS = 2, SHARP_COVER = .03, SHARP_FROM = 6;
const LINE = new WeakMap();
export function lineShare(town, spot, hi) {
  hi = snap(hi, 2);
  const b = town.def.board, key = spot + ':' + hi;
  if (!LINE.has(b)) LINE.set(b, new Map());
  const m = LINE.get(b);
  if (!m.has(key)) {
    const r = lanesOf(town)[0], p = b.spots[spot]; let n = 0, line = 0;
    for (let s = 0; s < r.length - .1; s += .1) {
      const a = pointAt(r, s), c = pointAt(r, s + .1); if (dist(p, a) > hi) continue;
      const dx = c[0] - a[0], dz = c[1] - a[1], tx = p[0] - a[0], tz = p[1] - a[1], L = Math.hypot(dx, dz) * Math.hypot(tx, tz) || 1;
      n++; if (Math.abs(dx * tx + dz * tz) / L > .8) line++;
    }
    m.set(key, n ? line / n : 0);
  }
  return m.get(key);
}
/* Cold Snap (FORKS.frost.b): the slow a lens has over a normal lens and over the strongest other lens on its road is
   its own, and a careful player counts it SLOW_EXTRA times (set from tools/fork-runs.js: raiders held back there are hit by every tower round
   them, not only the ones the lens reaches). */
export let SLOW_EXTRA = 7;
/* Blizzard: see ALONE_SLOW in worth (set from tools/fork-runs.js). */
export let ALONE_SLOW = 4;
/* The same two numbers for a player who counts only the raiders still standing (PLAN.stand, standShare: the active
   player from Silver Falls on), set from tools/fork-runs.js in 2026.11.27-9 with Cold Snap's hits at .65: there
   SLOW_EXTRA and ALONE_SLOW gave Cold Snap no Falls pad on 4 of 6 seeds, where runs of the waves gave it 4-14, and
   10 and 3 agreed with the runs on 26 and 32 of 38 Falls pads on seeds 1 and 2. Each pair is the one its own guess was
   set by: 10 and 3 for every player put seed 4's Ridge at Blizzard on no pad (the runs give it 4 of 36).
   2026-12-12 (the Frost guess box, PLAN.md M7): extra 14. tools/fork-runs.js had asked for the guess without the
   standing count, so it read the Falls guess as Cold Snap on 0-2 pads where the bots' own gave 2-10; asked as the bots
   ask, and judged only on the pads the runs decide (the sides' leaks 2 or more apart, fork-runs DECIDE), 10 agreed with
   the runs of seeds 1-4 on 46 of 75 decided Falls pads (8, 15, 13, 10 a seed) and 14 on 66 (10, 23, 18, 15), 103 and 115
   of 152 on every pad; 12 read 59, 16 read 65, and every try with alone 2 or extra 18 and up fewer. */
export const STAND_SLOW = { extra: 14, alone: 3 };
/* The share of the road in a lens's reach that none of the other lenses near it reaches (lane 0, every 0.4). */
export function aloneShare(town, spot, hi, near) {
  const r = lanesOf(town)[0], b = town.def.board, p = b.spots[spot], others = near.map(o => [b.spots[o.spot], towerStats(town, o).range]);
  let n = 0, own = 0;
  for (let s = 0; s <= r.length; s += .4) { const q = pointAt(r, s); if (dist(p, q) > hi) continue; n++; if (!others.some(([o, R]) => dist(o, q) <= R)) own++; }
  return n ? own / n : 0;
}
/* The most raiders a careful player counts in one frost pulse (4 to 8 made no pad change sides, 2026.11.24-2). */
export let PULSE_CAP = 4;
/* The Tesla Coil's spark (ARC): each jump hits fall times the last, and a careful player counts ARC_HITS of the
   jumps as finding a raider (raiders ride apart, so not every jump has one in reach). Lightning Rod's one bolt lands on a
   raider nearly down as often as on a fresh one, so a careful player counts ROD_SHARE of it (at .92 the guess picks it on
   3 and 4 of the late Mesa's 18 pads on seeds 1 and 2, as the runs do; at .9 on none, at .95 on 11, 2026.11.26-10).
   Both set from tools/tesla-runs.js, so the guess splits the pads between the paths about as the runs do. */
export let ARC_HITS = .8, ROD_SHARE = .92;
export const arcGain = (n, fall) => { let g = 1; for (let j = 1; j <= n; j++) g += ARC_HITS * fall ** j; return g; };
/* The Mortar's fork (part 4, 2026-12-02). Barrage (FORKS.mortar.a): its middle shell lands as one shell would, and a
   careful player counts each other shell as BARRAGE_HITS of the raiders a blast finds there (the row thins out ahead
   and behind). Shockwave (FORKS.mortar.b): a raider thrown back walks the stretch again, so a careful player counts
   PUSH_OWN times the road it throws a raider a second (push times rate) on the Mortar's own hits, and PUSH_HELP times
   it on the towers that reach near it (their worth). All set from tools/fork-runs.js.
   PUSH_HELP 1 (2026.12.02-7, with --noruns --against the runs of seeds 1-3): the guess agrees with the runs on 12, 11
   and 9 of 16 pits, and gives each side a pit in both towns on seeds 1-6; at .85 Shockwave had no Falls pit on seed 5,
   at .6 none on any seed. */
export let BARRAGE_HITS = .8, PUSH_OWN = .5, PUSH_HELP = 1;
/* The Tesla Coil's fork (part 5, 2026-12-03). Sky Hunter (FORKS.tesla.a): a careful player counts the sky it covers
   SKY_SEEN of its SKY.dmg times as hard (an airship can fall before the coil's turn comes). Ground Strike (FORKS.tesla.b)
   covers no sky (towerStats: air off), and a careful player counts the road it covers GROUND_SEEN of its GROUND.dmg
   times as hard. Set from tools/fork-runs.js --kind tesla --from <a late Mesa> (2026.12.03-2: at .7 the guess agrees
   with the runs on 26, 30 and 33 of the late Mesa's 36 pad and path pairs, active seeds 1 and 2 and minmax seed 1; at 1
   it took Ground Strike everywhere, at .6 Sky Hunter on all but 3). 2026-12-07 (the Ground Strike box, PLAN.md M7), on
   the active player's Mesa an hour in (.checks/radium-snap-1..3.json, `--towns mesa`): the runs put Lightning Rod with
   Ground Strike first on 4, 4 and 6 of the 18 rod pairs, the guess at .7 on 2, so the fork gate's close line was the
   guess, not the finish; at .75 the guess agrees on 30, 31 and 30 of 36 (at .7: 30, 31, 26) and picks it on 6, at .8
   on 24-26. */
export let SKY_SEEN = 1, GROUND_SEEN = .75;
/* For tools/fork-runs.js --sets: try a worth number without editing this file. */
export const tune = (k, v) => { if (k === 'pushback') PUSH.back = v; if (k === 'pushagain') PUSH.again = v; if (k === 'pushboss') PUSH.boss = v; if (k === 'bargap') BARRAGE.gap = v; if (k === 'barhits') BARRAGE_HITS = v; if (k === 'pushown') PUSH_OWN = v; if (k === 'pushhelp') PUSH_HELP = v; if (k === 'skyseen') SKY_SEEN = v; if (k === 'groundseen') GROUND_SEEN = v; if (k === 'grounddmg') GROUND.dmg = v; if (k === 'skydmg') SKY.dmg = v; if (k === 'airneed') AIR_NEED = v; if (k === 'airleak') AIR_LEAK = v; if (k === 'archits') ARC_HITS = v; if (k === 'rod') ROD_SHARE = v; if (k === 'slowextra') SLOW_EXTRA = v; if (k === 'alone') ALONE_SLOW = v; if (k === 'standextra') STAND_SLOW.extra = v; if (k === 'standalone') STAND_SLOW.alone = v;if (k === 'pulsecap') PULSE_CAP = v; if (k === 'pline') PIERCE_LINE = v; if (k === 'sharpboss') SHARP_BOSS = v; if (k === 'sharpcover') SHARP_COVER = v; if (k === 'sharpfrom') SHARP_FROM = v; if (k === 'hits') ROCKET_HITS = v; if (k === 'hurtat') HURT_AT = v; if (k === 'rotlives') ROT_LIVES = v; if (k === 'hurtbase') HURT.base = v; if (k === 'hurtgain') HURT.gain = v; if (k === 'standfloor') STAND_FLOOR = v; if (k === 'standeff') STAND_EFF = v; if (k === 'stand') STAND_ON = !!v; };
/* standShare in worth, off by default and on with --stand (or tune('stand', 1)). 2026.11.26-3: on, it took the
   active bot's late Falls Frost share from 35% to 25-32%, and every try tipped a gate of a weaker player, who leans on
   a slow by the vault to stop breaches (min-max's Silver Falls 29% behind against 25%, idle's later hours under 90%,
   the newcomer's coins lost to falls 272K against 175K). So since 2026.11.27-9 only the active player uses it (its
   strategy's `stand`, passed to options by play): the others lean on a slow by the vault, where their towers only just
   hold, and keep the old guess. --stand still turns it on for every strategy. */
export let STAND_ON = process.argv.includes('--stand');
/* Poison eats armor (EATS_ARMOR, st.eat): a careful player counts what a Still adds to the hits of the towers around it, on the
   share EAT_REACH of raiders it poisons before they pass them, shared with the other Stills on that stretch. A Still
   below EATS_ARMOR.from eats none yet; a careful player who means to raise its towers that far (its level target,
   PLAN.level, set by play() before each buy) counts the full share for it all the same (with only the share it eats now,
   or that share times (level / from) squared, the active bot built no Still late in the Falls, where a new one starts
   at level 1). */
export const EAT_REACH = .5;
/* Last Call (FORKS.still.b) hits a hurt raider harder: a careful player guesses a raider has lost HURT_AT times the share
   of the road behind it by the time it passes the tower (tools/fork-runs.js sets it). */
let HURT_AT = .5;
export const PLAN = { level: 0, stand: false };
export const eatSoon = (t, st) => st.eat || ((st.poison || st.rot) && PLAN.level >= EATS_ARMOR.from ? EATS_ARMOR.share : 0);
/* Damage a tower deals per second to a column of raiders passing through its reach, times the road it covers. */
export function worth(town, t, support = true) {
  const st = towerStats(town, t), targets = r => Math.max(1, 2 * r / SPACING);
  // a raider carries one dose of poison and one chill, so towers of the same kind that reach the same road share it
  const near = town.towers.filter(o => o.kind === t.kind && o.spot !== t.spot && dist(town.def.board.spots[o.spot], town.def.board.spots[t.spot]) < st.range + towerStats(town, o).range), share = 1 + near.length;
  // a raider walks at the strongest slow on it, so a lens that slows more than the others there (Cold Snap, 2026.11.24-2)
  // has the extra to itself and shares only the common part
  const top = st.slow ? Math.max(0, ...near.map(o => towerStats(town, o).slow)) : 0, slowPart = (st.slow > top ? st.slow - top + top / share : st.slow / share) + ((PLAN.stand ? STAND_SLOW.extra : SLOW_EXTRA) - 1) * Math.max(0, st.slow - Math.max(top, TOWERS[t.kind].slow || 0)),
    // Blizzard (a fork that reaches farther than the tower would without it): road in its reach that no other lens
    // near it reaches is chilled by it alone, and a careful player counts that share's slow ALONE_SLOW times
    far = st.slow && forkOf(t).range > 1 ? (PLAN.stand ? STAND_SLOW.alone : ALONE_SLOW) * aloneShare(town, t.spot, st.range, near) * st.slow : 0;
  const at = st.hurt || st.rot ? along(town, t.spot, st.minRange, st.range) : null;
  let dps = st.dmg * st.rate * (st.sharp ? ahead(town, 'sharp', town.wave, false, 0, SHARP_BOSS) : ahead(town, t.kind, town.wave, !!st.bare, 0, st.boss)) * (st.pierce ? 1 + (st.pierce - 1) * Math.min(1, PIERCE_LINE * lineShare(town, t.spot, st.range)) : 1) * (st.sharp ? Math.max(.5, 1 + SHARP_COVER * (cover(town, t.spot, st.minRange, st.range) - SHARP_FROM)) : 1) * (st.hurt ? hurtFactor({ hp: 1 - Math.min(1, HURT_AT * at.mid), max: 1 }) : 1);
  // Slow Rot: every raider in its cloud rots for the rest of the road (past armor), counted in road units like cover
  if (st.rot) dps += st.rot * ahead(town, t.kind, town.wave, true) * targets(st.cloud) / share * ROT_LIVES * (1 - at.first) * at.length / Math.max(1, cover(town, t.spot, st.minRange, st.range));
  if (st.pulse) dps *= Math.min(PULSE_CAP, targets(st.range) / 2);
  else if (st.rockets) dps *= st.rockets * targets(st.splash) * ROCKET_HITS;
  else if (st.barrage) dps *= targets(st.splash) * (1 + (st.barrage - 1) * BARRAGE_HITS);
  else if (st.splash) dps *= targets(st.splash);
  else if (st.arcs) dps *= arcGain(st.arcs, st.fall);
  else if (st.bare) dps *= ROD_SHARE;
  if (st.ground) dps *= 1 + (st.ground * GROUND_SEEN - 1);
  if (st.poison) dps += st.poison * ahead(town, t.kind, town.wave, true) * Math.min(1, st.rate * POISON_SECONDS) * targets(st.cloud) / share; // past armor
  if (st.slow) dps *= 1 + (slowPart + far) * 2; // slowed raiders take longer to pass every tower
  if (st.fire) dps *= 1.35;
  if (st.push) dps *= 1 + PUSH_OWN * st.push * st.rate;
  // Sky Hunter: the sky in its reach counts SKY_SEEN of its harder hit
  let w = dps * (cover(town, t.spot, st.minRange, st.range, st.air) + (st.sky ? (st.sky * SKY_SEEN - 1) * (cover(town, t.spot, st.minRange, st.range, true) - cover(town, t.spot, st.minRange, st.range, false)) : 0));
  // a slowing tower also gives the towers around it more time to shoot
  if (st.slow && support) for (const o of town.towers) if (o.spot !== t.spot && o.kind !== t.kind && dist(town.def.board.spots[o.spot], town.def.board.spots[t.spot]) < st.range + towerStats(town, o).range) w += (slowPart + far) * .5 * worth(town, o, false);
  // Shockwave: raiders thrown back pass the towers near it again
  if (st.push && support) for (const o of town.towers) if (o.spot !== t.spot && dist(town.def.board.spots[o.spot], town.def.board.spots[t.spot]) < st.range + towerStats(town, o).range) w += PUSH_HELP * st.push * st.rate * worth(town, o, false);
  // poison eats armor: the towers around it land more on armored raiders (its own hit is left out, as a careful guess)
  const eat = eatSoon(t, st);
  if (eat && support) {
    const gain = o => ahead(town, o.kind, town.wave, false, eat) / ahead(town, o.kind, town.wave) - 1;
    for (const o of town.towers) if (o.spot !== t.spot && o.kind !== 'still' && dist(town.def.board.spots[o.spot], town.def.board.spots[t.spot]) < st.range + towerStats(town, o).range) w += gain(o) * EAT_REACH * worth(town, o, false) / share;
  }
  // a slow (and a lens's own pulse) counts only on the raiders still standing in its reach (standShare)
  if (st.slow && (STAND_ON || PLAN.stand)) w *= standShare(town, t.spot, st.minRange || 0, st.range);
  return w;
}
/* What one more level of a building earns per coin it costs: the extra units it makes a second at today's market
   price (a flooded good pays little), less the inputs they use at their price. A building not yet built gets a
   bonus for what it opens up, and a bigger one when it makes a good the town's towers are built with. */
/* A careful player does not raise a workshop past what a shipped input can feed (importShort, src/core/foremen.js). */
export function buildValue(game, town, id) {
  const b = BUILDINGS[id], L = town.level(id), now = output(town, id);
  if (L && importShort(game, town, id)) return 0;
  town.buildings[id] = L + 1; const next = output(town, id); town.buildings[id] = L; if (!L) delete town.buildings[id];
  const mp = g => marketPrice(game, town, g);
  const net = mp(b.makes) - Object.keys(b.inputs).reduce((a, g) => a + uses(town, id, g) * mp(g), 0);
  const forTowers = Object.values(TOWERS).some(d => (d.goods[town.id] || {})[b.makes]);
  return ((next - now) * net + (L ? 0 : forTowers ? 2 : 2)) / cost(town, id);
}
/* The order a careful player hires foremen in: the buildings highest up the chain first (finished goods, then
   intermediate, then camps), so the workshops grow and the camps follow only when a workshop is short. */
export const hireOrder = town => buildingsOf(town).slice().reverse();
/* The power grid (Silver Falls): a careful player raises the Water Wheel instead when the grid is short now, or when the
   level it picked for a workshop on the grid would leave it short. */
export function gridFirst(town, id) {
  const wheel = (town.def.buildings || []).find(b => isGrid(BUILDINGS[b].makes));
  if (!wheel || !unlocked(town, wheel)) return id;
  if (gridOf(town).share < 1) return wheel;
  if (!id || !onGrid(id)) return id;
  const L = town.level(id); town.buildings[id] = L + 1; const after = gridOf(town).share; town.buildings[id] = L; if (!L) delete town.buildings[id];
  return after < 1 ? wheel : id;
}
/* Coins plus the goods at their base price. */
const price = c => c.coins + Object.entries(c.goods).reduce((a, [g, n]) => a + GOODS[g].price * n, 0);

/* A new tower of a kind the town already has is worth a little less to a careful player, who keeps a mix of kinds
   for the different raiders (each one of that kind already standing takes MIX off, as 1 / (1 + MIX * n)). */
export const MIX = .3;
/* Every purchase the defense could make now: { kind, spot, path, value per coin, can afford }. A new tower also uses up
   a pad, and pads are few, so a build is charged half of what the average tower has had spent on it so far: early on
   cheap towers fill pads, later a pad is worth saving for a strong tower. */
export function options(town, stand = false) {
  const was = PLAN.stand; PLAN.stand = stand;
  try { return pickList(town); } finally { PLAN.stand = was; }
}
function pickList(town) {
  const out = [], pad = town.towers.length ? .5 * town.towers.reduce((a, x) => a + x.spent, 0) / town.towers.length : 0;
  for (const t of town.towers) {
    const c = towerCost(town, t.kind, t.level), now = worth(town, t);
    // the level-5 path and the level-20 fork (FORKS) are both picked by the value of each side
    const fork = forkNext(t), paths = t.level + 1 === PATH_LEVEL ? Object.keys(PATHS[t.kind]) : fork ? Object.keys(FORKS[t.kind]) : [t.path];
    for (const path of paths) {
      const gain = worth(town, { ...t, level: t.level + 1, path: t.level + 1 >= PATH_LEVEL ? (fork ? t.path : path) : null, fork: fork ? path : t.fork }) - now;
      out.push({ up: true, kind: t.kind, spot: t.spot, path, level: t.level, value: gain / price(c), can: canPay(town, c) });
    }
  }
  const empty = town.def.board.spots.map((_, i) => i).filter(i => !towerAt(town, i));
  for (const kind of Object.keys(TOWERS)) {
    if (!towerOpen(town, kind)) continue;
    const c = towerCost(town, kind, 0);
    const mix = 1 / (1 + MIX * town.towers.filter(x => x.kind === kind).length); // a careful player keeps a mix
    for (const spot of empty) if (fitsSpot(town, spot, kind)) out.push({ up: false, kind, spot, level: 0, value: mix * worth(town, { kind, spot, level: 1, path: null }) / (price(c) + (isPit(town, spot) ? 0 : pad)), can: canPay(town, c) });
  }
  return out.sort((a, b) => b.value - a.value);
}

/* The strategies (CLAUDE.md: more than one way to win). Each says how many towers it wants for the coming wave, the
   level it keeps them at, which defense buys it takes first, and whether the town or the defense gets the coins first.
     active: the steady player the pacing targets are set for.
     minmax: a few towers on the best pads, pushed to high levels and their paths, at most two Crossbows and two Mortars
       and one each of the other kinds (one Frost Lens and one Still since 2026.11.18-15: in Silver Falls, where every
       tower stands near level 15, its two lenses and two Crossbows took turns doing 37-39% of the damage, its Still near
       the vault doing none; in the Gulch one lens alone left two Stills at 41%)
       (with boss waves as gates it keeps up to 7 towers, and two high Cannons did 38-41% of its damage) (with one
       purse, small differences in coins at the Gulch's start sent it into three Crossbows and no Still, stuck at wave 20).
     swarm: towers on every pad it can (a new one every wave or two), kept at low levels and raised evenly.
     economy: the town first while no raider got through in the last two waves, with the fewest towers that hold
       (each wave that lets a raider through raises its towers half a level for good).
     defense: towers first, the town gets what is left. */
/* The active player, once a raider got through, keeps its towers GUARD.levels higher for the next GUARD.waves waves:
   with Call now never locked, a called wave that leaked left Dry Creek's vault at 40% for the bandit wagon (seed 2). */
export const GUARD = { waves: 3, levels: 1 };
/* Boss waves are gates: a boss that gets through drops the town back and holds its waves. The bot builds for RETRY
   seconds (its towers keep the GUARD levels), then taps Resume waves. */
export const RETRY = 20;
/* A careful player gets ready for a boss: its towers aim BOSS.prep levels higher while a boss wave is next or on the
   road. Each time that boss gets through it wants BOSS.retry levels more and one tower more, from then (the waves it
   dropped back to) until the boss is down. */
export const BOSS = { prep: 1, retry: 1 };
const bossExtra = (t, r, S = {}) => (bossWave(t, t.wave) ? S.prep ?? BOSS.prep : 0) + BOSS.retry * (r.bossLost || 0);
const guard = (w, r) => (r && w - r.leakAt <= GUARD.waves ? GUARD.levels : 0);
/* A boss wave among the next n waves (the coming one counts). */
export const bossSoon = (t, n) => { for (let k = 0; k < n; k++) if (bossWave(t, t.wave + k)) return true; return false; };
/* Whether a strategy's slowing towers use the standing guess in this town (S.stand: true, or a rule by town). */
export const standFor = (S, t) => (typeof S.stand === 'function' ? S.stand(t) : !!S.stand);
/* From Silver Falls on, a strategy's slowing towers count only the raiders still standing in their reach (standShare,
   the Frost Lens box; before the Falls it changed the road to the Capital that idle starts from, 2026.11.27-9). */
const fromFalls = t => TOWN_ORDER.indexOf(t.id) >= TOWN_ORDER.indexOf('falls');
/* The vault falls at a wall that raise defense's and swarm's level target by one (Evaluation 3 fix 3e part 2). */
export const WALL_UP = 3;
export const STRATEGIES = {
  active: { want: w => 1 + Math.ceil(w / 2.8), level: (w, r) => 1.4 + w / 2.9 + guard(w, r), stand: fromFalls },
  // bossSave: from this many waves before a boss the towers come before the town, and it keeps its coins for the
  // upgrade it wants when it cannot pay yet (PLAN.md M6a, minmax's wave 20: with the town first it bought buildings
  // through waves 16-19, met the war wagon with 854 coins and its Cannons a level short at 895, and lost on 2 of 6 seeds)
  // wall: at a wall of vault falls (no new best wave between them) it adds a tower for each fall, up to this many: its
  // seven towers at levels 26-29 in Thunder Mesa waited on coins for every level (not goods, as first written: wallSave
  // below) and lost the vault on most waves from
  // 53 to 59 for four hours, so it signed the Mesa's charter for Radium Springs 3.5 h after the others (part 1c)
  // wallSave: from the Falls on, while its vault falls at a wall it saves for its towers' next levels as before a boss,
  // and its helpers wait (other towns' buildings and foremen, its own foremen, the imports): at the Mesa's wall (waves
  // 52-61, 12.5-16 h, seed 1) its towers never waited on goods (5 to 50 times a level's need in the yard) but on coins
  // nearly every second, while half or more of each half hour's coins went to buildings in the Falls, the Gulch and the
  // Ridge (the box "Min-max's high levels in the Mesa", 2026-12-03)
  minmax: { want: w => Math.min(7, 1 + Math.ceil(w / 4)), level: w => 2 + w / 2, ups: true, most: 2, one: ['cannon', 'frost', 'still'], bossSave: 3, wall: 3, wallSave: fromFalls },
  // full: once every pad holds a tower, a swarm player has nowhere to put a new one and raises them all evenly on this
  // curve (PLAN.md M6a, the swarm's Ridge wall: at 1 + w / 4 its 23 Ridge towers stopped at level 13-15 by wave 46
  // with 300-700K coins in the purse, and it never opened Silver Falls on any of 6 seeds)
  // wallUp: see defend (Evaluation 3 fix 3e part 2)
  swarm: { want: w => 2 + Math.ceil(w / 1.5), level: w => 1 + w / 4, even: true, full: w => 1.4 + w / 2.9, wallUp: WALL_UP },
  // callAge: a coins-first player calls the next wave early for its bonus sooner than the others (PLAN.md M6a, the
  // economy box: with CALL_AGE it called 2-4 waves by wave 10 against 5-7 for defense and sat 24% behind at wave 10)
  // economy keeps the old guess (Radium Springs part 1d): with the standing one from the Falls on it signed the Mesa's
  // charter about an hour later on 6 of 6 seeds, and from Radium on its Radium wave 10 came later on 4 of 5 seeds
  // (7.4-7.9 min became 8.0-8.5); its few towers lean on the Frost Lens, and the standing numbers came from the
  // active player's runs
  // rich: with the empire's purse behind it (a purse of at least this many new towers' coins: at 100 it read rich at the Gulch's wave 1 on Dry Creek's coins, 3K for 20-coin Crossbows), it builds as many towers
  // as the active player at a town's first RICH_WAVES waves (Radium Springs part 1e: on seed 6 it met Radium's waves
  // 6-7 with three Cannons and 155K coins in the purse, the slow waves stopped its calls, and its wave 10 came at 9.2 min)
  economy: { want: w => 1 + Math.ceil(w / 3.5), level: (w, r) => 1.3 + w / 3.3 + r.bump, eco: true, callAge: .55, rich: 2000 },
  // defense stands as the active player (part 1d): on the old guess its Frost Lenses beat the Tesla Coil for Radium's
  // fourth and fifth pads, the slowed waves ran long, so it stopped calling, and its wave 10 came at 9.1 min on seed 6
  // (tools/radium-w10-probe.js; 7.6 with the standing guess)
  defense: { want: w => 1 + Math.ceil(w / 2.5), level: w => 1.5 + w / 2.8, stand: fromFalls, wallUp: WALL_UP },
};

/* A strategy with `wallSave` (a rule by town) losing at a wall in this town: its vault fell since its best wave last
   moved (r.wall, r.wallBest). */
export const wallOn = (S, t, r) => !!S.wallSave && S.wallSave(t) && (r.wall || 0) > 0 && t.bestWave <= (r.wallBest ?? -1);

/* The coins of the cheapest new tower (not a far-pad kind) the town can build now. */
export const newTowerCoins = t => Math.min(...Object.keys(TOWERS).filter(k => !TOWERS[k].long && towerOpen(t, k)).map(k => towerCost(t, k, 0).coins));
export const RICH_WAVES = 10;
/* A strategy with `rich` at one of a town's first RICH_WAVES waves, with a purse of at least that many new towers, the
   empire's last minute of income (all) counted in: a coins-first player that has just spent its purse on the town's
   buildings with 200K a minute coming in is not poor (Radium Springs part 3: won Glowrock first, economy reached
   Radium on seed 6 with a fuller purse, its buildings took it to 18K at wave 1, and its wave 10 came at 9.1 min). */
export const richNow = (S, t, all = 0) => !!S.rich && t.wave <= RICH_WAVES && t.coins + all >= S.rich * newTowerCoins(t);

/* Seconds a building may take to pay for itself and still come before the towers. */
/* A buy this many times better, with its goods in the yard, is worth saving coins for. */
export const SAVE_FOR = 1.4, SAVE_GAP = 100; // and no more than this many coins away
// economy: 400 s (was 900; once the bots read each town's own pads right, at 900 its Gulch wave 10 came 27% behind)
export const PAYBACK = { active: 300, minmax: 300, swarm: 300, economy: 400, defense: 120 };
/* Calling the next wave early (Call now, M2 Skill pays): a careful player calls when the last wave was over within
   CALL_AGE of the town's wave pace (its towers are clearly ahead), nothing got through in the last two waves and the
   vault is above 60%. It never calls a boss wave early. The newcomer never calls (tools/firstplay.js) except once,
   when the goal strip asks. --no-call turns calling off, to see what it is worth. */
export const CALL_AGE = .45;
/* While saving for a new town the player holds the waves and buys only a building that pays for itself within
   SAVE_PAYBACK seconds. */
export const SAVE_PAYBACK = 120;
/* Once the first boss is down, it follows a goal that asks for a new tower kind when that tower is worth at least this
   share of its best pick (before that it plays for the boss: an early Cannon on seed 1 cost two calls and 1.4 min). */
export const GOAL_PICK = .6;

/* One player's run: every second, defend first when the defense is thin for the coming wave (the best affordable
   build or upgrade the strategy allows, by value), then research (the cheapest item that does not cost more than the
   next building), then (after the first boss) a foreman for a building at level 10 once it can pay for one, then the
   best-paying building. The economy player buys its next building before defending unless a raider got through in
   the last two waves. */
/* The tower kind the goal strip asks for, while the town has fewer of it than the step counts (one, or its count: the
   Mesa's "Build Tesla Coils on 2 stone pads"; until 2026.11.27-2 the bot built a kind only while it had none), or null. */
export function stripKind(game, town) {
  const gl = goalNow(game, false);
  if (!gl || !gl.kind) return null;
  let need = 1; if (gl.count) { try { need = gl.count(goalContext(game, town))[1]; } catch (e) { need = 1; } }
  return town.towers.filter(x => x.kind === gl.kind).length < need ? gl.kind : null;
}
/* What the goal strip asks to build in this town, or in another town for a goal with there (the building, or while it
   is locked the cheapest level that opens it): { town, id }, or null. */
export function goalBuilding(game, town) {
  const gl = goalNow(game, false);
  if (!gl || game.town !== town) return null;
  if (gl.there) {
    const t = game.towns[gl.there[0]], id = gl.there[1];
    if (!t) return null;
    if (unlocked(t, id)) return { town: t, id };
    const need = missing(t, id).filter(n => unlocked(t, n.id)).sort((a, b) => cost(t, a.id) - cost(t, b.id));
    return need.length ? { town: t, id: need[0].id } : null;
  }
  const at = gl.at ? gl.at(goalContext(game, town)) || {} : {};
  return at.plot && BUILDINGS[at.plot] && unlocked(town, at.plot) ? { town, id: at.plot } : null;
}
/* With goals on (the Ridge), a careful player builds what the goal strip asks for once it can pay, and saves for it
   while the vault holds when its price is within GOAL_SAVE_MINUTES of what the purse earned in the last minute. */
export const GOAL_SAVE_MINUTES = 6;
/* Goal saves (the goal saves box, 2026-12-03): from the first second the coins wait for the strip's building (r.goalSave)
   until a level of it is bought ('built'), the strip no longer asks for it ('moved') or the run ends ('open'). Each closed
   save goes to r.goalSaves as { town, id, price, from, held (seconds the strip asked for it), saving (seconds it waited), inc (the mean of what
   every town earned a minute over the save), spent ({ what: coins }, filled by a probe through GOAL_OPEN), pieces, end }.
   GOAL_OPEN maps a game to its open save, so a probe watching the purse can say what spent it meanwhile. */
export const GOAL_OPEN = new WeakMap();
// goalHooks.onOpen(game): called as a goal save opens (tools/goal-save-probe.js watches the purse from there)
export const goalHooks = { onOpen: null };
/* One save's pieces add up: a save the strip steps away from (a boss step) is kept under its building and level, and
   goes on when the strip asks for it again, so `held` is every second the strip asked for it until it was built (or
   'left' at the run's end, never built). Seen green on the bug the gate is for: with each piece judged alone, Radium's
   helpers spending the Rocket Works' coins (the 2026-11-30 bug) split its save into pieces of 1-10 minutes, never
   built and every piece within its line. A save is judged within one play() call. */
const gsKey = (town, id, lv) => town + ':' + id + ':' + lv;
function openGoalSave(g, r, town, id) {
  const lv = town.level(id), key = gsKey(town.id, id, lv), kept = r.gsKeep && r.gsKeep[key];
  if (kept) { delete r.gsKeep[key]; kept.pieces++; r.gs = kept; }
  else r.gs = { town: town.id, id, lv, price: cost(town, id), from: g.stats.steps * .25, inc: 0, n: 0, saving: 0, spent: {}, pieces: 1 };
  GOAL_OPEN.set(g, r.gs);
  if (goalHooks.onOpen) goalHooks.onOpen(g);
}
function pushGoalSave(r, x, end) {
  (r.goalSaves ||= []).push({ town: x.town, id: x.id, price: x.price, from: x.from, held: x.n, saving: x.saving, inc: x.n ? x.inc / x.n : 0, spent: x.spent, strip: x.strip, pieces: x.pieces, end });
}
function closeGoalSave(g, r, end) {
  const x = r.gs;
  r.gs = null; GOAL_OPEN.delete(g);
  if (end === 'moved') (r.gsKeep ||= {})[gsKey(x.town, x.id, x.lv)] = x;
  else pushGoalSave(r, x, end);
}
// the run's end: the open save, then every kept one (built meanwhile, or left)
function endGoalSaves(g, r) {
  if (r.gs) closeGoalSave(g, r, 'open');
  for (const x of Object.values(r.gsKeep || {})) pushGoalSave(r, x, g.towns[x.town] && g.towns[x.town].level(x.id) > x.lv ? 'built' : 'left');
  r.gsKeep = {};
}
function goalSaveStep(g, r) {
  if (!r.gs && r.gsKeep && Object.keys(r.gsKeep).length) {
    // the strip asks again for a save it stepped away from: it goes on
    const gb = goalBuilding(g, g.town);
    if (gb && r.gsKeep[gsKey(gb.town.id, gb.id, gb.town.level(gb.id))]) openGoalSave(g, r, gb.town, gb.id);
  }
  const x = r.gs;
  if (!x) return;
  x.inc += r.all || 0; x.n++;
  // what the strip shows, once a minute (x.strip: { goal id: minutes })
  if (x.n % 60 === 1) { const gl = goalNow(g, false), id = gl ? gl.id : '-'; (x.strip ||= {})[id] = (x.strip[id] || 0) + 1; }
  const t = g.towns[x.town];
  if (t && t.level(x.id) > x.lv) { closeGoalSave(g, r, 'built'); return; }
  // the strip no longer asks for it: the save ends there (its first probe kept a Boiler Shop's save open 33 minutes
  // after the strip moved on to tower steps, and read it as 39 minutes held)
  const gb = goalBuilding(g, g.town);
  if (!gb || gb.town.id !== x.town || gb.id !== x.id) closeGoalSave(g, r, 'moved');
}
/* A goal save is held too long when it takes over twice its price over the mean income plus 10 minutes (the box's gate,
   as the Mesa and Radium saves' rule): returns the limit in seconds, or null with no income to judge by. */
export const GOAL_HELD_PLUS = 600;
/* GOAL_WAIT (on; env CG_GOAL_WAIT=0 or tools/goal-save-probe.js --nowait turns it off for an A/B, the goal saves box): in every era the
   helpers that spend the purse (tending the other towns and their foremen, the imports, the institutions, the Airfield)
   read a goal save as a save and wait, as Radium Springs' always do. goalWait(r) is the record they read. Off, the Ridge's
   Locomotive Works (15K) waited 12.3 of its 13.7 minutes while the imports took 65K (seed 5), and the Mesa's foremen
   spent 3.9M while its saves were asked for; on, the worst save was 44% of its line (2026-12-03). */
export const GOAL_WAIT = process.env.CG_GOAL_WAIT !== '0';
export const goalWait = r => GOAL_WAIT && r.goalSave ? Object.assign(Object.create(r), { savingNow: true, noInst: true }) : r;
export function goalSaveLimit(x) { return x.inc > 0 ? 2 * x.price / x.inc * 60 + GOAL_HELD_PLUS : null; }
export function play(seed, minutes = MINUTES, strategy = 'active', watch = null, { game = null, until = null, save = null, sign = true, signAt = SIGN_AT, tick = null, goals = false, wait = null } = {}) {
  const S = STRATEGIES[strategy], g = game || newGame('balance-' + seed, 'gulch'), t = g.town, mine = e => e.town === t.id, offs = [];
  const on = (name, fn) => offs.push(g.bus.on(name, fn));
  const r = { seed, strategy, offer: null, signed: null, regain: null, life: {}, foremen: [], research: {}, firstResearch: null, firstTower: null, wave10: null, wave20: null, breaches: [], waveAt: {}, bought: {}, firstBuy: {}, top: [], dealt: {}, late: {}, leakAt: -99, bump: 0, reach: {}, news: [] };
  // the Airfield's planes are counted the way the towers are (the planes' share box, PLAN.md M7): their damage from a
  // wave's start, kept when the wave is beaten (r.planes, r.planesLate), so a wave lost at a wall counts for neither.
  // Until 2026-12-07 the planes' share read the whole run's game.airDealt, lost waves too, against the towers' beaten
  // waves only, and mesa-road printed it close for fifteen releases
  const airNow = () => ((g.airDealt || {})[t.id] || {}).planes || 0;
  r.planes = 0; r.planesLate = 0;
  // and the waves lost in the town's first hour, both sides (r.lostDealt, r.planesLost): a fallen vault or a boss that
  // got through ends a wave with no wave:clear, so the counts above leave it out
  r.lostDealt = {}; r.planesLost = 0;
  on('breach', e => {
    if (!mine(e) || t.t > 3600) return;
    for (const [k, n] of Object.entries((g.dealt || {})[t.id] || {})) r.lostDealt[k] = (r.lostDealt[k] || 0) + n;
    r.planesLost += airNow() - (r.air0 ?? airNow()); r.air0 = airNow();
  });
  on('wave:start', e => { if (mine(e)) { g.dealt = {}; r.air0 = airNow(); } });
  // how long the last wave lasted, as a share of the wave pace (Call now skips what is left of it)
  r.lastAge = 1; r.calls = 0;
  on('wave:clear', e => { if (mine(e)) r.lastAge = t.waves.age / wavesOf(t).pace; });
  on('leak', e => { if (!mine(e)) return; if (r.leakAt !== t.wave) r.bump += .5; r.leakAt = t.wave; });
  // airships seen getting through or falling, in every town of the game (skyLeak)
  const ship = e => { const x = g.towns[e.town], f = x && x.waves.foes.find(y => y.id === e.foe); return f && FOES[f.kind].air ? x : null; };
  on('leak', e => { const x = ship(e); if (x) { seeAir(x, 'flew'); seeAir(x, 'got'); } });
  on('kill', e => { const x = e.kind && FOES[e.kind] && FOES[e.kind].air ? g.towns[e.town] : null; if (x) seeAir(x, 'flew'); });
  on('wave:start', e => { const x = g.towns[e.town]; if (x && x.def.board && x.def.board.sky) seeAir(x, 'wave'); });
  on('breach', e => { if (mine(e) && e.why === 'boss') r.bossLost = (r.bossLost || 0) + 1; });
  // vault falls since the town's best wave last moved (S.wall: a strategy that adds a tower for each, Radium Springs part 1c)
  on('breach', e => { if (!mine(e) || e.why !== 'vault') return; if (t.bestWave > (r.wallBest ?? -1)) { r.wallBest = t.bestWave; r.wall = 0; } r.wall = (r.wall || 0) + 1; });
  on('wave:clear', e => { if (mine(e) && bossWave(t, e.wave)) r.bossLost = 0; });
  on('wave:clear', e => {
    if (!mine(e)) return;
    if (e.wave === 10 && r.wave10 === null) { r.wave10 = t.t; r.calls10 = r.calls; }
    if (e.wave === 20 && r.wave20 === null) r.wave20 = t.t;
    if (!r.signed) r.reach[e.wave] ??= t.t; // the first climb, to compare the charter's regain with
    const d = (g.dealt || {})[t.id] || {}, best = Object.entries(d).sort((a, b) => b[1] - a[1])[0];
    const air = airNow() - (r.air0 ?? airNow());
    if (best && t.t <= 3600) { r.top.push([e.wave, best[0], Object.keys(d).length]); for (const [k, n] of Object.entries(d)) r.dealt[k] = (r.dealt[k] || 0) + n; r.planes += air; }
    else { for (const [k, n] of Object.entries(d)) r.late[k] = (r.late[k] || 0) + n; r.planesLate += air; } // after the town's first hour
  });
  on('breach', e => { if (mine(e)) { r.breaches.push(e.wave); (r.why ||= []).push(e.why); } });
  // what each raider carried as it fell, read with the raider card's own function (foeStatus), in the town's first hour
  r.fell = 0; r.fellWith = {};
  on('kill', e => {
    if (!mine(e) || t.t > 3600) return;
    const f = t.waves.foes.find(x => x.id === e.foe); if (!f) return;
    r.fell++; for (const x of foeStatus(t, { ...f, hp: 1 }).effects) r.fellWith[x.key] = (r.fellWith[x.key] || 0) + 1; // as it was a moment before
  });
  // Call to arms at boss gates (M6a): what came of each wave it was called on
  r.arms = { calls: 0, won: 0, lost: 0 };
  on('wave:clear', e => { if (mine(e) && r.armsWave === e.wave && bossWave(t, e.wave)) { r.arms.won++; r.armsWave = null; } });
  on('breach', e => { if (mine(e) && r.armsWave === e.wave) { r.arms.lost++; r.armsWave = null; } });
  on('research:new', e => { if (mine(e) && !r.signed) r.news.push(t.t); });
  on('charter:offer', e => { if (mine(e)) r.offer = t.t; });
  // the defense buys while it is short of the strategy's towers or levels for the coming wave (the economy player
  // also waits until a raider got through in the last two waves, once it has its first towers)
  // urgent: short of towers, a tower more than a level behind, or the vault below 60%
  const defend = (urgent = false) => {
    const w = t.wave, rich = richNow(S, t, r.all || 0);
    const want = (rich ? STRATEGIES.active.want(w) : S.want(w)) + (r.bossLost || 0) + (S.wall ? Math.min(S.wall, r.wall || 0) : 0);
    let lv = S.level(w, r) + bossExtra(t, r, S);
    // every pad full (no tower can be built anywhere): a strategy with a `full` curve raises its towers on it instead
    if (S.full && !options(t, standFor(S, t)).some(o => !o.up)) lv = Math.max(lv, S.full(w) + bossExtra(t, r, S));
    // wallUp: at a wall (the vault fell since its best wave last moved) it aims a level higher for every wallUp falls
    // (Evaluation 3 fix 3e part 2: defense and swarm had no answer to a wall, since their level curves follow the wave
    // alone; on seed 5 each sat at Silver Falls waves 44-47 with every tower at level 18 for 4-8 hours while 300K-1.5M
    // coins waited and a level 19 cost 34K, until the charter's deeds came. A player who keeps losing raises towers.)
    if (S.wallUp && (r.wall || 0) > 0 && t.bestWave <= (r.wallBest ?? -1)) lv += Math.floor(r.wall / S.wallUp);
    PLAN.level = lv; // what a Still will eat once its level target reaches EATS_ARMOR.from (eatSoon)
    // the goal strip asks for a kind it has not built yet (after the first boss): it builds one once it can pay, even
    // with all the towers it wants (seed 4 had a Mortar's coins and goods from minute 25 and its pads full, and built
    // none until minute 61: a player reads "Tap a Mortar pit and build a Mortar" and does it). Not swarm, which raises
    // every tower evenly: a lone new level-1 tower holds back all its upgrades (wave 20 at 21.2 min against 18.6)
    const gk0 = t.bestWave >= 10 && stripKind(g, t);
    if (gk0 && !S.even) {
      const o = options(t, standFor(S, t)).filter(o => !o.up && o.kind === gk0 && o.can).sort((x, y) => y.value - x.value)[0]; // its best pad (a second Tesla Coil where it reaches the sky)
      if (o && buildTower(g, t, o.spot, o.kind)) { r.bought[o.kind] = (r.bought[o.kind] || 0) + 1; if (t.t <= 3600) r.firstBuy[o.kind] ??= Math.round(t.t / 60); return true; }
    }
    if (t.towers.length >= want && !t.towers.some(x => x.level < lv)) return false;
    if (urgent && t.towers.length >= want && !t.towers.some(x => x.level < lv - 1.5) && t.vault.hp >= .6 * t.vault.max) return false;
    let opts = options(t, standFor(S, t)).filter(o => o.can && (o.up ? o.level < lv : t.towers.length < want));
    if (S.even) { const low = Math.min(...t.towers.map(x => x.level)); opts = opts.filter(o => !o.up || o.level === low).sort((x, y) => (x.up - y.up) || (y.value - x.value)); }
    // a few strong towers, but no more than two of a kind (where only one kind can be built, Dry Creek, it keeps its
    // few towers: two Crossbows could not stop the bandit wagon once boss waves became gates)
    // An outpost with two kinds (Pine Hollow, Sandy Bend) lets it have half its towers of each: with one Cannon and two
    // Crossbows it stopped at 3 towers there, under its own count of 4-5 (2026.11.20-17: with more pads every other
    // strategy won Pine Hollow 40% sooner while it sat at 3)
    const nk = Object.keys(TOWERS).filter(k => towerOpen(t, k)).length, capOf = k => nk === 2 && isOutpost(t) ? Math.max(S.most, Math.ceil(want / 2)) : (S.one || []).includes(k) ? 1 : S.most;
    if (S.most && nk > 1) opts = opts.filter(o => o.up || t.towers.filter(x => x.kind === o.kind).length < capOf(o.kind));
    if (S.ups) opts.sort((x, y) => (y.up - x.up) || (y.value - x.value));
    let pick = opts[0];
    // when it adds a tower and the goal strip asks for a kind it has not built yet, it builds that kind (if it can pay)
    const gk = pick && !pick.up && t.bestWave >= 10 && stripKind(g, t);
    if (gk && gk !== pick.kind) { const o = opts.find(o => !o.up && o.kind === gk); if (o && o.value >= GOAL_PICK * pick.value) pick = o; }
    // a careful player saves for a much better new tower whose goods are already in the yard and whose coins are
    // nearly there, rather than build a weak one, while the vault is holding (returns true: the coins wait, the town
    // does not spend them either)
    if (!S.even && !S.ups && t.towers.length && t.vault.hp >= .6 * t.vault.max) {
      const ready = options(t, standFor(S, t)).filter(o => !o.can && !o.up && t.towers.length < want && towerCost(t, o.kind, 0).coins <= t.coins + SAVE_GAP
        && Object.entries(towerCost(t, o.kind, 0).goods).every(([k, n]) => t.has(k, n)))[0];
      if (ready && (!pick || ready.value > SAVE_FOR * pick.value)) return true;
    }
    // a min-max player saves for the boss: with a boss among the next waves it keeps its coins for the upgrade it wants
    // once that upgrade's goods are in the yard (returns true: the town does not spend them either)
    // (and at a wall, wallSave)
    if (!pick && S.bossSave && (bossSoon(t, S.bossSave) || wallOn(S, t, r))) {
      const up = options(t, standFor(S, t)).filter(o => o.up && o.level < lv && Object.entries(towerCost(t, o.kind, o.level).goods).every(([k, n]) => t.has(k, n)))[0];
      if (up) return true;
    }
    if (!pick) return false;
    const ok =pick.up ? upgradeTower(g, t, pick.spot, pick.path) : buildTower(g, t, pick.spot, pick.kind);
    if (!ok) return false;
    if (!pick.up) r.firstTower ??= t.t;
    if (pick.up && pick.level + 1 === FORK_LEVEL && FORKS[pick.kind]) { const k = pick.kind + ' ' + FORKS[pick.kind][pick.path].name; (r.forks ||= {})[k] = (r.forks[k] || 0) + 1; }
    r.bought[pick.kind] = (r.bought[pick.kind] || 0) + 1;
    if (t.t <= 3600) r.firstBuy[pick.kind] ??= Math.round(t.t / 60);
    return true;
  };
  // the town: research (the cheapest item that costs no more than the next building), then (after the first boss) a
  // foreman for a level-10 building, then the best-paying building. Returns true when it bought something.
  let best = null, bv = 0;
  const pickBuilding = () => {
    best = null; bv = 0;
    for (const id of t.def.buildings) {
      if (!unlocked(t, id)) continue;
      const v = buildValue(g, t, id);
      if (v > bv) { bv = v; best = id; }
    }
    // a building still locked counts toward the levels that open it: what it would earn, over its price plus theirs
    for (const id of t.def.buildings) {
      const need = missing(t, id);
      if (!need.length || t.level(id) || need.some(n => !unlocked(t, n.id))) continue;
      const total = cost(t, id) + need.reduce((a, n) => a + cost(t, n.id, n.level - t.level(n.id)), 0);
      const v = buildValue(g, t, id) * cost(t, id) / total, step = need.sort((a, b) => cost(t, a.id) - cost(t, b.id))[0].id;
      if (v > bv) { bv = v; best = step; }
    }
    best = gridFirst(t, best);
  };
  let saving = false;
  const grow = () => {
    if (!t.lab && !(saving && t.coins < cost(t, best))) { // while saving for a building that pays fast, research waits
      const item = itemsOf(t).filter(id => researchBlock(t, id) === null).sort((a, b) => researchCost(t, a) - researchCost(t, b))[0];
      if (item && (!best || researchCost(t, item) <= cost(t, best)) && startResearch(g, t, item)) { r.research[item] = (r.research[item] || 0) + 1; r.firstResearch ??= t.t; return true; }
    }
    // a foreman along the chain, the building highest up it first (PLAN.md M4, Idle income grows), and only for one
    // whose next level is worth buying now (src/core/foremen.js, foremanWait): a camp flooding the market is not
    const boss = t.bestWave >= 10 && hireOrder(t).find(id => canHire(t, id) && hireCost(t, id) <= t.coins && !foremanWait(g, t, id));
    if (boss && hireForeman(g, t, boss)) { r.foremen.push(boss + ' ' + (t.t / 60).toFixed(1)); return true; }
    return !!best && t.coins >= cost(t, best) && build(g, t, best);
  };
  // the towers are clearly ahead: call the next wave now
  const ahead = () => {
    const ws = t.waves, w = t.wave;
    if (ws.phase !== 'break' || ws.hold || t.won || ws.timer < 2 || bossWave(t, w)) return false;
    // on old ground (waves the town beat before its charter) it calls as soon as the road is clear
    // a called wave comes bigger the earlier it is called (RUSH): it calls once the last wave's time, scaled up by that,
    // still fits under CALL_AGE
    // (the town's own rush: the Ridge's called waves grow twice as much, rushMore 4; with the default 2 here the bot
    // called 7 of the Ridge's first 9 waves on seed 2 and its wave 10 sat at 7.05 min, window 7-10, PLAN.md M6a)
    return w - r.leakAt > 2 && t.vault.hp >= .6 * t.vault.max && (r.lastAge * (1 + (wavesOf(t).rushMore ?? RUSH.more) * rushOf(t)) <= (S.callAge ?? CALL_AGE) || oldGround(t));
  };
  for (let s = 0; s < minutes * 60 * 4; s++) {
    g.step(.25);
    if (until && until(t)) { r.until = t.t; break; }
    if (CALL && !r.savingNow && ahead() && callEarly(g, t) >= 0) r.calls++;
    // the active player calls the workers to arms once a boss is on the road (ARMS_BOT; --noarms for an A/B run)
    if (ARMS_BOT && t.waves.phase === 'wave' && t.waves.foes.some(f => FOES[f.kind].boss) && !armsBlock(g, t) && callToArms(g, t)) { r.arms.calls++; r.armsWave = t.wave; }
    if (ORDERS_BOT && s % 40 === 0) tendOrders(g);
    if (SELL_BOT.policy && s % 40 === 0) SELL_BOT.policy(g);
    if (s % (60 * 4) === 0 || s === minutes * 240 - 1) { r.waveAt[Math.round(s / 240)] = t.wave; r.life[Math.round(s / 240)] = [t.bestWave, Math.round(t.lifetime), deedsFor(t)]; }
    if (watch && s % 240 === 0) watch(g, t, r);
    if (s % 4) continue;
    // losing at a wall (wallSave): the helpers read r.wallSave, and the town's own foremen stop while it lasts
    r.wallSave = wallOn(S, t, r);
    if (r.wallSave !== !!r.wallWas) { for (const id of Object.keys(t.foremen)) setForeman(t, id, !r.wallSave); r.wallWas = r.wallSave; }
    if (tick) tick(g, t, r);
    if (s % 240 === 0) { r.rate = Math.max(0, t.lifetime - (r.lastLife ?? t.lifetime)); r.lastLife = t.lifetime; r.all = Math.max(0, g.earned - (r.lastAll ?? g.earned)); r.lastAll = g.earned; } // coins earned in the last minute (this town, and every town into the purse)
    goalSaveStep(g, r);
    // the first charter: signed once it pays SIGN_AT deeds; then pick the first side of each open perk pair
    if (sign && !r.signed && deedsFor(t) >= signAt) {
      r.signed = { at: t.t, wave: t.bestWave, coins: Math.round(t.lifetime), deeds: signCharter(g, t) };
      r.leakAt = -99; r.lastAge = 1; r.bump = 0; // a new start: the old leaks are forgotten
      for (const p of PERKS) if (perkState(g, p.id) === 'open') pickPerk(g, p.id, 'a');
      continue;
    }
    if (r.signed && r.regain === null && t.bestWave >= r.signed.wave) r.regain = t.t - r.signed.at;
    // saving for something (founding the next town): only the defense buys, and only when it is short
    r.savingNow = !!(save && save(t, r));
    if (r.savingNow) {
      r.saving ??= t.t;
      for (const id of Object.keys(t.foremen)) setForeman(t, id, false); // foremen would spend the savings
      if (!t.waves.hold) setHold(g, t, true);
      pickBuilding();
      if (best && bv * SAVE_PAYBACK > 1 && t.coins >= cost(t, best)) build(g, t, best); // a building that pays for itself fast still helps the saving
      continue;
    }
    if (save && t.waves.hold) setHold(g, t, false);
    if (t.waves.autoHold) { r.heldAt ??= t.t; if (t.t - r.heldAt >= RETRY) { setHold(g, t, false); r.heldAt = null; r.retries = (r.retries || 0) + 1; } }
    if (r.saving && !r.savingNow) for (const id of Object.keys(t.foremen)) setForeman(t, id, true);
    // the goal strip asks for a building (with goals on, once the first boss is down): build it, or save for it
    // r.goalSave: the coins wait for the strip's building this step (toRadium's helpers read it)
    r.goalSave = false;
    if (goals && t.bestWave >= 10) {
      // not calm while a boss is next or beat it last time (the vault refills after a loss, so it would save for the goal
      // and never get ready for the boss: four lost trains at the Ridge's wave 20)
      const gb = goalBuilding(g, t), calm = t.towers.length > 0 && t.vault.hp >= .6 * t.vault.max && !bossWave(t, t.wave) && !(r.bossLost > 0);
      if (gb && calm) {
        if (t.coins >= cost(gb.town, gb.id)) { if (build(g, gb.town, gb.id)) continue; }
        else if (cost(gb.town, gb.id) <= GOAL_SAVE_MINUTES * (r.all || 0)) {
          r.goalSave = true;
          // the vault holds: the towers wait (a goal save opens here, closed by goalSaveStep)
          if (r.gs && (r.gs.town !== gb.town.id || r.gs.id !== gb.id)) closeGoalSave(g, r, 'moved');
          if (!r.gs) openGoalSave(g, r, gb.town, gb.id);
          r.gs.saving++;
          continue;
        }
      }
    }
    // wait(g, t, r) (the shares-first player, part 3c2a; tools/shares.js shareWait): while calm, the coins wait for the
    // next share, so the buildings wait; the towers still buy when the defense is short (defend's urgent rule)
    r.shareSave = false;
    if (wait && t.towers.length > 0 && t.vault.hp >= .6 * t.vault.max && !bossWave(t, t.wave) && !(r.bossLost > 0) && wait(g, t, r)) {
      r.shareSave = true;
      defend(true);
      continue;
    }
    // a building that pays for itself within the strategy's payback time comes before the towers
    pickBuilding();
    // a boss is next (or among the next S.bossSave waves), or beat it last time: the towers come first
    const boss = (bossWave(t, t.wave) && (S.prep ?? BOSS.prep) > 0) || (S.bossSave && bossSoon(t, S.bossSave)) || r.bossLost > 0 || r.wallSave;
    const safe = t.towers.length > 0 && t.wave - r.leakAt > 2 && !boss;
    const pays = saving = t.towers.length > 0 && t.wave - r.leakAt > 1 && !boss && bv * PAYBACK[strategy] > 1; // not right after a leak
    if (((S.eco && safe) || pays) && grow()) continue;
    if (defend(pays)) continue;
    grow();
  }
  for (const off of offs) off();
  endGoalSaves(g, r);
  r.final = { wave: t.wave, best: t.bestWave, lifetime: Math.round(t.lifetime), towers: t.towers.map(x => x.kind + x.level + (x.path || '')), buildings: { ...t.buildings } };
  return r;
}

/* The whole start of the game: a new game in Dry Creek Outpost, played until it is won (or for OUTPOST_MINUTES), then
   Copper Gulch from the moment it opens, with Dry Creek working and raided in the background. The Gulch's times count
   from when it opens (its own clock starts then). Returns { dc, gulch } (gulch is null if Dry Creek was never won). */
export const OUTPOST_MINUTES = 30;
export function campaign(seed, strategy = 'active', minutes = MINUTES) {
  const g = newGame('balance-' + seed), goals = {};
  // the goal strip: when each goal was done, in seconds from the new game
  const off = g.bus.on('goal:done', e => { goals[e.id] = g.stats.steps * .25; });
  const dc = play(seed, OUTPOST_MINUTES, strategy, null, { game: g, until: t => t.won });
  dc.won = g.town.won ? dc.until : null;
  if (!g.town.won) { off(); return { dc, gulch: null, game: g, goals }; }
  g.go(g.town.def.opens);
  const gulch = play(seed, minutes, strategy, null, { game: g });
  gulch.outpost = { wave: g.towns.drycreek.wave, breaches: g.towns.drycreek.breaches || 0, coins: Math.round(g.towns.drycreek.lifetime) };
  off();
  return { dc, gulch, game: g, goals };
}

/* M3, the empire run: the start of the game as in campaign(), then on into Iron Ridge. In the Gulch the player signs
   the first charter when it pays a deed (as above) and climbs back. Once the Gulch's best wave reaches the Ridge's mark
   and the price is no more than SAVE_MINUTES of the Gulch's income, it saves: it holds the Gulch's waves, switches its
   foremen off and buys only a building that pays for itself within SAVE_PAYBACK, until it can found the Ridge (at most
   GULCH_MINUTES). Then it plays Pine Hollow until it is won (at most OUTPOST_MINUTES) and the Ridge for RIDGE_MINUTES,
   with Dry Creek, Pine Hollow and the Gulch working in the background. Once a minute in the Ridge it looks at the
   Gulch for the goods it ships (tendImports). It never signs the Ridge's charter here.
   Times: found is play time from the new game; Pine Hollow's and the Ridge's times count from when the player gets
   there. Returns { dc, gulch, found, ph, ridge, game, goals, imports }. */
export const SAVE_MINUTES = 6, GULCH_MINUTES = 100, RIDGE_MINUTES = 90;
// the fixed looks at a new place in a rushed life (empire's rush, the second life of M7 part 3), in minutes
export const RUSH_PLAY = 5;
// M4, the Capital: after the Ridge's RIDGE_MINUTES the player plays on in the Ridge and, once its best wave reaches the
// Capital's mark and the price is no more than CAP_SAVE_MINUTES of what every town earns, saves for it the same way
// (at most CAP_MINUTES). Then it plays CAP_PLAY minutes more, always working on the contract that pays the most Influence.
// Institutions (M4): while it plays on, it founds the next institution (in TREE_ORDER) once its price is no more than
// TREE_SAVE_MINUTES of what every town earns, saving for it like the Capital, and buys the cheapest upgrade it can
// (ties in TREE_ORDER) as soon as it has the Influence. TREE_GAP: the minutes between upgrades over CAP_PLAY.
export const CAP_SAVE_MINUTES = 6, CAP_MINUTES = 120, CAP_PLAY = 120, TREE_SAVE_MINUTES = 10, TREE_GAP = [10, 15];
export const TREE_ORDER = ['market', 'bank', 'war', 'university', 'transport'];
/* M5, Silver Falls (falls: true, after the Capital): the player plays on in the Ridge, signs the Ridge's charter once it
   pays the deeds the Falls still needs (the town that pays the most deeds), climbs back to the Falls' wave and saves
   for its price like the Capital (at most FALLS_SAVE_MAX minutes), founds it, wins Sandy Bend (at most OUTPOST_MINUTES)
   and plays the Falls for FALLS_PLAY minutes with goals on, looking at the Gulch and the Ridge for the goods they ship
   once a minute (tendImports). It goes on filling contracts and buying Empire tree upgrades, and founds no
   institution while it saves. out.fallsSnap is the game as the player gets to the Falls (the strategy runs start from
   it). Times: fallsFound is play time from the new game; Sandy Bend's and the Falls' count from when the player gets
   there. */
export const FALLS_SAVE_MINUTES = 6, FALLS_SAVE_MAX = 300, FALLS_PLAY = 60;
/* The Falls' imports and grid while the player is there: per second from when each workshop is built, whether a
   shipped good held it up (run counts the seconds it did not), whether its own goods did (short), and the grid's share. */
export function fallsTick(t, imp) {
  const imports = t.def.imports || [];
  for (const id of t.def.buildings) {
    if (!t.level(id)) continue;
    const inp = BUILDINGS[id].inputs, need = Object.keys(inp).filter(g => !isGrid(g));
    if (onGrid(id)) { imp.grid = (imp.grid || 0) + gridOf(t).share; imp.gridN = (imp.gridN || 0) + 1; }
    if (!need.some(g => imports.includes(g))) continue;
    imp.built[id] = (imp.built[id] || 0) + 1;
    // held up by an input when there is less than a second of it on hand (a short grid alone is not the imports' fault)
    const low = t.starved[id] ? need.filter(g => (t.goods[g] || 0) < uses(t, id, g) * output(t, id)) : [];
    if (!low.some(g => imports.includes(g))) imp.run[id] = (imp.run[id] || 0) + 1;
    if (low.some(g => !imports.includes(g))) imp.short[id] = (imp.short[id] || 0) + 1;
  }
}
export function playFalls(seed, g, strategy, minutes, out) {
  const ft = g.towns.falls, imp = { run: {}, built: {}, short: {}, raised: [], at: {} }, from = ft.t;
  const offB = g.bus.on('build', e => { if (e.town === 'falls' && e.level === 1) imp.at[e.id] ??= ft.t - from; });
  const r = play(seed, minutes, strategy, null, { game: g, sign: false, goals: true, tick: (g2, t, r2) => {
    fallsTick(t, imp);
    const w = goalWait(r2);
    if (Math.round(t.t) % 60 === 0 && !w.savingNow) tendImports(g2, t, imp);
    if (out && out.pick) out.pick(g2, t, w);
  } });
  offB();
  r.w10 = r.wave10 === null ? null : r.wave10 - from;
  r.imports = imp; r.from = from;
  return r;
}
/* The Capital's player, once a minute while it plays on (out.pick): it takes the contract that pays the most Influence
   for each minute it asks (rush, then big, then plain; clarity fix 3b part 3a), a rush one only when its town can fill
   it in time at its spare rate now, and switches one still running at STUCK times its ask (its town's spare went to its
   own workshops: a pig iron one ran 65 minutes on seed 2), as a player who reads "Waiting" on its card would. It founds
   the next institution (TREE_ORDER) when it can, unless r.noInst (the purse is saved for a town), buys the cheapest
   Empire tree upgrade it has the Influence for, keeps the other towns' foremen off while it saves (others), and tends
   the towns it is not playing (tendTowns). Out of empire() so a run from a saved game (tools/mesa-probe.js) plays the
   same way; out.capital is when the Capital was founded, in play time. Fills out.took and out.tree. */
/* Laws (M7, the top layer part 1): the side of each pair each strategy picks the first step the pair is open, set from
   tools/law-probe.js. '-' picks nothing. CG_LAWS="trade=a,army=b" sets the picks of every strategy in this process (the
   probe's A/B). out.strategy names the strategy (the active player's when a tool leaves it out). */
// From tools/law-probe.js on the final numbers and 6 seeds (.checks/law-probe-9.txt, 2026-12-06): each strategy takes
// the side whose median over the seeds founded Radium Springs sooner. Trade is close to even for most (within 5 minutes;
// a run's luck is up to 17), Militia is the swarm's by 15 minutes, Protectionism the economy player's by 19
export const LAW_SIDES = {
  // the active player's Borders is within the luck line (Protectionism 7 minutes sooner, median), and Protectionism's
  // smaller bounties put the Airfield's planes at 27% of the Mesa's first hour against their 25% line (the planes box
  // in PLAN.md M7 looks at why that gate sits close), so it takes Open Borders, decided in the open. The planes' share
  // box (2026-12-07) found that 27% a miscount (the planes on every wave against the towers on beaten ones): counted
  // alike it reads 10.6% with Protectionism, so only the luck line holds this pick now; it stays, since a flip moves
  // every gate built on this player's runs
  active: { trade: 'a', army: 'b', borders: 'a' },
  minmax: { trade: 'b', army: 'b', borders: 'a' },
  swarm: { trade: 'a', army: 'a', borders: 'b' },
  economy: { trade: 'b', army: 'b', borders: 'b' },
  defense: { trade: 'a', army: 'b', borders: 'a' },
  shares: { trade: 'a', army: 'b', borders: 'b' },
};
// CG_LAW_NUDGE: Free Market's price a thousandth higher, a change too small to matter, so two runs differ by luck alone
// (tools/law-probe.js --luck)
if (process.env.CG_LAW_NUDGE) LAWS[0].a.effects[0].mul *= 1.001;
const LAW_ENV = Object.fromEntries((process.env.CG_LAWS || '').split(',').filter(Boolean).map(kv => kv.split('=')));
export function pickLaws(g, strategy = 'active') {
  const sides = { ...(LAW_SIDES[strategy] || LAW_SIDES.active), ...LAW_ENV };
  for (const l of LAWS) if (!lawPicked(g, l.id) && lawOpen(g, l.id) && (sides[l.id] === 'a' || sides[l.id] === 'b')) pickLaw(g, l.id, sides[l.id]);
}
export function capitalPick(g, out, now, others) {
  const c = capitalOf(g), took = out.took ||= {}, takenAt = {}, tr = out.tree ||= { founded: [], nodes: [] }, at = () => now() - out.capital;
  const nextInst = () => TREE_ORDER.find(id => !founded(g, id));
  return (g2, t, r) => {
    pickLaws(g, out.strategy);
    const stuck = c.active && c.offers.length && now() - (takenAt[c.active.id] ??= now()) > STUCK * 60 * c.active.minutes;
    if ((!c.active || stuck) && c.offers.length) {
      const fits = o => o.kind !== 'rush' || capSpare(g, g.towns[o.town], o.good) * o.time >= RUSH_ROOM * o.need;
      const o = c.offers.filter(fits).sort((a, b) => b.influence / b.minutes - a.influence / a.minutes || b.coins - a.coins)[0];
      if (o && takeContract(g, o.id)) { took[o.kind ? o.kind + ' ' + o.good : o.good] = (took[o.kind ? o.kind + ' ' + o.good : o.good] || 0) + 1; if (stuck) took.switched = (took.switched || 0) + 1; }
    }
    const n = nextInst();
    if (n && !r.noInst && !foundBlock(g, n) && foundInstitution(g, n)) tr.founded.push([n, at()]);
    for (;;) {
      const id = TREE_ORDER.filter(x => !nodeBlock(g, x)).sort((a, b) => nodeCost(g, a) - nodeCost(g, b))[0];
      if (!id || !buyNode(g, id)) break;
      tr.nodes.push([id, at()]);
    }
    for (const x of typeof others === 'function' ? others(t) : others) for (const id of Object.keys(x.foremen || {})) setForeman(x, id, !r.savingNow && !r.wallSave);
    if (!r.savingNow && !r.wallSave && Math.round(t.t) % 60 === 0) tendTowns(g2, t, out.tended ||= []);
  };
}
export function empire(seed, strategy = 'active', { ridgeMinutes = RIDGE_MINUTES, gulchMinutes = GULCH_MINUTES, capital = false, falls = false, mesa = false, laws = null, game = null, rush = false } = {}) {
  // game: a game already started in Dry Creek (tools/conv-life.js: the second life after a Convention), else a new one.
  // Its play time counts from where the life starts (the stats keep the first life's steps), so every window (MESA_MAX,
  // RADIUM_MAX) and every time this prints is the life's own (tools/second-life.js, M7 the top layer part 3)
  const g = game || newGame('balance-' + seed), from0 = game ? game.stats.steps * .25 : 0, goals = {}, now = () => g.stats.steps * .25 - from0;
  const off = g.bus.on('goal:done', e => { goals[e.id] = now(); });
  const out = { dc: null, gulch: null, found: null, ph: null, ridge: null, game: g, goals, imports: null, era: {}, strategy: laws || strategy, rush }; // laws: the strategy whose law picks it makes (the shares-first player plays as active)
  // rush (the second life, M7 part 3): a player who knows the road moves on as soon as the next place's save can start, so
  // the fixed looks at a new place (the Ridge's ridgeMinutes, the Capital's CAP_PLAY, the Falls' and the Mesa's first
  // hour) last RUSH_PLAY minutes; each save loop after them still plays the town until the next one can be founded
  if (rush) ridgeMinutes = Math.min(ridgeMinutes, RUSH_PLAY);
  // the Ridge era's firsts (ERA_FIRSTS, the Silver Falls floor box, 2026-11-24): when each first happens, in play time
  if (falls) {
    const era = out.era;
    g.bus.on('contract:new', e => { era[e.kind] ??= now(); });
    g.bus.on('node:buy', () => { if (era.arms == null && armsOpen(g)) era.arms = now(); });
    g.bus.on('charter:sign', e => { if (e.town === 'ridge') era.charter ??= now(); });
    g.bus.on('tower:upgrade', e => {
      const t = g.towns[e.town], x = t && t.towers.find(y => y.spot === e.spot);
      if (x && FORKS[x.kind] && forkNext(x)) era['fork ' + x.kind] ??= now();
    });
  }
  out.dc = play(seed, OUTPOST_MINUTES, strategy, null, { game: g, until: t => t.won });
  out.dc.won = g.town.won ? out.dc.until : null;
  if (!g.town.won) { off(); return out; }
  g.go(g.town.def.opens);
  const R = { found: foundRule(g, 'ridge') }, price = R.found.coins;
  const save = (t, r) => !!r.savingNow || (!!r.signed && t.bestWave >= R.found.wave && price <= SAVE_MINUTES * (r.rate || 0));
  out.gulch = play(seed, gulchMinutes, strategy, null, { game: g, save, until: () => canFound(g, 'ridge') });
  const gt = g.towns.gulch;
  out.gulch.outpost = { wave: g.towns.drycreek.wave, breaches: g.towns.drycreek.breaches || 0, coins: Math.round(g.towns.drycreek.lifetime) };
  if (!canFound(g, 'ridge')) { off(); return out; }
  out.found = now(); out.held = out.gulch.saving === undefined ? 0 : out.gulch.until - out.gulch.saving;
  foundTown(g, 'ridge');
  setHold(g, gt, false); for (const id of Object.keys(gt.foremen)) setForeman(gt, id, true);
  g.go('pinehollow');
  const pt = g.towns.pinehollow; out.phFrom = pt.t;
  out.ph = play(seed, OUTPOST_MINUTES, strategy, null, { game: g, until: t => t.won, sign: false });
  out.ph.won = pt.won ? out.ph.until - out.phFrom : null;
  g.go('ridge');
  const rt = g.towns.ridge, imp = out.imports = { run: {}, built: {}, short: {}, raised: [], at: {} };
  out.ridgeFrom = rt.t;
  const offB = g.bus.on('build', e => { if (e.town === 'ridge' && e.level === 1) imp.at[e.id] = rt.t - out.ridgeFrom; });
  out.ridge = play(seed, ridgeMinutes, strategy, null, { game: g, sign: false, goals: true, tick: (g2, t, r) => {
    // the share of seconds each importing workshop is not held up by an import, from when it is built: a second it is
    // short counts against the imports only when the input it has least of (for what it uses) is shipped in. Time short
    // of the Ridge's own goods (steel, once the Rolling Mill and Locomotive Works use it too) is counted apart (short).
    for (const id of t.def.buildings) if (t.level(id) && Object.keys(BUILDINGS[id].inputs).some(x => (t.def.imports || []).includes(x))) {
      imp.built[id] = (imp.built[id] || 0) + 1;
      const inp = BUILDINGS[id].inputs, low = t.starved[id] && Object.keys(inp).sort((a, b) => (t.goods[a] || 0) / inp[a] - (t.goods[b] || 0) / inp[b])[0];
      if (!low || !(t.def.imports || []).includes(low)) imp.run[id] = (imp.run[id] || 0) + 1;
      if (low && !(t.def.imports || []).includes(low)) imp.short[id] = (imp.short[id] || 0) + 1;
    }
    // (GOAL_WAIT: the other towns' foremen and the imports wait while a goal saves, as the Capital's helpers do)
    const w = goalWait(r);
    if (GOAL_WAIT) for (const x of Object.values(g2.towns)) if (x !== t) for (const id of Object.keys(x.foremen || {})) setForeman(x, id, !w.savingNow);
    if (Math.round(t.t) % 60 === 0 && !w.savingNow) tendImports(g2, t, imp);
  } });
  offB();
  out.ridge.w10 = out.ridge.wave10 === null ? null : out.ridge.wave10 - out.ridgeFrom;
  if (capital) {
    const F = CAPITAL_DEF.found, cs = (t, r) => !!r.savingNow || (t.bestWave >= F.wave && F.coins <= CAP_SAVE_MINUTES * (r.all || 0));
    // with one purse, a foreman in any town spends the savings: while it saves, every town's foremen are switched off
    const others = Object.values(g.towns).filter(x => x !== rt);
    const hush = (g2, t, r) => { for (const x of others) for (const id of Object.keys(x.foremen || {})) setForeman(x, id, !r.savingNow); };
    // (a rushed life's save loop also takes the Ridge's look it skipped, so its window is as long as both were)
    out.capSave = play(seed, rush ? CAP_MINUTES + RIDGE_MINUTES : CAP_MINUTES, strategy, null, { game: g, sign: false, goals: true, save: cs, tick: (g2, t, r) => hush(g2, t, goalWait(r)), until: () => canFoundCapital(g) });
    if (foundCapital(g)) {
      out.capital = now(); out.capHeld = out.capSave.saving === undefined ? 0 : out.capSave.until - out.capSave.saving;
      setHold(g, rt, false); for (const x of Object.values(g.towns)) for (const id of Object.keys(x.foremen || {})) setForeman(x, id, true);
      // every town but the one in play, read each tick: the list from when the Capital opened left out Iron Ridge (in play
      // then), Silver Falls and Sandy Bend, so their foremen spent the Mesa's save (2026.11.26-10: held 52-87 min against
      // about 27 min of price; tools/mesa-road.js already passed this)
      const c = capitalOf(g), pick = out.pick = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t)), tr = out.tree, at = () => now() - out.capital;
      const nextInst = () => TREE_ORDER.find(id => !founded(g, id));
      const ts = (t, r) => { const n = nextInst(); return !!n && foundBlock(g, n) === 'coins' && foundCost(g) <= TREE_SAVE_MINUTES * (r.all || 0); };
      play(seed, rush ? RUSH_PLAY : CAP_PLAY, strategy, null, { game: g, sign: false, goals: true, save: ts, tick: (g2, t, r) => pick(g2, t, goalWait(r)) });
      out.contracts = { filled: c.filled, influence: c.earned, took: out.took };
      tr.gap = tr.nodes.length ? at() / tr.nodes.length : null; // minutes of play per upgrade over the window, in seconds
      if (falls) toFalls(seed, g, strategy, out, now);
      if (falls && mesa && out.fallsFound != null) toMesa(seed, g, strategy, out, now);
    }
  }
  off();
  return out;
}
function toFalls(seed, g, strategy, out, now) {
  const F = foundRule(g, 'falls'), rt = g.towns.ridge;
  out.deedsBefore = deedsHeld(g);
  const short = () => Math.max(0, F.deeds - deedsHeld(g));
  const fs = (t, r) => !!r.savingNow || (short() === 0 && t.bestWave >= F.wave && F.coins <= FALLS_SAVE_MINUTES * (r.all || 0));
  // the institutions wait from here: the purse is for the Falls (r.noInst)
  out.fLog = [];
  const tick = (g2, t, r) => { r.noInst = true; out.pick(g2, t, goalWait(r)); if (Math.round(t.t) % 300 === 0) out.fLog.push([+(now() / 3600).toFixed(2), t.bestWave, Math.round((r.all || 0) / 1000)]); };
  out.fSave = play(seed, FALLS_SAVE_MAX, strategy, null, { game: g, sign: short() > 0, signAt: Math.max(1, short()), goals: true, save: fs, tick, until: () => canFound(g, 'falls') });
  out.fSigned = out.fSave.signed ? { at: out.fSave.signed.at, deeds: out.fSave.signed.deeds, wave: out.fSave.signed.wave } : null;
  if (!canFound(g, 'falls')) { out.fallsFound = null; return; }
  out.fallsFound = now(); out.fHeld = out.fSave.saving === undefined ? 0 : out.fSave.until - out.fSave.saving;
  foundTown(g, 'falls');
  setHold(g, rt, false); for (const x of Object.values(g.towns)) for (const id of Object.keys(x.foremen || {})) setForeman(x, id, true);
  g.go('sandybend');
  const sb = g.towns.sandybend, sbFrom = sb.t;
  out.sb = play(seed, OUTPOST_MINUTES, strategy, null, { game: g, until: t => t.won, sign: false, tick: out.pick });
  out.sb.won = sb.won ? out.sb.until - sbFrom : null;
  g.go('falls');
  out.fallsSnap = encode(g, 0);
  out.falls = playFalls(seed, g, strategy, out.rush ? RUSH_PLAY : FALLS_PLAY, out);
}
/* M6b part 1b, Thunder Mesa (mesa: true, after the Falls hour): the player plays on in Silver Falls with goals on and
   its imports tended, founds the institutions again and buys Empire tree upgrades (the Rail Office's three among them),
   and once the Falls' wave and the upgrades are there and the price is no more than MESA_SAVE_MINUTES of what every
   town earns, it saves for the Mesa like the Falls (the Falls' waves held, every foreman off), until MESA_MAX minutes
   of play from the new game. Then it founds the Mesa, wins Tar Seep (its outpost, part 3) and plays the Mesa MESA_PLAY minutes with goals on. out.mLog: one row
   each hour of play, [hour, purse, empire coins a minute, Falls best wave, Rail Office upgrades, deeds]. mesaFound is
   play time from the new game; the Mesa's wave 10 (out.mesa.w10) counts from when the player gets there.
   out.mesaSnap is the game as the player gets to the Mesa. */
// the save starts once the price is no more than MESA_SAVE_MINUTES of what every town earns: half an hour, since the
// Falls era's income stays flat (the Falls' rule of 6 minutes would wait for an income that never comes)
/* The Airfield (PLAN.md M6b, the airfield part 1), once a minute: a player who is not saving for a town builds it as
   soon as it can pay (checked every step), and the active player (every strategy but idle) sends the patrol to its weakest place, the one
   running waves (not held, not a won outpost) whose vault has the least left, the town in play on a tie. The idle
   player leaves it where it is. The planes' jobs (the airfield, part 2): the economy player flies every plane on
   freight (on patrol while a boss blocks the town in play, since Radium Springs part 1c), the others keep them on patrol; FREIGHT_PLANES (env CG_FREIGHT, for tools/freight-probe.js --ab) puts that
   many of every strategy's planes on freight. The patrol's move is Auto patrol's own rule (autoPick, src/core/air.js).
   The upgrades (the airfield, part 3): a player who is not saving starts the one worth most for its price (airUpPick)
   once the purse holds its coins. Records out.air = { built: seconds, moves, where: { town: minutes }, ups: [[id,
   level, seconds]] }. */
export const FREIGHT_PLANES = process.env.CG_FREIGHT == null ? null : +process.env.CG_FREIGHT;
/* What an Airfield upgrade's next level adds, for these planes' jobs, as a share of what they do now: More planes one
   more plane (it takes the job most of them fly), Bigger loads a harder patrol hit and a bigger freight load, Long
   range more freight trips. */
export function airUpGain(g, id) {
  const n = planeCount(g), p = jobCount(g, 'patrol') / n, f = jobCount(g, 'freight') / n, L = upLevel(g, id), U = AIR_UPS[id];
  if (id === 'planes') return 1 / n;
  if (id === 'payload') return p * U.hit / (1 + U.hit * L) + f * U.load / (1 + U.load * L);
  return f * U.trip / (1 + U.trip * L);
}
/* The upgrade worth most for its price (coins, and its goods at their base price), or null when none adds anything. */
export function airUpPick(g) {
  let best = null, most = 0;
  for (const id of UP_ORDER) {
    const c = upCost(g, id);
    if (!c) continue;
    const price = c.coins + Object.entries(c.goods).reduce((a, [k, n]) => a + n * GOODS[k].price, 0), v = airUpGain(g, id) / price;
    if (v > most) { most = v; best = id; }
  }
  return best;
}
export function airTick(g, t, r, strategy, out, now) {
  const a = out.air ||= { built: null, moves: 0, where: {}, ups: [] };
  // the build is checked every step (the purse is spent as it comes in), the patrol once a minute
  if (!airBuilt(g) && !r.savingNow && !airBlock(g) && buildAirfield(g)) {
    a.built = now();
    const n = FREIGHT_PLANES ?? (strategy === 'economy' ? AIR.planes : 0);
    for (let k = 0; k < AIR.planes; k++) setJob(g, k, k < n ? 'freight' : 'patrol');
  }
  // an upgrade, checked every step as the build is (the purse is spent as it comes in); a new plane takes the job the
  // player gave the others
  if (airBuilt(g) && !r.savingNow) {
    const id = airUpPick(g);
    if (id && !upBlock(g, id)) {
      startUp(g, id);
      a.ups.push([id, upLevel(g, id) + 1, Math.round(now())]);
    }
    const n = FREIGHT_PLANES ?? (strategy === 'economy' ? Infinity : 0);
    for (let k = AIR.planes; k < planeCount(g); k++) if (n >= k + 1) setJob(g, k, 'freight');
  }
  if (!airBuilt(g) || Math.round(t.t) % 60 !== 0) return;
  // the economy player's planes fly freight, but while the town in play is losing (a boss got through and is not down
  // yet, or the vault fell since its best wave last moved) they fly patrol, and go back to freight once it climbs again
  // (Radium Springs part 1c, 2026-12-01: with every plane on freight the Mesa's pirate airship held its wave 50 for
  // 1.5-2 hours, and on seed 2 Radium Springs came 1.5 h later; patrol only while a boss blocked it won back 0.2 h)
  const losing = r.bossLost > 0 || (r.wall > 0 && t.bestWave <= r.wallBest);
  if (FREIGHT_PLANES == null && strategy === 'economy') { const job = losing ? 'patrol' : 'freight'; for (let k = 0; k < planeCount(g); k++) setJob(g, k, job); }
  if (strategy !== 'idle') {
    // move when the weakest has less left than where the planes are, or where they are is held or won
    const to = autoPick(g);
    if (to && setPatrol(g, to)) a.moves++;
  }
  a.where[patrolOf(g)] = (a.where[patrolOf(g)] || 0) + 1;
}
export const MESA_SAVE_MINUTES = 30, MESA_MAX = 32 * 60, MESA_PLAY = 60;
export function toMesa(seed, g, strategy, out, now, { log = null, saveMinutes = MESA_SAVE_MINUTES } = {}) {
  const F = foundRule(g, 'mesa'), imp = { run: {}, built: {}, short: {}, raised: [], at: {} };
  const nodesOk = () => Object.entries(F.nodes || {}).every(([id, n]) => nodesHeld(g, id) >= n);
  const ms = (t, r) => !!r.savingNow || (nodesOk() && short() === 0 && t.bestWave >= F.wave && F.coins <= saveMinutes * (r.all || 0));
  // the deeds the Mesa still needs: it signs the Falls' charter once that pays them, as it signed the Ridge's for the Falls
  const short = () => Math.max(0, (F.deeds || 0) - deedsHeld(g));
  out.mLog = [];
  let hour = Math.ceil(now() / 3600 + 1e-9);
  const tick = (g2, t, r) => {
    r.noInst = !!r.savingNow; const w = goalWait(r); out.pick(g2, t, w); fallsTick(t, imp);
    // what every town earns, read each minute of the save: the price over its median is the save's fair length, and a save
    // held over twice that is traced (the long Mesa saves box). Not the first reading: minmax seed 6 began its save on a
    // minute of 319K a minute, then earned a steady 120K, so a 25-minute save read as a 7-minute price.
    if (r.savingNow && Math.round(t.t) % 60 === 0 && r.all > 0) (out.mRates ||= []).push(r.all);
    // a player saving for the Mesa stops raising the makers in other towns (2026.11.26-6: on seed 3 they took 40M of a
    // 3M save over six hours)
    if (!w.savingNow && !r.wallSave && Math.round(t.t) % 60 === 0) tendImports(g2, t, imp);
    if (now() >= hour * 3600) {
      const row = [hour, Math.round(t.coins), Math.round(r.all || 0), t.bestWave, nodesHeld(g2, 'transport'), deedsHeld(g2), deedsFor(t)];
      out.mLog.push(row); if (log) log(row); hour++;
    }
  };
  out.mSave = play(seed, Math.max(1, MESA_MAX - now() / 60), strategy, null, { game: g, sign: short() > 0, signAt: Math.max(1, short()), goals: true, save: ms, tick, until: () => canFound(g, 'mesa') });
  out.mSigned = out.mSave.signed ? { at: now() - (g.towns.falls.t - out.mSave.signed.at), deeds: out.mSave.signed.deeds, wave: out.mSave.signed.wave } : null;
  out.mImports = imp;
  if (out.mRates && out.mRates.length) { const a = out.mRates.slice().sort((x, y) => x - y); out.mPriceMin = F.coins / a[a.length >> 1]; }
  if (!canFound(g, 'mesa')) { out.mesaFound = null; return; }
  out.mesaFound = now(); out.mHeld = out.mSave.saving === undefined ? 0 : out.mSave.until - out.mSave.saving;
  foundTown(g, 'mesa');
  setHold(g, g.towns.falls, false); for (const x of Object.values(g.towns)) for (const id of Object.keys(x.foremen || {})) setForeman(x, id, true);
  // Tar Seep first (part 3), as Sandy Bend before the Falls: the Mesa has no tower yet, so its waves wait meanwhile.
  // out.ts.won counts from getting there
  if (g.towns.tarseep) {
    g.go('tarseep');
    const ts = g.towns.tarseep, tsFrom = ts.t;
    out.ts = play(seed, OUTPOST_MINUTES, strategy, null, { game: g, until: t => t.won, sign: false, tick: out.pick });
    out.ts.won = ts.won ? out.ts.until - tsFrom : null;
  }
  g.go('mesa');
  out.mesaSnap = encode(g, 0);
  const m = g.towns.mesa, from = m.t;
  out.mesa = play(seed, out.rush ? RUSH_PLAY : MESA_PLAY, strategy, null, { game: g, sign: false, goals: true, tick: (g2, t, r) => { const w = goalWait(r); out.pick(g2, t, w); airTick(g2, t, w, strategy, out, now); } });
  out.mesa.air = out.air || null; out.mesa.airDealt = (g.airDealt || {}).mesa || {};
  out.mesa.w10 = out.mesa.wave10 === null ? null : out.mesa.wave10 - from;
}
/* M6b Radium Springs part 1b: the player plays on in Thunder Mesa from its first hour (after toMesa) with goals on, the
   imports tended, the Airfield and its upgrades bought, the institutions and Empire tree upgrades as before, signs the
   Mesa's charter once it pays the deeds Radium Springs still needs (if its rule asks for any), and once the Mesa's wave
   and the University's upgrades are there and the price is no more than RADIUM_SAVE_MINUTES of what every town earns, it
   saves for Radium Springs like the Mesa (its waves held, every foreman off), until maxMinutes of play from the new game
   (RADIUM_MAX; `block` never founds it, to see the Mesa era run out). Then it founds Radium Springs and plays it
   RADIUM_PLAY minutes with goals on. out.rLog: one row each hour of play, [hour, purse, empire coins a minute, Mesa best
   wave, University upgrades, deeds held, the Mesa's charter pays, new things that hour]. out.rNew: [seconds, what] for
   every first (a building's level 1 anywhere, a research item done, a strip goal done, an Empire tree or Airfield
   upgrade, a charter, a tower kind's first build in a town). radiumFound is play time from the new game; Radium's wave 10
   (out.radium.w10) counts from when the player gets there. */
export const RADIUM_SAVE_MINUTES = 30, RADIUM_MAX = 80 * 60, RADIUM_PLAY = 60;
/* Radium Springs' window in hours of play (GDD.md, Pacing targets; it was 50-80 h until part 1b), gated by
   tools/radium-road.js: the active player founds it at 13.6-14.4 h on this build, after its Mesa charter at 13.0-13.8 h,
   and the Mesa era's last new thing comes at 18.7-19.5 h with nothing new from 20 h on (radium-road --block). */
export const RADIUM_AT = [12, 17];
export function toRadium(seed, g, strategy, out, now, { log = null, saveMinutes = RADIUM_SAVE_MINUTES, maxMinutes = RADIUM_MAX, block = false, playMinutes = RADIUM_PLAY, trace = null, shares = true, sharesFirst = false, late = false, convDeeds = 0 } = {}) {
  // the active player parks the Radium save in shares (tools/shares.js, Market depth part 3c1); shares: false plays as before.
  // sharesFirst: the shares-first player (part 3c2a), who founds the Stock Exchange as soon as it is in sight and buys shares
  // with the coins no save waits for
  const sr = out.shares = shares || sharesFirst ? shareRecord() : null, treeMin = sharesFirst ? Infinity : TREE_SAVE_MINUTES;
  const shareTick = (g2, t, r) => { if (sr && Math.round(t.t) % 60 === 0) sharesTick(g2, r, sr, { price: TOWNS.radium.found.coins, treeMinutes: treeMin, uniNeed: (TOWNS.radium.found.nodes || {}).university || 0, at: now, first: sharesFirst }); };
  const F = foundRule(g, 'radium'), imp = { run: {}, built: {}, short: {}, raised: [], at: {} };
  if (g.town.id !== 'mesa') g.go('mesa');
  const nodesOk = () => Object.entries(F.nodes || {}).every(([id, n]) => nodesHeld(g, id) >= n);
  const short = () => Math.max(0, (F.deeds || 0) - deedsHeld(g));
  const radiumOk = (t, r) => nodesOk() && short() === 0 && t.bestWave >= F.wave && F.coins <= saveMinutes * (r.all || 0);
  // the save is for Radium Springs, or (with shares) a short one for the Stock Exchange (r.saveFor 'stocks'), which never
  // counts toward the Radium save's held time: its start (r.saving) is cleared when the Radium save begins
  const rs = (t, r) => {
    if (r.savingNow && r.saveFor !== 'stocks') return !block;
    if (!block && radiumOk(t, r)) { if (r.saveFor === 'stocks' || (sr && sr.saved)) { delete r.saving; if (sr) sr.saved = false; } r.saveFor = 'radium'; return true; }
    if (sr && stocksSave(g, r, treeMin)) { r.saveFor = 'stocks'; sr.saved = true; return true; }
    r.saveFor = null; return false;
  };
  out.rLog = []; out.rNew = [];
  const seen = new Set(), first = (key, what) => { if (seen.has(key)) return; seen.add(key); out.rNew.push([Math.round(now()), what]); };
  // what the game already has does not count as new
  for (const t of Object.values(g.towns)) { for (const id of Object.keys(t.buildings || {})) if (t.level(id)) seen.add('b ' + t.id + ' ' + id); for (const x of t.towers || []) seen.add('k ' + t.id + ' ' + x.kind); }
  const offs = [
    g.bus.on('build', e => { if (e.level === 1) first('b ' + e.town + ' ' + e.id, e.town + ' ' + e.id); }),
    g.bus.on('research:done', e => first('r ' + e.town + ' ' + e.id + ' ' + e.level, 'research ' + e.town + ' ' + e.id + ' ' + e.level)),
    g.bus.on('goal:done', e => first('g ' + e.id, 'goal ' + e.id)),
    g.bus.on('node:buy', e => out.rNew.push([Math.round(now()), 'tree ' + e.id + ' ' + e.level])),
    g.bus.on('air:up', e => out.rNew.push([Math.round(now()), 'airfield ' + (e.id || '') + ' ' + (e.level || '')])),
    g.bus.on('charter:sign', e => out.rNew.push([Math.round(now()), 'charter ' + e.town])),
    g.bus.on('institution:found', e => first('i ' + e.id, 'institution ' + e.id)),
    g.bus.on('tower:build', e => first('k ' + e.town + ' ' + e.kind, 'tower ' + e.town + ' ' + e.kind)),
  ];
  let hour = Math.ceil(now() / 3600 + 1e-9), lastNew = 0;
  // the shares-first player's share save (r.shareSave) is a save for the helpers too: the other towns' buildings wait
  const waitOf = r => (r.shareSave ? Object.assign(Object.create(r), { savingNow: true, noInst: true }) : goalWait(r));
  const wait = sharesFirst ? (g2, t, r) => t.wave > RICH_WAVES && shareWait(g2, r) : null;
  const tick = (g2, t, r) => {
    r.noInst = !!r.savingNow; const w = waitOf(r); out.pick(g2, t, w); fallsTick(t, imp); airTick(g2, t, w, strategy, out, now);
    shareTick(g2, t, r);
    if (r.savingNow && r.saveFor !== 'stocks' && Math.round(t.t) % 60 === 0 && r.all > 0) (out.rRates ||= []).push(r.all);
    if (!w.savingNow && !r.wallSave && Math.round(t.t) % 60 === 0) tendImports(g2, t, imp);
    if (now() >= hour * 3600) {
      const fresh = out.rNew.length - lastNew; lastNew = out.rNew.length;
      const row = [hour, Math.round(g2.town.coins), Math.round(r.all || 0), g2.towns.mesa.bestWave, nodesHeld(g2, 'university'), deedsHeld(g2), deedsFor(g2.towns.mesa), fresh];
      out.rLog.push(row); if (log) log(row); hour++;
    }
  };
  const mesa = g.towns.mesa;
  out.rSave = play(seed, Math.max(1, maxMinutes - now() / 60), strategy, null, { game: g, sign: short() > 0, signAt: Math.max(1, short()), goals: true, save: rs, tick, wait, until: () => !block && canFound(g, 'radium') });
  // late: the firsts are still counted while Radium Springs is played (the Convention probe, M7 top layer part 2a)
  if (!late) for (const off of offs) off();
  out.rSigned = out.rSave.signed ? { at: now() - (mesa.t - out.rSave.signed.at), deeds: out.rSave.signed.deeds, wave: out.rSave.signed.wave } : null;
  out.rImports = imp;
  if (out.rRates && out.rRates.length) { const a = out.rRates.slice().sort((x, y) => x - y); out.rPriceMin = F.coins / a[a.length >> 1]; }
  if (block || !canFound(g, 'radium')) { out.radiumFound = null; return; }
  out.radiumFound = now(); out.rHeld = out.rSave.saving === undefined ? 0 : out.rSave.until - out.rSave.saving;
  foundTown(g, 'radium');
  setHold(g, mesa, false); for (const x of Object.values(g.towns)) for (const id of Object.keys(x.foremen || {})) setForeman(x, id, true);
  // Glowrock first (part 3), as Tar Seep before the Mesa: Radium has no tower yet, so its waves wait meanwhile.
  // out.gc.won counts from getting there
  if (g.towns.glowrock) {
    g.go('glowrock');
    const gc = g.towns.glowrock, gcFrom = gc.t;
    out.gc = play(seed, OUTPOST_MINUTES, strategy, null, { game: g, until: t => t.won, sign: false, tick: out.pick });
    out.gc.won = gc.won ? out.gc.until - gcFrom : null;
  }
  g.go('radium');
  out.radiumSnap = encode(g, 0);
  const rt = g.towns.radium, from = rt.t;
  // what every town earned in the last minute, each minute from getting there
  const allAt = {};
  // While the town saves for the strip's building (r.goalSave), the helpers that spend the purse wait too, as they do
  // for a town's save (PLAN.md, rule 60): the Rocket Works' 1.5M was never saved on 5 of 6 seeds, since tending the
  // other towns, the Airfield's upgrades and the imports spent it as it came (2026-11-30 trace).
  out.radium = play(seed, playMinutes, strategy, null, { game: g, sign: false, goals: true, wait, until: convDeeds ? () => !!out.conv : null, tick: (g2, t, r) => {
    const rr = r.goalSave || r.shareSave ? Object.assign(Object.create(r), { savingNow: true, noInst: true }) : r;
    out.pick(g2, t, rr); fallsTick(t, imp);
    if (Math.round(t.t) % 60 === 0) { if (!r.goalSave) tendImports(g2, t, imp); allAt[Math.round((t.t - from) / 60)] = r.all || 0; if (trace) trace(g2, t, r); }
    airTick(g2, t, rr, strategy, out, now);
    // in Radium Springs the shares are only counted: the parking is for the town's own save (part 3c1); the shares-first
    // player still buys with the coins no save waits for (part 3c2a; a goal save, r.goalSave, waits)
    shareTick(g2, t, Object.assign(Object.create(rr), { savingNow: false, goalSave: !!r.goalSave }));
    // the long-run bot (late) also keeps every other town's lab busy once a minute, as a player with the purse of the
    // late game does (the first Convention run found 43-49 research levels left in the Gulch, the Falls and the Mesa,
    // open and cheap, since the bot researched only in the town in play): the cheapest level that can start, at most a
    // tenth of the purse, never while the strip's building saves
    if (late && !r.goalSave && Math.round(t.t) % 60 === 0) for (const x of Object.values(g2.towns)) {
      if (x === t || x.lab) continue;
      const ids = itemsOf(x).filter(id => !researchBlock(x, id) && researchCost(x, id) <= g2.shared.purse.coins * .1).sort((a, b) => researchCost(x, a) - researchCost(x, b));
      if (ids.length) startResearch(g2, x, ids[0]);
    }
    // convDeeds (the long-run bot, M7 part 2a1): sign the charter the goal strip asks for toward the Convention (its
    // real step since part 2a2, src/core/goals.js conventionStep, read through goalNow as a player reads the strip) and
    // stop at the offer. convDeeds must be the game's own count (CONVENTION.deeds): the strip asks for no other.
    const cs = convDeeds && !out.conv ? goalNow(g2, false) : null;
    // a town held at its wall elsewhere comes first on the strip ("Tap Map, Silver Falls, then upgrade its towers"), as
    // it does for a player: the late bot follows it once a minute, its WALL_UPS cheapest upgrades and Resume waves (seed
    // 3 of part 2a2's first run sat under wall:falls from Radium's first hour and never saw the Convention's step)
    if (late && cs && cs.id.startsWith('wall:') && Math.round(t.t) % 60 === 0) {
      const x = g2.towns[cs.id.slice(5)];
      for (let k = 0; x && k < WALL_UPS; k++) {
        const ups = x.towers.map(y => ({ y, c: towerCost(x, y.kind, y.level).coins })).filter(u => u.c <= g2.shared.purse.coins * .5).sort((a, b) => a.c - b.c);
        if (!ups.some(u => upgradeTower(g2, x, u.y.spot) || upgradeTower(g2, x, u.y.spot, 'a'))) break;
      }
      if (x && x.waves.hold) setHold(g2, x, false);
      (out.walls ||= []).push([Math.round(now()), x && x.id]);
    }
    // a "play:" step sends the player back to a town with a goal undone (M7 part 3b's probe: with 5x coins and Old Trails the
    // Gulch was left before its Mortar pit was used, and "Tap a Mortar pit and build a Mortar" came back at Radium): the
    // late bot follows one that asks for a tower, building it where the goal points, once a minute, as a player would
    if (late && cs && cs.id.startsWith('play:') && Math.round(t.t) % 60 === 0) {
      const x = g2.towns[cs.id.slice(5)], c = x && goalContext(g2, x);
      const goal = x && GOALS.find(q => q.town === x.id && q.kind && !g2.shared.goals.done[q.id] && (!q.ready || q.ready(c)));
      const at = goal && goal.at ? goal.at(c) : null;
      if (at && at.spot != null && buildTower(g2, x, at.spot, goal.kind)) (out.played ||= []).push([Math.round(now()), x.id, goal.id]);
    }
    // a strip step the late bot does not follow (rule 34), counted a minute at a time: M7 part 3a's probes with 5x and 11x
    // coins sat for hours under "play:gulch" (an undone Gulch goal comes before the Convention's step), and only the hourly
    // rows showed it. tools/second-life.js fails a run held over UNFOLLOWED_MAX minutes under one
    // (only a step that sends the player away: Radium's own goals are played by the bot's own rules in the town)
    if (late && cs && cs.away && Math.round(t.t) % 60 === 0 && !cs.id.startsWith('wall:') && cs.next !== 'convention') (out.unfollowed ||= {})[cs.id] = ((out.unfollowed || {})[cs.id] || 0) + 1;
    if (cs && cs.next === 'convention' && cs.charter && g2.towns[cs.charter]) {
      const x = g2.towns[cs.charter];
      // research levels still to do in every town at the offer: the era's last new things (the late probe's only new
      // things after 15 h were Radium's research levels), so 0 means the offer came after the last of them
      const left = Object.values(g2.towns).reduce((n, x) => n + itemsOf(x).reduce((m, id) => m + Math.max(0, RESEARCH_DATA[id].max - researchLevel(x, id)), 0), 0);
      const wave = x.bestWave, paid = signCharter(g2, x);
      if (!conventionOffered(g2)) throw new Error('the strip asked for a charter that did not bring the Convention: ' + x.id + ' paid ' + paid);
      // the badges the player has not earned at the offer, Pioneer left out (Juice and extras part 5: the active player
      // earns every other one by now); read after a check, since the charter that brought the offer was this step
      checkBadges(g2);
      out.conv = { at: now(), wave, paid, left, town: x.id, deeds: deedsHeld(g2), coins: Math.round(g2.shared.purse.coins), all: Math.round(r.all || 0), badgesLeft: badgesLeft(g2) };
      out.convSnap = encode(g2, 0);
    }
    if (late && now() >= hour * 3600) {
      const fresh = out.rNew.length - lastNew; lastNew = out.rNew.length;
      const pays = Object.values(g2.towns).reduce((n, x) => n + deedsFor(x), 0);
      // the strip's step as a player reads it (M7 part 2a2: seed 3 never got the Convention's charter step)
      const gl = goalNow(g2, false);
      const row = [hour, Math.round(g2.town.coins), Math.round(r.all || 0), t.bestWave, deedsHeld(g2), deedsFor(t), pays, fresh, gl ? gl.id : '-'];
      (out.rLate ||= []).push(row); if (log) log(row, true); hour++;
    }
  } });
  if (late) for (const off of offs) off();
  out.radium.allAt = allAt;
  if (sr) out.shareSum = shareSummary(g, sr);
  out.radium.w10 = out.radium.wave10 === null ? null : out.radium.wave10 - from;
}
/* A strategy's run of the Falls from the active player's game as it got there (out.fallsSnap): FALLS_STRATEGY minutes
   with goals on and the imports tended. Returns the play() record with w10 and imports. */
export const FALLS_STRATEGY = 30;
export function fallsFrom(snap, seed, strategy, minutes = FALLS_STRATEGY) {
  const g = loadGame(decode(snap).game);
  return playFalls(seed, g, strategy, minutes, null);
}
/* Once the Capital stands, a careful player also looks after the towns it is not playing (PLAN.md M4, Idle income
   grows): once a minute, in each of them (outposts aside), it buys the one level that pays back fastest, if it pays
   back within TEND_PAYBACK at today's prices or a workshop is short of its good, and costs at most half the coins on
   hand; then it hires a foreman along the chain (hireOrder) where the next level is worth buying and the hire costs at
   most half the coins. Records "town building minute" in `log`. */
export const TEND_PAYBACK = 1800;
export function tendTowns(game, here, log = []) {
  for (const t of Object.values(game.towns)) {
    if (t === here || isOutpost(t) || !t.def.buildings) continue;
    const half = () => game.shared.purse.coins * .5;
    let best = null, bp = Infinity;
    for (const id of t.def.buildings) {
      if (!unlocked(t, id) || cost(t, id) > half() || (t.level(id) && t.starved[id])) continue; // short of inputs: a level makes nothing more
      const gain = nextGain(game, t, id), p = t.level(id) && wanted(game, t, BUILDINGS[id].makes) ? 0 : gain > 0 ? cost(t, id) / gain : Infinity;
      if (p < bp) { bp = p; best = id; }
    }
    if (best && bp <= TEND_PAYBACK && build(game, t, best)) log.push(t.id + ' ' + best + ' ' + (here.t / 60).toFixed(0));
    const hire = hireOrder(t).find(id => canHire(t, id) && hireCost(t, id) <= half() && !foremanWait(game, t, id));
    if (hire && hireForeman(game, t, hire)) log.push(t.id + ' foreman ' + hire + ' ' + (here.t / 60).toFixed(0));
  }
  return log;
}
/* A careful player raises the Gulch's makers when the Ridge runs short of what they ship: for each import a Ridge
   workshop is starved of, one level of the Gulch building that makes it, or of the building that feeds that one when it
   is itself short, if the Gulch can pay. */
const TEND_BUFFER = process.env.TEND_BUFFER !== undefined ? +process.env.TEND_BUFFER : 30;
export function tendImports(game, town, imp) {
  for (const good of town.def.imports || []) {
    // a workshop that uses the good is built, or everything that opens it is: the town that makes the good gets its
    // maker, first raising what opens it (the cheapest step first), as the goal strip asks
    const coming = town.def.buildings.some(id => BUILDINGS[id].inputs[good] && (town.level(id) || missing(town, id).every(n => town.level(n.id))));
    const src = game.towns[GOODS[good].town], mk = src && src.def.buildings.find(b => BUILDINGS[b].makes === good);
    if (coming && mk && !src.level(mk)) {
      const need = missing(src, mk).filter(n => unlocked(src, n.id)).sort((a, b) => cost(src, a.id) - cost(src, b.id));
      const id = need.length ? need[0].id : unlocked(src, mk) ? mk : null;
      if (id && src.coins >= cost(src, id) && build(game, src, id)) imp.raised.push(id + ' ' + (town.t / 60).toFixed(0));
      continue;
    }
    const users = town.def.buildings.filter(id => town.level(id) && BUILDINGS[id].inputs[good]);
    // a careful player tops up before a workshop runs dry: less than TEND_BUFFER seconds of what its users take on hand
    // (2026.11.22-10: acting only once it held under 1 left seed 2's Boiler Shop at 89.6% of the time running, against
    // 90, on a path any boss stage moved by a few points)
    const need = users.reduce((n, id) => n + uses(town, id, good) * output(town, id), 0);
    if (!users.length || (town.goods[good] || 0) >= Math.max(1, TEND_BUFFER * need)) continue;
    const from = game.towns[GOODS[good].town];
    if (!from) continue;
    let id = from.def.buildings.find(b => BUILDINGS[b].makes === good);
    for (let k = 0; k < 3 && id && from.level(id) && from.starved[id]; k++) {
      const short = Object.keys(BUILDINGS[id].inputs).sort((a, b) => (from.goods[a] || 0) - (from.goods[b] || 0))[0];
      const feeder = from.def.buildings.find(b => BUILDINGS[b].makes === short);
      if (!feeder) break;
      id = feeder;
    }
    if (id && unlocked(from, id) && from.coins >= cost(from, id) && build(game, from, id)) imp.raised.push(id + ' ' + (town.t / 60).toFixed(0));
  }
}

/* The goal strip check (M2, The first 30 minutes): the careful player finishes every goal within GOAL_MINUTES of a
   new game on every seed. Returns { rows: [{ id, text, times }], misses }. */
export const GOAL_MINUTES = 40;
/* skip: towns whose goals these runs never reach (the Mesa's are checked by tools/mesa-road.js, which plays it). */
export function goalCheck(camps, later = false, skip = []) {
  const rows = GOALS.filter(x => !x.side && !!x.within === later && !skip.includes(x.town)).map(x => ({ id: x.id, text: x.text, within: x.within || GOAL_MINUTES, times: camps.map(c => c.goals[x.id] ?? null) }));
  const misses = [];
  for (const r of rows) {
    const late = r.times.map((t, i) => [t, camps[i].dc.seed]).filter(([t]) => t === null || t > r.within * 60);
    if (late.length) misses.push('goal ' + r.id + ' not done within ' + r.within + ' min on seed(s) ' + late.map(([, s]) => s).join(','));
  }
  return { rows, misses };
}

/* The Iron Ridge checks (M3, Bots for Iron Ridge and Pine Hollow) on empire runs: the active bot on every seed founds the
   Ridge at FOUND_MIN-FOUND_MAX minutes of play, wins Pine Hollow within PH_MAX minutes of getting there, clears the
   Ridge's wave 10 (the armored train) within RIDGE_W10 minutes of getting there with no breach in waves 1-3, and builds
   the Boiler Shop, which runs on Gulch bricks at least BOILER_RUN of the time, and the Locomotive Works within LOCO_MAX
   minutes of getting there, running on Gulch tools at least BOILER_RUN of the time. Every strategy's median founding time,
   Pine Hollow win and Ridge wave 10 is within 25% of the best one. Returns { rows, misses }. */
export const FOUND_MIN = 55, FOUND_MAX = 80, PH_MAX = 20, RIDGE_W10 = [7, 10], BOILER_RUN = .9, LOCO_MAX = 90;
export function empireCheck(runs) {
  const misses = [], med = a => { const b = a.filter(x => x != null).sort((x, y) => x - y); return b.length * 2 <= a.length ? null : b[Math.floor(b.length / 2)]; };
  const share = e => e.imports && e.imports.built.boilershop ? e.imports.run.boilershop / e.imports.built.boilershop : null;
  const phOf = e => e.ph ? e.game.towns.pinehollow.towers : null;
  const rows = Object.keys(STRATEGIES).map(k => {
    const rs = runs.filter(e => e.strategy === k);
    return {
      strategy: k, n: rs.length, found: med(rs.map(e => e.found)), held: med(rs.map(e => e.found === null ? null : e.held)),
      ph: med(rs.map(e => e.ph && e.ph.won)), w10: med(rs.map(e => e.ridge && e.ridge.w10)),
      boiler: med(rs.map(e => e.imports && e.imports.at.boilershop)), run: med(rs.map(share)),
      phTowers: med(rs.map(e => phOf(e) && phOf(e).length)),
      phLevel: med(rs.map(e => phOf(e) && phOf(e).reduce((a, x) => a + x.level, 0) / Math.max(1, phOf(e).length))),
    };
  });
  const m = x => x == null ? 'never' : (x / 60).toFixed(1) + ' min';
  for (const e of runs.filter(e => e.strategy === 'active')) {
    const s = e.dc.seed;
    nearWin(`seed ${s}: Iron Ridge founded at ${m(e.found)} (window ${FOUND_MIN}-${FOUND_MAX} min)`, e.found, [FOUND_MIN * 60, FOUND_MAX * 60]);
    nearWin(`seed ${s}: Iron Ridge wave 10 at ${m(e.ridge && e.ridge.w10)} (window ${RIDGE_W10.join('-')} min)`, e.ridge && e.ridge.w10, RIDGE_W10.map(x => x * 60));
    if (e.found === null || e.found < FOUND_MIN * 60 || e.found > FOUND_MAX * 60) misses.push(`seed ${s}: Iron Ridge founded at ${m(e.found)} of play (want ${FOUND_MIN}-${FOUND_MAX} min)`);
    if (!e.ph || e.ph.won === null || e.ph.won > PH_MAX * 60) misses.push(`seed ${s}: Pine Hollow won at ${m(e.ph && e.ph.won)} after getting there (want within ${PH_MAX} min)`);
    if (!e.ridge || e.ridge.w10 === null || e.ridge.w10 < RIDGE_W10[0] * 60 || e.ridge.w10 > RIDGE_W10[1] * 60) misses.push(`seed ${s}: Iron Ridge wave 10 at ${m(e.ridge && e.ridge.w10)} after getting there (want ${RIDGE_W10[0]}-${RIDGE_W10[1]} min)`);
    if (e.ridge && e.ridge.breaches.some(w => w <= 3)) misses.push(`seed ${s}: a breach in Iron Ridge's waves 1-3`);
    const b = e.imports && e.imports.built.boilershop;
    if (!b) misses.push(`seed ${s}: the Boiler Shop was never built in Iron Ridge`);
    else if (e.imports.run.boilershop / b < BOILER_RUN) misses.push(`seed ${s}: the Boiler Shop ran ${Math.round(100 * e.imports.run.boilershop / b)}% of the time (want ${Math.round(100 * BOILER_RUN)}%)`);
    const lb = e.imports && e.imports.built.loco, la = e.imports && e.imports.at.loco;
    if (!lb || la == null || la > LOCO_MAX * 60) misses.push(`seed ${s}: the Locomotive Works built at ${m(la)} after getting to Iron Ridge (want within ${LOCO_MAX} min)`);
    else if (e.imports.run.loco / lb < BOILER_RUN) misses.push(`seed ${s}: the Locomotive Works ran ${Math.round(100 * e.imports.run.loco / lb)}% of the time (want ${Math.round(100 * BOILER_RUN)}%)`);
  }
  const names = { found: 'Iron Ridge founded', ph: 'Pine Hollow won', w10: 'Ridge wave 10' };
  for (const key of ['found', 'ph', 'w10']) {
    const best = Math.min(...rows.map(x => x[key] ?? Infinity));
    for (const x of rows) nearMax(`${x.strategy}: ${names[key]} ${Math.round(100 * (x[key] / best - 1))}% behind the best (limit 25%)`, x[key] / best, STRATEGY_SLACK);
    for (const x of rows) if (x[key] === null || x[key] > best * STRATEGY_SLACK) misses.push(`${x.strategy}: ${names[key]} at ${m(x[key])}, more than 25% behind the best (${m(best)})`);
  }
  return { rows, misses };
}


/* The strategy check (CLAUDE.md, Strategies must stay close): every strategy over the seeds, the median time to
   clear waves 10 and 20, and a miss when a strategy is more than 25% slower than the best one or breaches in waves
   1-3. Returns { rows, misses }. */
/* The Capital (M4): every active seed builds it at CAP_AT minutes of play (2.5-4 h), and fills contracts after. */
export const CAP_AT = [150, 240];
export function capitalCheck(runs) {
  const misses = [];
  for (const e of runs) {
    if (e.capital == null) { misses.push('seed ' + e.dc.seed + ': the Capital was never built'); continue; }
    nearWin('seed ' + e.dc.seed + ': the Capital built at ' + (e.capital / 60).toFixed(0) + ' min (window ' + CAP_AT.join('-') + ')', e.capital, CAP_AT.map(x => x * 60));
    if (e.capital < CAP_AT[0] * 60 || e.capital > CAP_AT[1] * 60) misses.push('seed ' + e.dc.seed + ': the Capital built at ' + (e.capital / 60).toFixed(0) + ' min (want ' + CAP_AT.join('-') + ')');
    if (!e.contracts || e.contracts.filled < 1) misses.push('seed ' + e.dc.seed + ': no contract filled in ' + CAP_PLAY + ' min');
    // the Empire tree: an upgrade every TREE_GAP minutes for the active bot
    const gap = e.tree && e.tree.gap;
    if (gap == null || gap < TREE_GAP[0] * 60 || gap > TREE_GAP[1] * 60) misses.push('seed ' + e.dc.seed + ': an Empire tree upgrade every ' + (gap == null ? 'never' : (gap / 60).toFixed(1) + ' min') + ' (want ' + TREE_GAP.join('-') + ')');
  }
  return misses;
}

/* The Silver Falls checks (M5, Bots for Silver Falls and Sandy Bend) on the active empire runs (falls: true) and on the
   strategy runs of the Falls (fallsFrom, every strategy from the same arrival): every active seed founds the Falls at
   FALLS_AT minutes of play, wins Sandy Bend within SB_MAX minutes of getting there, clears the Falls' wave 10 (the
   steamer) FALLS_W10 minutes after getting there with no breach in waves 1-3, runs the Wire Mill on Gulch copper at
   least WIRE_RUN of the time and keeps the grid's share at WIRE_RUN or more on average; every strategy's median Falls
   wave 10 is within 25% of the best one; every tower kind is bought in the Falls by some strategy, and no one kind
   does the most damage in every wave there. Without a charter the Falls never opens (it needs 5 deeds, and the first
   charter pays 1), which is the "at least 2.5 times later" half of the M5 target. Returns { rows, misses }. */
/* The floor (decided 2026-11-24, PLAN.md "Silver Falls at its 6 h floor"): what it guards is that the Ridge era is
   played before a third town opens, so the Falls must come after each of ERA_FIRSTS on every seed (the Capital's rush
   and big contracts, Call to arms, the Ridge's charter, the Crossbow's and the Cannon's level-20 choice). The time floor
   stays as a backstop, 5.5 h: 6 h was set when the bots reached the Falls at 6.9-7.6 h through 1-3.5 h with nothing
   new, and the clarity fixes took that dead time out on purpose. */
export const FALLS_AT = [330, 600], SB_MAX = 20, FALLS_W10 = [7, 10], WIRE_RUN = .9;
export const ERA_FIRSTS = ['rush', 'big', 'arms', 'charter', 'fork crossbow', 'fork cannon'];
/* The Ridge-era firsts that came after the Falls (or never), for one active run. */
export const eraMissing = e => e.fallsFound == null ? [] : ERA_FIRSTS.filter(k => !e.era || e.era[k] == null || e.era[k] > e.fallsFound);
export function fallsCheck(actives, strat) {
  const misses = [], m = x => x == null ? 'never' : (x / 60).toFixed(1) + ' min';
  const med = a => { const b = a.filter(x => x != null).sort((x, y) => x - y); return b.length * 2 <= a.length ? null : b[Math.floor(b.length / 2)]; };
  for (const e of actives) {
    const s = e.dc.seed, f = e.falls, im = f && f.imports;
    nearWin(`seed ${s}: Silver Falls founded at ${e.fallsFound == null ? 'never' : (e.fallsFound / 3600).toFixed(2) + ' h'} (window ${FALLS_AT[0] / 60}-${FALLS_AT[1] / 60} h)`, e.fallsFound, FALLS_AT.map(x => x * 60));
    if (f) nearWin(`seed ${s}: Silver Falls wave 10 at ${m(f.w10)} (window ${FALLS_W10.join('-')} min)`, f.w10, FALLS_W10.map(x => x * 60));
    if (e.fallsFound == null || e.fallsFound < FALLS_AT[0] * 60 || e.fallsFound > FALLS_AT[1] * 60) misses.push(`seed ${s}: Silver Falls founded at ${e.fallsFound == null ? 'never' : (e.fallsFound / 3600).toFixed(2) + ' h'} of play (want ${FALLS_AT[0] / 60}-${FALLS_AT[1] / 60} h)`);
    const late = eraMissing(e);
    if (late.length) misses.push(`seed ${s}: Silver Falls opened before ${late.join(', ')} (want every Ridge-era first before it)`);
    else if (e.fallsFound != null) {
      const last = ERA_FIRSTS.reduce((a, k) => e.era[k] > e.era[a] ? k : a);
      console.log(`seed ${s}: last Ridge-era first ${last} at ${(e.era[last] / 3600).toFixed(2)} h, ${Math.round((e.fallsFound - e.era[last]) / 60)} min before Silver Falls`);
    }
    if (!e.sb || e.sb.won == null || e.sb.won > SB_MAX * 60) misses.push(`seed ${s}: Sandy Bend won at ${m(e.sb && e.sb.won)} after getting there (want within ${SB_MAX} min)`);
    if (!f) continue;
    if (f.w10 == null || f.w10 < FALLS_W10[0] * 60 || f.w10 > FALLS_W10[1] * 60) misses.push(`seed ${s}: Silver Falls wave 10 at ${m(f.w10)} after getting there (want ${FALLS_W10.join('-')} min)`);
    if (f.breaches.some(w => w <= 3)) misses.push(`seed ${s}: a breach in Silver Falls' waves 1-3`);
    const b = im.built.wiremill;
    if (!b) misses.push(`seed ${s}: the Wire Mill was never built in Silver Falls`);
    else if (im.run.wiremill / b < WIRE_RUN) misses.push(`seed ${s}: the Wire Mill ran on Gulch copper ${Math.round(100 * im.run.wiremill / b)}% of the time (want ${Math.round(100 * WIRE_RUN)}%)`);
    if (!im.gridN || im.grid / im.gridN < WIRE_RUN) misses.push(`seed ${s}: the grid gave ${im.gridN ? Math.round(100 * im.grid / im.gridN) : 0}% of the power on average (want ${Math.round(100 * WIRE_RUN)}%)`);
  }
  const rows = Object.keys(STRATEGIES).map(k => {
    const rs = strat.filter(x => x.strategy === k).map(x => x.r), dealt = {}, bought = {};
    for (const r of rs) { for (const [a, n] of Object.entries(r.dealt)) dealt[a] = (dealt[a] || 0) + n; for (const [a, n] of Object.entries(r.bought)) bought[a] = (bought[a] || 0) + n; }
    return { strategy: k, n: rs.length, w10: med(rs.map(r => r.w10)), early: rs.filter(r => r.breaches.some(w => w <= 3)).length, wave: med(rs.map(r => r.final.best)), dealt, bought, runs: rs };
  });
  const best = Math.min(...rows.map(x => x.w10 ?? Infinity));
  for (const x of rows) nearMax(`${x.strategy}: Silver Falls wave 10 ${Math.round(100 * (x.w10 / best - 1))}% behind the best (limit 25%)`, x.w10 / best, STRATEGY_SLACK);
  for (const x of rows) if (x.w10 === null || x.w10 > best * STRATEGY_SLACK) misses.push(`${x.strategy}: Silver Falls wave 10 at ${m(x.w10)}, more than 25% behind the best (${m(best)})`);
  for (const x of rows) if (x.early) misses.push(`${x.strategy}: a breach in Silver Falls' waves 1-3 on ${x.early} seed(s)`);
  const kinds = Object.keys(TOWERS).filter(k => TOWERS[k].goods.falls);
  for (const k of kinds) if (!rows.some(x => x.bought[k])) misses.push(`Silver Falls: no strategy ever builds a ${TOWERS[k].name || k}`);
  const tops = new Set(rows.flatMap(x => x.runs.flatMap(r => r.top.filter(([, , n]) => n > 1).map(([, k]) => k))));
  if (tops.size === 1) misses.push(`Silver Falls: ${[...tops][0]} does the most damage in every wave`);
  return { rows, misses, tops: [...tops] };
}

export const STRATEGY_MINUTES = 40, STRATEGY_SLACK = 1.25;
export function strategies(seeds = SEEDS) {
  const med = a => { const b = a.filter(x => x != null).sort((x, y) => x - y); return b.length * 2 <= a.length ? null : b[Math.floor(b.length / 2)]; };
  const rows = Object.keys(STRATEGIES).map(k => {
    const camps = []; for (let s = 1; s <= seeds; s++) camps.push(campaign(s, k, STRATEGY_MINUTES));
    const runs = camps.map(c => c.gulch).filter(Boolean), dcs = camps.map(c => c.dc);
    const dealt = {}, bought = {};
    for (const r of runs) { for (const [a, n] of Object.entries(r.dealt)) dealt[a] = (dealt[a] || 0) + n; for (const [a, n] of Object.entries(r.bought)) bought[a] = (bought[a] || 0) + n; }
    return { strategy: k, runs, won: med(dcs.map(r => r.won)), dcEarly: dcs.filter(r => r.breaches.some(w => w <= 3)).length, dcBought: dcs.reduce((a, r) => a + (r.bought.crossbow || 0), 0) / seeds, dcLevel: med(dcs.map(r => r.final.towers.reduce((a, x) => a + parseInt(x.replace(/\D+/g, ''), 10), 0) / Math.max(1, r.final.towers.length))), wave10: med(runs.map(r => r.wave10)), wave20: med(runs.map(r => r.wave20)), coins30: med(runs.map(r => r.life[30] && r.life[30][1])), early: runs.filter(r => r.breaches.some(w => w <= 3)).length, firstBreach: runs.map(r => r.breaches[0] ?? null), dealt, bought };
  });
  const misses = [];
  for (const key of ['won', 'wave10', 'wave20']) {
    const best = Math.min(...rows.map(x => x[key] ?? Infinity));
    for (const x of rows) nearMax(`${x.strategy}: ${key} ${Math.round(100 * (x[key] / best - 1))}% behind the best (limit 25%)`, x[key] / best, STRATEGY_SLACK);
    for (const x of rows) if (x[key] === null || x[key] > best * STRATEGY_SLACK) misses.push(`${x.strategy}: ${key === 'won' ? 'Dry Creek won' : key === 'wave10' ? 'wave 10' : 'wave 20'} at ${x[key] === null ? 'never' : (x[key] / 60).toFixed(1) + ' min'}, more than 25% behind the best (${(best / 60).toFixed(1)} min)`);
  }
  for (const x of rows) if (x.early) misses.push(`${x.strategy}: a breach in waves 1-3 on ${x.early} seed(s)`);
  for (const x of rows) if (x.dcEarly) misses.push(`${x.strategy}: a breach in Dry Creek's waves 1-3 on ${x.dcEarly} seed(s)`);
  return { rows, misses };
}

/* The second fork (M6a, owner idea 2026-11-20): each side is the best buy somewhere. In the Ridge and the Falls as the
   active player has them at the end, a level-19 tower of each kind with a fork is put on every free pad (or in place of
   the tower there) in turn, and the careful player's pick (options, by worth) is counted per side. A side that wins
   no pad is a miss. Also prints the forks the bots took on the way. Each finish (a level-5 path with a fork, 4 per
   kind) must also be the best pick on some pad over all the runs (owner, 2026-11-22, the Crossbow's fork: "each of the
   4 Crossbow finishes is the best buy in some bot run"). */
export const FORK_CLOSE = 2;
/* One town and kind: on every pad that fits it, a level-19 tower of each path in turn, and the side the active player's
   own guess picks for it. Adds each finish's wins to `finish` and returns the pads won by each side. Shared by forkCheck
   (the Ridge and the Falls) and tools/radium-road.js (the Mesa's Tesla Coil, 2026.12.03-4: no Tesla Coil stands in the
   Ridge or the Falls, so its fork had no release gate). */
export function forkJudge(t, kind, finish = {}) {
  const won = Object.fromEntries(Object.keys(FORKS[kind]).map(k => [k, 0])), keep = t.towers;
  try {
    for (let i = 0; i < t.def.board.spots.length; i++) {
      if (!fitsSpot(t, i, kind)) continue;
      for (const path of Object.keys(PATHS[kind])) {
        t.towers = keep.filter(x => x.spot !== i).concat([{ spot: i, kind, level: FORK_LEVEL - 1, path, fork: null, cd: 0, spent: 0, pulses: 0 }]);
        // judged with the active player's own guess in that town (standFor), since these are its towns
        const o = options(t, standFor(STRATEGIES.active, t)).filter(o => o.up && o.spot === i).sort((a, b) => b.value - a.value)[0];
        if (o) { won[o.path]++; const f = kind + ' ' + PATHS[kind][path].name + ' + ' + FORKS[kind][o.path].name; finish[f] = (finish[f] || 0) + 1; }
      }
    }
  } finally { t.towers = keep; }
  return won;
}
export function forkCheck(actives) {
  const rows = [], misses = [], finish = {};
  for (const e of actives) for (const id of ['ridge', 'falls']) {
    const t = e.game && e.game.towns[id];
    if (!t) continue;
    for (const kind of Object.keys(FORKS)) {
      if (!towerOpen(t, kind)) continue;
      const won = forkJudge(t, kind, finish);
      rows.push({ seed: e.dc.seed, town: id, kind, won, took: (e.falls && e.falls.forks) || {} });
      for (const [k, n] of Object.entries(won)) if (!n) misses.push(`seed ${e.dc.seed}: ${FORKS[kind][k].name} is the best pick on no pad in ${id}`);
      // a side best on only a pad or two is a close line (2026.11.27-9: seed 4's Ridge had Blizzard on 2 of 36 pads for
      // releases with no line, and the next change to the Frost guess tipped it to none)
      for (const [k, n] of Object.entries(won)) if (n > 0 && n <= FORK_CLOSE) CLOSE.push(`seed ${e.dc.seed}: ${FORKS[kind][k].name} is the best pick on ${n} pad${n === 1 ? '' : 's'} in ${id}`);
    }
  }
  for (const kind of Object.keys(FORKS)) for (const p of Object.values(PATHS[kind])) for (const k of Object.values(FORKS[kind])) {
    const f = kind + ' ' + p.name + ' + ' + k.name;
    if (!finish[f] && actives.some(e => ['ridge', 'falls'].some(id => e.game && e.game.towns[id] && towerOpen(e.game.towns[id], kind)))) misses.push(`${p.name} with ${k.name} is the best pick on no pad in any run`);
  }
  return { rows, misses, finish };
}
/* Tower balance (M2, fresh-eyes issue 2): no kind does more than SHARE_MAX of the damage for any strategy, and every
   kind does the most damage in some wave for at least one strategy. Returns the misses. `where` names the town for a
   run of another town (Silver Falls, since M5); lead: false leaves out the second check there (fallsCheck has its own:
   no one kind leads every wave). */
export const SHARE_MAX = .36; // "about 35%"
/* Gate margins (roadmap review, 2026-11-20): a gate within MARGIN of its limit prints a "close" line with the run's
   result, so the next change that tips it is expected, not a surprise (the economy Cannon sat at 35.4% against 36% for
   weeks before the new pads tipped it; idle seed 6 passed by 10%, then failed). */
export const MARGIN = .05, CLOSE = [];
export const nearMax = (what, v, max) => { if (v != null && Number.isFinite(v) && v <= max && v > max * (1 - MARGIN)) CLOSE.push(what); };
export const nearMin = (what, v, min) => { if (v != null && Number.isFinite(v) && v >= min && v < min * (1 + MARGIN)) CLOSE.push(what); };
export const nearWin = (what, v, [lo, hi]) => { nearMin(what, v, lo); nearMax(what, v, hi); };
export const printClose = () => { if (CLOSE.length) console.log([...new Set(CLOSE)].map(x => 'close ' + x).join(String.fromCharCode(10))); };
export function towerBalance(rows, where = '', lead = true) {
  const misses = [], led = new Set();
  for (const x of rows) {
    const tot = Object.values(x.dealt).reduce((a, b) => a + b, 0) || 1;
    for (const [k, n] of Object.entries(x.dealt)) nearMax(`${where ? where + ', ' : ''}${x.strategy}: ${k} does ${(100 * n / tot).toFixed(1)}% of the damage (limit ${Math.round(100 * SHARE_MAX)}%)`, n / tot, SHARE_MAX);
    for (const [k, n] of Object.entries(x.dealt)) if (n / tot > SHARE_MAX) misses.push(`${where ? where + ', ' : ''}${x.strategy}: ${k} does ${Math.round(100 * n / tot)}% of the damage (want at most ${Math.round(100 * SHARE_MAX)}%)`);
    for (const r of x.runs) for (const [, k, n] of r.top) if (n > 1) led.add(k);
  }
  if (lead) for (const k of GULCH_KINDS()) if (!led.has(k)) misses.push(`${k} never does the most damage in a wave, for any strategy`);
  return misses;
}
/* Late damage shares (M6a, found with the Still late box): the share gate above counts only a town's first hour.
   lateShares adds up, over the active seeds, what each kind did after it (r.late: the Ridge's plays after its first
   hour, through the Capital and the save for the Falls, and the Falls after its own first hour) and holds it to the same
   SHARE_MAX, with a close line. Before the Still's poison ate armor, the Frost Lens did 38-44% of the active bot's late
   Falls damage. Returns { rows: [{ town, dealt }], misses }. */
/* Call to arms (M6a): the active bots call the workers out when a boss is on the road, once the War Office's Armory
   is bought. It must help without replacing towers: every seed that opens it calls it, and the militia does at most
   ARMS_SHARE_MAX of a town's damage after its first hour (the towers do the rest). A town can never hold with the
   militia alone (test/arms.test.js). Returns { rows, misses }. */
/* Town orders (M6a, Market depth part 2): the careful player takes an order in every town that has none running, the
   one that pays the most a minute of its time, but only one it can fill with room to spare: its spare output of the
   good over the order's time at least ORDER_ROOM times the ask. game.botOrders counts what came of them. */
export const ORDER_ROOM = 1.2;
export const STUCK = 3; // a contract running this many times its ask is switched (clarity fix 3b part 3a)
export const RUSH_ROOM = 1.2; // the same room for a rush contract at the Capital (clarity fix 3b part 3a)
export function tendOrders(g) {
  if (!g.botOrders) {
    const b = g.botOrders = { took: 0, filled: 0, missed: 0, rush: 0, coins: 0, top: {} };
    g.bus.on('order:take', () => b.took++);
    g.bus.on('order:done', e => { b.filled++; b.coins += e.coins; if (e.rush) b.rush++; b.top[e.town] = Math.max(b.top[e.town] || 0, e.rep); });
    g.bus.on('order:miss', () => b.missed++);
  }
  for (const t of Object.values(g.towns)) {
    const st = ordersOf(g, t);
    if (!st || st.active || !st.offers.length) continue;
    const ok = st.offers.filter(o => spareRate(g, t, o.good) * o.time >= ORDER_ROOM * o.need).sort((a, b) => b.coins / b.time - a.coins / a.time);
    if (ok.length) takeOrder(g, t, ok[0].id);
  }
}
/* Every active seed that reaches the late game fills at least ORDERS_MIN orders, misses at most ORDERS_MISS of those it
   takes, and some town reaches the reputation for rush orders. */
export const ORDERS_MIN = 5, ORDERS_MISS = .25;
export function ordersCheck(actives) {
  const rows = [], misses = [];
  for (const e of actives) {
    const b = e.game.botOrders || { took: 0, filled: 0, missed: 0, rush: 0, coins: 0, top: {} }, seed = e.dc.seed;
    const top = Math.max(0, ...Object.values(b.top)), missShare = b.took ? b.missed / b.took : 0;
    rows.push({ seed, ...b, topRep: top, earned: e.game.earned });
    if (!ORDERS_BOT) continue;
    if (b.filled < ORDERS_MIN) misses.push(`seed ${seed}: ${b.filled} orders filled (want at least ${ORDERS_MIN})`);
    nearMax(`seed ${seed}: ${Math.round(100 * missShare)}% of the orders taken were missed (limit ${Math.round(100 * ORDERS_MISS)}%)`, missShare, ORDERS_MISS);
    if (missShare > ORDERS_MISS) misses.push(`seed ${seed}: ${b.missed} of ${b.took} orders missed (want at most ${Math.round(100 * ORDERS_MISS)}%)`);
    if (top < ORDERS.rushAt) misses.push(`seed ${seed}: no town reached reputation ${ORDERS.rushAt} (best ${top})`);
  }
  return { rows, misses };
}
export const ARMS_SHARE_MAX = .12;
export function armsCheck(actives) {
  const towns = { ridge: e => [e.ridge, e.capSave, e.fSave], falls: e => [e.falls] }, rows = [], misses = [];
  for (const e of actives) {
    const g = e.game, row = { seed: e.dc.seed, open: armsOpen(g), towns: {} };
    for (const [id, recs] of Object.entries(towns)) {
      const rs = recs(e).filter(Boolean), mil = ((g.armsDealt || {})[id] || {}).militia || 0;
      const tw = rs.reduce((a, r) => a + Object.values(r.late || {}).reduce((x, y) => x + y, 0), 0);
      const a = rs.reduce((o, r) => ({ calls: o.calls + ((r.arms && r.arms.calls) || 0), won: o.won + ((r.arms && r.arms.won) || 0), lost: o.lost + ((r.arms && r.arms.lost) || 0) }), { calls: 0, won: 0, lost: 0 });
      const share = mil + tw > 0 ? mil / (mil + tw) : 0;
      row.towns[id] = { ...a, share };
      nearMax(`seed ${row.seed}, ${id}: the militia does ${(100 * share).toFixed(1)}% of the late damage (limit ${Math.round(100 * ARMS_SHARE_MAX)}%)`, share, ARMS_SHARE_MAX);
      if (share > ARMS_SHARE_MAX) misses.push(`seed ${row.seed}, ${id}: the militia does ${Math.round(100 * share)}% of the late damage (want at most ${Math.round(100 * ARMS_SHARE_MAX)}%)`);
    }
    if (ARMS_BOT && row.open && !Object.values(row.towns).some(x => x.calls > 0)) misses.push(`seed ${row.seed}: Call to arms is open but the bot never called it at a boss`);
    rows.push(row);
  }
  return { rows, misses };
}
export function lateShares(actives) {
  const towns = { 'Iron Ridge': e => [e.ridge, e.capSave, e.fSave], 'Silver Falls': e => [e.falls] }, rows = [], misses = [];
  for (const [town, recs] of Object.entries(towns)) {
    const dealt = {};
    for (const e of actives) for (const r of recs(e)) for (const [k, n] of Object.entries((r && r.late) || {})) dealt[k] = (dealt[k] || 0) + n;
    const tot = Object.values(dealt).reduce((a, b) => a + b, 0);
    rows.push({ town, dealt });
    if (!tot) { misses.push(town + ': no damage after its first hour'); continue; }
    for (const [k, n] of Object.entries(dealt)) {
      nearMax(`${town} after its first hour: ${k} does ${(100 * n / tot).toFixed(1)}% of the damage (limit ${Math.round(100 * SHARE_MAX)}%)`, n / tot, SHARE_MAX);
      if (n / tot > SHARE_MAX) misses.push(`${town} after its first hour: ${k} does ${Math.round(100 * n / tot)}% of the damage (want at most ${Math.round(100 * SHARE_MAX)}%)`);
    }
  }
  return { rows, misses };
}
/* The charter's payoff (M2, fresh-eyes issue 3): a signed town gets back to its old best wave in REGAIN_MAX of the
   first climb or less (the median over the seeds; no seed over REGAIN_SEED), and something new opens between minute
   NEW_FROM and the first charter offer. */
export const REGAIN_MAX = .5, REGAIN_SEED = .67, NEW_FROM = 23;
export function charterPayoff(runs) {
  const misses = [], shares = [];
  for (const r of runs) {
    if (!r.signed) { misses.push(`seed ${r.seed}: the charter was never signed`); continue; }
    if (r.regain === null) { misses.push(`seed ${r.seed}: never got back to wave ${r.signed.wave} after the charter`); continue; }
    const k = r.regain / r.reach[r.signed.wave]; shares.push(k);
    if (k > REGAIN_SEED) misses.push(`seed ${r.seed}: back to wave ${r.signed.wave} in ${Math.round(100 * k)}% of the first climb (want at most ${Math.round(100 * REGAIN_SEED)}%)`);
    const late = r.news.filter(t => t >= NEW_FROM * 60 && (r.offer === null || t <= r.offer));
    if (!late.length) misses.push(`seed ${r.seed}: nothing new opens between minute ${NEW_FROM} and the charter offer`);
  }
  const med = shares.sort((a, b) => a - b)[Math.floor(shares.length / 2)];
  if (med > REGAIN_MAX) misses.push(`the median regain is ${Math.round(100 * med)}% of the first climb (want at most ${Math.round(100 * REGAIN_MAX)}%)`);
  return misses;
}

/* The variety check (M1 target): kinds never bought in the first hour, and whether one kind topped every wave. Only the
   kinds Copper Gulch builds count, since the first hour is played there (the Tesla Coil is Thunder Mesa's own; its
   variety is gated by tools/mesa-road.js). */
export const GULCH_KINDS = () => Object.keys(TOWERS).filter(k => TOWERS[k].goods.gulch);
export function variety(runs) {
  const kinds = GULCH_KINDS(), never = kinds.filter(k => runs.every(r => r.firstBuy[k] === undefined));
  const mixed = runs.flatMap(r => r.top.filter(([, , n]) => n > 1));
  const tops = new Set(mixed.map(([, k]) => k));
  return { never, oneKind: mixed.length > 0 && tops.size === 1 ? [...tops][0] : null, tops: [...tops] };
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/balance.js')) {
  const misses = [], runs = [];
  const m = x => x === null ? 'never' : (x / 60).toFixed(1) + ' min';
  console.log('Dry Creek Outpost: seed | first tower | won | waves called early | breaches (waves) | Crossbows bought | camp levels');
  const camps = [];
  for (let s = 1; s <= SEEDS; s++) {
    const c = campaign(s); camps.push(c); const d = c.dc;
    console.log(`${s} | ${d.firstTower === null ? 'never' : Math.round(d.firstTower) + ' s'} | ${m(d.won)} | ${d.calls} | ${d.breaches.join(',') || 'none'} | ${d.bought.crossbow || 0} | ${Object.entries(d.final.buildings).map(([k, n]) => k + ' ' + n).join(', ')}`);
    if (d.firstTower === null || d.firstTower > 60) misses.push(`seed ${s}: Dry Creek's first tower at ${d.firstTower} s (want under 60)`);
    if (d.won === null || d.won < 8 * 60 || d.won > 12 * 60) misses.push(`seed ${s}: Dry Creek won at ${m(d.won)} (want 8-12 min)`);
    if (d.breaches.some(w => w <= 3)) misses.push(`seed ${s}: a breach in Dry Creek's waves 1-3`);
    if (!c.gulch) misses.push(`seed ${s}: Copper Gulch never opened`);
  }
  console.log('Copper Gulch, from when it opens, with Dry Creek running: seed | first tower | wave 10 | waves called early by wave 10 | breaches (waves) | wave at 10/20/30/40/60 min | lifetime coins (from Dry Creek) | Dry Creek after (breaches, coins)');
  for (const c of camps) {
    if (!c.gulch) continue;
    const r = c.gulch, s = c.dc.seed; runs.push(r);
    const w10 = r.wave10 === null ? 'never' : (r.wave10 / 60).toFixed(1) + ' min';
    console.log(`${s} | ${r.firstTower === null ? 'never' : Math.round(r.firstTower) + ' s'} | ${w10} | ${r.calls10 ?? r.calls} | ${r.breaches.join(',') || 'none'} | ${[10, 20, 30, 40, 60].map(m => r.waveAt[m] ?? '-').join('/')} | ${r.final.lifetime} (${Math.round(c.game.towns.gulch.fromOutposts)}) | ${r.outpost.breaches}, ${r.outpost.coins}`);
    if (r.firstTower === null || r.firstTower > 60) misses.push(`seed ${s}: first tower at ${r.firstTower} s (want under 60)`);
    if (r.wave10 === null || r.wave10 < 7 * 60 || r.wave10 > 9 * 60) misses.push(`seed ${s}: wave 10 at ${w10} (want 7-9 min)`);
    if (r.breaches.some(w => w <= 3)) misses.push(`seed ${s}: a breach in waves 1-3`);
    if (r.offer === null || r.offer < 35 * 60 || r.offer > 45 * 60) misses.push(`seed ${s}: the first charter offered at ${r.offer === null ? 'never' : (r.offer / 60).toFixed(1) + ' min'} (want 35-45 min)`);
  }
  const gc = goalCheck(camps);
  console.log('goals (minutes from a new game, per seed):');
  for (const r of gc.rows) console.log('  ' + r.id + ' | ' + r.times.map(t => t === null ? 'never' : (t / 60).toFixed(1)).join(' '));
  misses.push(...gc.misses);
  const emp = [];
  for (const k of Object.keys(STRATEGIES)) for (let s = 1; s <= (k === 'active' ? SEEDS : RIDGE_SEEDS); s++) { const e = empire(s, k, { capital: k === 'active', falls: k === 'active' }); e.strategy = k; emp.push(e); }
  const actives = emp.filter(e => e.strategy === 'active'), lg = goalCheck(actives, true, ['mesa', 'tarseep', 'radium', 'glowrock']);
  for (const r of lg.rows) console.log('  ' + r.id + ' | ' + r.times.map(t => t === null ? 'never' : (t / 60).toFixed(1)).join(' '));
  misses.push(...lg.misses);
  const mm = x => x == null ? 'never' : (x / 60).toFixed(1) + ' min';
  console.log('Iron Ridge (active): seed | charter signed | Ridge founded (play time) | waves held to save | Pine Hollow won (from getting there), breaches, towers | Ridge wave 10 (from getting there), breaches | Ridge wave at the end | Boiler Shop built, share of time running | Locomotive Works built, running | Gulch levels raised for the Ridge');
  for (const e of actives) {
    const ph = e.game.towns.pinehollow, rt = e.game.towns.ridge, im = e.imports;
    console.log(`${e.dc.seed} | ${e.gulch && e.gulch.signed ? mm(e.gulch.signed.at + e.dc.won) : 'no'} | ${mm(e.found)} | ${mm(e.held)} | ${mm(e.ph && e.ph.won)}, ${e.ph ? e.ph.breaches.join(',') || 'none' : '-'}, ${ph ? ph.towers.map(x => x.kind + x.level).join(' ') : '-'} | ${mm(e.ridge && e.ridge.w10)}, ${e.ridge ? e.ridge.breaches.join(',') || 'none' : '-'} | ${rt ? rt.wave : '-'} | ${im ? mm(im.at.boilershop) + ', ' + (im.built.boilershop ? Math.round(100 * im.run.boilershop / im.built.boilershop) + '% (short of its own goods ' + Math.round(100 * (im.short.boilershop || 0) / im.built.boilershop) + '%)' : '-') : '-'} | ${im ? mm(im.at.loco) + ', ' + (im.built.loco ? Math.round(100 * im.run.loco / im.built.loco) + '%' : '-') : '-'} | ${im ? im.raised.join(', ') || 'none' : '-'}`);
  }
  console.log('The Capital (active): seed | Ridge best wave when built | built (play time) | waves held to save | contracts filled in ' + CAP_PLAY + ' min | Influence | goods asked');
  for (const e of actives) console.log(`${e.dc.seed} | ${e.game.towns.ridge ? e.game.towns.ridge.bestWave : '-'} | ${e.capital == null ? 'never' : (e.capital / 3600).toFixed(2) + ' h'} | ${mm(e.capHeld)} | ${e.contracts ? e.contracts.filled : '-'} | ${e.contracts ? e.contracts.influence : '-'} | ${e.contracts ? Object.entries(e.contracts.took).map(([k, n]) => k + ' ' + n).join(', ') : '-'}`);
  console.log('The Empire tree (active, ' + CAP_PLAY + ' min after the Capital): seed | institutions founded (minute) | upgrades bought | minutes per upgrade | upgrades (minute)');
  for (const e of actives) if (e.tree) console.log(`${e.dc.seed} | ${e.tree.founded.map(([k, t]) => k + ' ' + (t / 60).toFixed(0)).join(', ')} | ${e.tree.nodes.length} | ${e.tree.gap == null ? '-' : (e.tree.gap / 60).toFixed(1)} | ${e.tree.nodes.map(([k, t]) => k + ' ' + (t / 60).toFixed(0)).join(', ')}`);
  misses.push(...capitalCheck(actives));
  const ec = empireCheck(emp);
  console.log(`Iron Ridge by strategy (median; active over ${SEEDS} seeds, the others over ${RIDGE_SEEDS}): strategy | Ridge founded | waves held | Pine Hollow won | its towers, their level | Ridge wave 10 | Boiler Shop built | running`);
  for (const x of ec.rows) console.log(`  ${x.strategy} | ${mm(x.found)} | ${mm(x.held)} | ${mm(x.ph)} | ${x.phTowers ?? '-'}, ${x.phLevel == null ? '-' : x.phLevel.toFixed(1)} | ${mm(x.w10)} | ${mm(x.boiler)} | ${x.run == null ? '-' : Math.round(100 * x.run) + '%'}`);
  misses.push(...ec.misses);
  console.log('Silver Falls (active): seed | Ridge charter signed (play time), deeds, at wave | Falls founded (play time) | waves held to save | Sandy Bend won (from getting there), breaches | Falls wave 10 (from getting there), breaches | Falls best wave after ' + FALLS_PLAY + ' min | workshops built (minute) | Wire Mill on Gulch copper | grid share | levels raised elsewhere');
  const fstrat = [];
  for (const e of actives) {
    const f = e.falls, im = f && f.imports, cut = e.game.stats.steps; // the play time at the end, to turn the Ridge clock into play time
    console.log(`${e.dc.seed} | ${e.fSigned ? 'wave ' + e.fSigned.wave + ', ' + e.fSigned.deeds + ' deeds' : 'no'} | ${e.fallsFound == null ? 'never' : (e.fallsFound / 3600).toFixed(2) + ' h'} | ${mm(e.fHeld)} | ${mm(e.sb && e.sb.won)}, ${e.sb ? e.sb.breaches.join(',') || 'none' : '-'} | ${mm(f && f.w10)}, ${f ? f.breaches.filter(w => w <= 10).join(',') || 'none' : '-'} | ${f ? f.final.best : '-'} | ${im ? Object.entries(im.at).map(([k, t]) => k + ' ' + (t / 60).toFixed(0)).join(', ') : '-'} | ${im && im.built.wiremill ? Math.round(100 * im.run.wiremill / im.built.wiremill) + '%' : '-'} | ${im && im.gridN ? Math.round(100 * im.grid / im.gridN) + '%' : '-'} | ${im ? im.raised.join(', ') || 'none' : '-'}`);
    if (e.fallsSnap && e.dc.seed <= EMPIRE_SEEDS) for (const k of Object.keys(STRATEGIES)) fstrat.push({ strategy: k, seed: e.dc.seed, r: fallsFrom(e.fallsSnap, e.dc.seed, k) });
  }
  const fc = fallsCheck(actives, fstrat);
  console.log(`Silver Falls by strategy (median over ${EMPIRE_SEEDS} seeds, ${FALLS_STRATEGY} min from the active player's arrival): strategy | wave 10 | best wave | buys by kind | damage by kind`);
  for (const x of fc.rows) { const tot = Object.values(x.dealt).reduce((a, b) => a + b, 0) || 1; console.log(`  ${x.strategy} | ${mm(x.w10)} | ${x.wave ?? '-'} | ${Object.entries(x.bought).map(([k, n]) => k + ' ' + n).join(', ')} | ${Object.entries(x.dealt).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + Math.round(100 * n / tot) + '%').join(', ')}`); }
  console.log('Silver Falls wave leaders: ' + fc.tops.join(', '));
  const fk = forkCheck(actives);
  console.log('second fork (active, at the end): seed | town | tower | pads where each side is the best pick (a level-19 tower of each path) | forks the bots took in the Ridge and the Falls');
  for (const x of fk.rows) console.log(`  ${x.seed} | ${x.town} | ${x.kind} | ${Object.entries(x.won).map(([k, n]) => FORKS[x.kind][k].name + ' ' + n).join(', ')}`);
  console.log('  finishes (pads won over every run): ' + Object.entries(fk.finish).map(([f, n]) => f + ' ' + n).join(', '));
  const took = {}; for (const e of actives) for (const r of [e.ridge, e.capSave, e.fSave, e.falls]) for (const [k, n] of Object.entries((r && r.forks) || {})) took[k] = (took[k] || 0) + n;
  console.log('  forks taken by the active bots: ' + (Object.entries(took).map(([k, n]) => k + ' ' + n).join(', ') || 'none'));
  misses.push(...fk.misses);
  misses.push(...fc.misses, ...towerBalance(fc.rows, 'Silver Falls', false));
  const ls = lateShares(actives);
  console.log('late damage (active, every seed, after the first hour of each town): ' + ls.rows.map(x => { const tot = Object.values(x.dealt).reduce((a, b) => a + b, 0) || 1; return x.town + ' ' + Object.entries(x.dealt).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + Math.round(100 * n / tot) + '%').join(', '); }).join(' | '));
  misses.push(...ls.misses);
  const ac = armsCheck(actives);
  console.log('Call to arms (active, at boss waves): seed | open at the end | per town: calls, boss waves won and lost with it, militia share of the late damage');
  for (const x of ac.rows) console.log(`  ${x.seed} | ${x.open ? 'open' : 'not open'} | ` + Object.entries(x.towns).map(([k, v]) => `${k} ${v.calls} calls, ${v.won} won, ${v.lost} lost, ${(100 * v.share).toFixed(1)}%`).join(' | '));
  misses.push(...ac.misses);
  const oc = ordersCheck(actives);
  console.log('Town orders (active): seed | taken | filled (rush) | missed | coins from orders | share of all coins | best reputation');
  for (const x of oc.rows) console.log(`  ${x.seed} | ${x.took} | ${x.filled} (${x.rush}) | ${x.missed} | ${Math.round(x.coins / 1000)}K | ${(100 * x.coins / (x.earned || 1)).toFixed(1)}% | ${x.topRep}`);
  misses.push(...oc.misses);
  console.log('charter (offered, signed at best wave and coins, deeds, back to that wave after): ' + runs.map(r => 'seed ' + r.seed + ' ' + m(r.offer) + (r.signed ? ', signed ' + m(r.signed.at) + ' at wave ' + r.signed.wave + ' and ' + Math.round(r.signed.coins / 1000) + 'K for ' + r.signed.deeds + ', back in ' + m(r.regain) + (r.regain !== null ? ' (' + Math.round(100 * r.regain / r.reach[r.signed.wave]) + '% of the first climb)' : '') : ', not signed')).join(' | '));
  console.log('research levels (first started at): ' + runs.map(r => 'seed ' + r.seed + ' ' + (r.firstResearch === null ? 'never' : (r.firstResearch / 60).toFixed(1) + ' min') + ' ' + Object.entries(r.research).map(([k, n]) => k + ' ' + n).join(', ')).join(' | '));
  console.log('foremen hired (building, minute): ' + runs.map(r => 'seed ' + r.seed + ' ' + (r.foremen.join(', ') || 'none')).join(' | '));
  console.log('towers bought (first minute bought, in the first hour):');
  for (const r of runs) console.log(`  seed ${r.seed}: ` + Object.keys(TOWERS).map(k => `${k} ${r.bought[k] || 0}` + (r.firstBuy[k] !== undefined ? ` (min ${r.firstBuy[k]})` : '')).join(', '));
  console.log('most damage per wave (first hour): ' + runs.map(r => `seed ${r.seed} ` + r.top.map(([w, k]) => w + ':' + k).join(' ')).join(' | '));
  console.log(`strategies (median over ${SEEDS} seeds; Dry Creek, then ${STRATEGY_MINUTES} min of the Gulch): strategy | Dry Creek won | Crossbows there, their level | wave 10 | wave 20 | coins at 30 min | first breach (wave) | buys by kind | damage by kind`);
  const st = strategies();
  for (const x of st.rows) {
    const tot = Object.values(x.dealt).reduce((a, b) => a + b, 0) || 1, mm = v => v === null ? 'never' : (v / 60).toFixed(1) + ' min';
    console.log(`  ${x.strategy} | ${mm(x.won)} | ${x.dcBought.toFixed(0)}, ${x.dcLevel === null ? '-' : x.dcLevel.toFixed(1)} | ${mm(x.wave10)} | ${mm(x.wave20)} | ${x.coins30 === null ? '-' : Math.round(x.coins30 / 1000) + 'K'} | ${x.firstBreach.map(w => w ?? '-').join(',')} | `
      + Object.entries(x.bought).map(([k, n]) => k + ' ' + n).join(', ') + ' | ' + Object.entries(x.dealt).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + Math.round(100 * n / tot) + '%').join(', '));
  }
  misses.push(...st.misses, ...towerBalance(st.rows), ...charterPayoff(runs));
  console.log('new before the charter (minute): ' + runs.map(r => 'seed ' + r.seed + ' ' + (r.news.map(t => (t / 60).toFixed(1)).join(', ') || 'none')).join(' | '));
  const v = variety(runs);
  if (v.never.length) misses.push('variety: never the best buy in the first hour: ' + v.never.join(', '));
  if (v.oneKind) misses.push('variety: ' + v.oneKind + ' does the most damage in every wave');
  console.log('variety: ' + (v.never.length || v.oneKind ? 'MISS' : 'ok')
    + (v.never.length ? ' · never the best buy in the first hour: ' + v.never.join(', ') : '')
    + (v.oneKind ? ' · ' + v.oneKind + ' does the most damage in every wave' : ' · wave leaders: ' + v.tops.join(', ')));
  // what the raiders carried as they fell (the raider card's foeStatus), a report: how far the towers' effects reach
  { const n = runs.reduce((a, r) => a + (r.fell || 0), 0), w = {}; for (const r of runs) for (const [k, c] of Object.entries(r.fellWith || {})) w[k] = (w[k] || 0) + c;
    console.log('raiders fell carrying (Copper Gulch, first hour, every run): ' + (Object.entries(w).sort((a, b) => b[1] - a[1]).map(([k, c]) => k + ' ' + Math.round(100 * c / Math.max(1, n)) + '%').join(', ') || 'nothing') + ', of ' + n + ' raiders'); }
  console.log(misses.length ? misses.map(m => 'FAIL ' + m).join('\n') : 'ok');
  printClose(); // gates within 5% of their limit (Gate margins)
  process.exitCode = misses.length ? 1 : 0;
}
