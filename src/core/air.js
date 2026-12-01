/* The Airfield (GDD.md, Late-game depth). Pure: no DOM, no three.js, no Math.random.
   One per empire, built once in Thunder Mesa (AIR.town) with coins from the purse and goods from the Mesa's yard. Its
   planes patrol one place at a time (any town or outpost the player has), picked on its card, and shoot there: each
   plane fires AIR.rate times a second at a boss on the road or in the sky first, else at the raider nearest the vault,
   on any lane (src/core/defense.js, fight). The background battle counts the patrol too (waveRun keys its runs by the
   planes over the town).
   Each plane has a job, picked on the card (the airfield, part 2): 'patrol' (above) or 'freight'. A freight plane takes
   off every AIR.trip seconds with a load for the workshop that has waited longest for a good (stallOf, any place the
   player has): AIR.load seconds of that workshop's use of the good. It takes the load from the place that has most of
   it above its own workshops' buffer and its towers' reserve (as a route would), else buys it far away at AIR.markup
   times the good's base price, paid from the purse; with neither, it waits on the ground. Freight works in the
   background and while away too (tick).
   Empire-wide state: game.shared.air = { built, patrol, clock, jobs, trip, flown, last } (built or not, the place the
   planes patrol, their shot clock, each plane's job, the seconds to the next freight trip, the goods flown in by good,
   the last load { town, good, n, coins, from }). A charter keeps it, as it keeps the Capital's institutions: it is the
   empire's, not the Mesa's. Save v31, jobs from v32, the upgrades and Auto patrol from v34: ups { planes, payload,
   range } (levels), work (the upgrade under way, { id, level, got }), auto (Auto patrol on) and autoClock.
   Events: 'air:start' { id, level, coins }, 'air:up' { id, level }, 'air:auto' { on }, 'air:build' { town, coins }, 'air:patrol' { town, from }, 'air:job' { plane, job }, 'air:freight' { town,
   good, n, coins, from }. */
import { AIR, AIR_UPS, UP_ORDER } from '../data/air.js';
import { GOODS } from '../data/goods.js';
import { BUILDINGS } from '../data/buildings.js';
import { buildingsOf, demand, output, uses, bufferOf } from './economy.js';
import { stallOf } from './stall.js';
import { eventFactor } from './market.js';

export const JOBS = ['patrol', 'freight'];
const freshUps = () => Object.fromEntries(UP_ORDER.map(k => [k, 0]));
const fresh = () => ({ built: false, patrol: null, clock: 0, jobs: Array(AIR.planes).fill('patrol'), trip: 0, flown: {}, last: null, ups: freshUps(), work: null, auto: false, autoClock: 0 });
const state = game => game.shared.air || (game.shared.air = fresh());
export const airOf = state;
/* Can the Airfield be built at all: its town is open. */
export const airOpen = game => !!(game.towns && game.towns[AIR.town]);
export const airBuilt = game => !!(game.shared && game.shared.air && game.shared.air.built);
/* The place the planes patrol now, or null before the Airfield is built. */
export function patrolOf(game) {
  if (!airBuilt(game)) return null;
  const p = game.shared.air.patrol;
  return p && game.towns[p] ? p : AIR.town;
}
/* An upgrade's level now (the airfield, part 3): 0 before its first. */
export const upLevel = (game, id) => Math.max(0, Math.min(AIR_UPS[id].levels.length, +((state(game).ups || {})[id]) || 0));
/* How many planes the Airfield has: AIR.planes, plus one a level of More planes. */
export const planeCount = game => AIR.planes + upLevel(game, 'planes');
/* A patrol shot, as a share of a plain raider's health on the wave (AIR.hit, harder a level of Bigger loads). */
export const hitOf = game => AIR.hit * (1 + AIR_UPS.payload.hit * upLevel(game, 'payload'));
/* A freight load, in seconds of the waiting workshop's use (AIR.load, bigger a level of Bigger loads). */
export const loadOf = game => AIR.load * (1 + AIR_UPS.payload.load * upLevel(game, 'payload'));
/* Seconds between freight trips for the whole Airfield before they are shared out (AIR.trip, more trips a level of
   More trips, AIR_UPS.range). */
export const tripOf = game => AIR.trip / (1 + AIR_UPS.range.trip * upLevel(game, 'range'));
/* Each plane's job, 'patrol' or 'freight' (every plane patrols in a save from before part 2; a new plane starts on
   patrol). */
export function jobsOf(game) {
  const a = state(game), n = planeCount(game);
  if (!Array.isArray(a.jobs) || a.jobs.length !== n) a.jobs = Array.from({ length: n }, (_, i) => (a.jobs && a.jobs[i] === 'freight' ? 'freight' : 'patrol'));
  return a.jobs;
}
export const jobCount = (game, job) => (airBuilt(game) ? jobsOf(game).filter(j => j === job).length : 0);
/* How many planes fly over this town now (0 when they patrol somewhere else, fly freight, or there is no Airfield). */
export const planesOver = (game, town) => (game && town && patrolOf(game) === town.id ? jobCount(game, 'patrol') : 0);
/* Set a plane's job. Returns true when it changed. */
export function setJob(game, plane, job) {
  if (!airBuilt(game) || !JOBS.includes(job) || !(plane >= 0 && plane < planeCount(game))) return false;
  const jobs = jobsOf(game);
  if (jobs[plane] === job) return false;
  jobs[plane] = job;
  if (job === 'freight' && !(state(game).trip > 0)) state(game).trip = tripOf(game);
  game.bus.emit('air:job', { plane, job });
  return true;
}
/* What building it takes: { coins, goods } with the goods from AIR.town's yard. */
export const airCost = () => ({ coins: AIR.cost.coins, goods: { ...AIR.cost.goods } });
/* Why it cannot be built now: 'closed' (no Thunder Mesa yet), 'built', 'coins', 'goods', or null when it can. */
export function airBlock(game) {
  if (!airOpen(game)) return 'closed';
  if (airBuilt(game)) return 'built';
  const c = airCost(), m = game.towns[AIR.town];
  if (game.shared.purse.coins + 1e-9 < c.coins) return 'coins';
  if (!Object.entries(c.goods).every(([g, n]) => m.has(g, n))) return 'goods';
  return null;
}
/* Build the Airfield. Its planes start over its own town. Returns true when it was built. */
export function buildAirfield(game) {
  if (airBlock(game)) return false;
  const c = airCost(), m = game.towns[AIR.town], a = state(game);
  game.shared.purse.coins -= c.coins;
  for (const [g, n] of Object.entries(c.goods)) m.addGood(g, -n);
  a.built = true; a.patrol = AIR.town; a.clock = 0;
  game.bus.emit('air:build', { town: AIR.town, coins: c.coins });
  return true;
}
/* Send the patrol to another place the player has. Returns true when it moved. */
export function setPatrol(game, id) {
  if (!airBuilt(game) || !game.towns[id]) return false;
  const a = state(game), from = patrolOf(game);
  if (from === id) return false;
  a.patrol = id; a.clock = 0;
  game.bus.emit('air:patrol', { town: id, from });
  return true;
}

/* The workshop that has waited longest for a good, in any place the player has: { town, id, good, need } with need the
   units of the good a load carries (AIR.load seconds of its use at full rate), or null when none waits. */
export function freightNeed(game) {
  let best = null;
  for (const t of Object.values(game.towns)) for (const id of buildingsOf(t)) {
    if (!Object.keys(BUILDINGS[id].inputs).length) continue;
    const s = stallOf(game, t, id);
    if (!s || !s.good || GOODS[s.good].grid) continue;
    const w = t.stall[id] || 0;
    if (!best || w > best.w) best = { town: t.id, id, good: s.good, w };
  }
  if (!best) return null;
  const t = game.towns[best.town];
  return { town: best.town, id: best.id, good: best.good, need: output(t, best.id) * uses(t, best.id, best.good) * loadOf(game) };
}
/* What a place could give of a good without its own workshops or towers going short (a route's spare). */
const spareOf = (t, g) => (t.goods[g] || 0) - bufferOf(t, g) - ((t.keep || {})[g] || 0);
/* What buying n of a good far away costs: AIR.markup times its base price, with a boom or a bust. */
export const freightPrice = (game, good, n) => n * GOODS[good].price * AIR.markup * eventFactor(game, good);
/* One freight plane's trip: the load it would fly now, { town, good, n, coins, from } (from: a place, or null when
   bought), or null when no workshop waits or it can pay for none of it. Does not fly. */
export function freightLoad(game) {
  const want = freightNeed(game);
  if (!want) return null;
  let from = null, most = 1e-9;
  for (const t of Object.values(game.towns)) if (t.id !== want.town) { const n = spareOf(t, want.good); if (n > most) { most = n; from = t; } }
  if (from) return { town: want.town, good: want.good, n: Math.min(want.need, most), coins: 0, from: from.id };
  const each = freightPrice(game, want.good, 1), n = Math.min(want.need, Math.floor(game.shared.purse.coins / each));
  return n > 0 ? { town: want.town, good: want.good, n, coins: n * each, from: null } : null;
}
/* Fly one load now (a freight plane's trip). Returns the load, or null. */
export function flyFreight(game) {
  const L = freightLoad(game);
  if (!L) return null;
  const to = game.towns[L.town], a = state(game);
  if (L.from) game.towns[L.from].addGood(L.good, -L.n); else game.shared.purse.coins -= L.coins;
  to.addGood(L.good, L.n);
  a.flown[L.good] = (a.flown[L.good] || 0) + L.n; a.last = { ...L };
  game.bus.emit('air:freight', { ...L });
  return L;
}

/* --- the upgrades (the airfield, part 3) ---------------------------------------------------------------------------
   One at a time: startUp pays its coins and opens the work (a.work = { id, level, got }), then claim() takes the goods
   from Thunder Mesa's yard as it has them to spare, and the level counts when every good is in ('air:up'). */
/* The next level's price of an upgrade, { coins, goods }, or null at its top. */
export function upCost(game, id) {
  const L = AIR_UPS[id].levels[upLevel(game, id)];
  return L ? { coins: L.coins, goods: { ...L.goods } } : null;
}
/* Why an upgrade cannot start now: 'closed' (no Airfield yet), 'top' (every level bought), 'busy' (an upgrade is
   under way, this one or another), 'coins', or null when it can. */
export function upBlock(game, id) {
  if (!airBuilt(game) || !AIR_UPS[id]) return 'closed';
  const c = upCost(game, id);
  if (!c) return 'top';
  if (state(game).work) return 'busy';
  if (game.shared.purse.coins + 1e-9 < c.coins) return 'coins';
  return null;
}
/* Start an upgrade: its coins are paid now and Thunder Mesa sends its goods as it has them. Returns true when started. */
export function startUp(game, id) {
  if (upBlock(game, id)) return false;
  const c = upCost(game, id), a = state(game);
  game.shared.purse.coins -= c.coins;
  a.work = { id, level: upLevel(game, id) + 1, got: Object.fromEntries(Object.keys(c.goods).map(g => [g, 0])) };
  game.bus.emit('air:start', { id, level: a.work.level, coins: c.coins });
  return true;
}
/* The upgrade under way: { id, level, need, got } (need and got by good), or null. */
export function upWork(game) {
  const w = airBuilt(game) && state(game).work;
  if (!w) return null;
  return { id: w.id, level: w.level, need: { ...AIR_UPS[w.id].levels[w.level - 1].goods }, got: { ...w.got } };
}
/* What Thunder Mesa can send of a good now: above its own workshops' buffer and its tower reserve, as a contract. */
const sendable = (t, g) => Math.max(0, (t.goods[g] || 0) - bufferOf(t, g) - ((t.keep || {})[g] || 0));
/* Thunder Mesa sends the running upgrade its goods (economy calls this before it sells), and the level counts once all
   are in. */
function claim(game, town) {
  const a = game.shared && game.shared.air, w = a && a.built && a.work;
  if (!w || town.id !== AIR.town) return;
  const need = AIR_UPS[w.id].levels[w.level - 1].goods;
  for (const [g, n] of Object.entries(need)) {
    const k = Math.min(sendable(town, g), n - (w.got[g] || 0));
    if (k > 1e-9) { town.goods[g] -= k; w.got[g] = (w.got[g] || 0) + k; }
  }
  if (Object.entries(need).every(([g, n]) => (w.got[g] || 0) >= n - 1e-6)) {
    a.ups = a.ups || freshUps(); a.ups[w.id] = w.level; a.work = null;
    if (w.id === 'planes') jobsOf(game);
    game.bus.emit('air:up', { id: w.id, level: w.level });
  }
}

/* --- Auto patrol (the airfield, part 3): off until the player turns it on (players stay in control) --------------- */
export const autoPatrolOn = game => airBuilt(game) && !!state(game).auto;
export function setAutoPatrol(game, on) {
  if (!airBuilt(game)) return false;
  const a = state(game);
  if (!!a.auto === !!on) return false;
  a.auto = !!on; a.autoClock = 0;
  game.bus.emit('air:auto', { on: !!on });
  return true;
}
/* Where Auto patrol would send the planes now: the running place (a board, waves not held, not a won outpost) with the
   fewest Hits left, the town in play on a tie, when that is AIR.autoGap of the vault where they are fewer than there,
   or where they are is not running. Null when they stay. One rule for Auto and the bots (tools/balance.js, airTick).
   Hits left, not the share of the vault left, since clarity fix 8ap: the sheet's words for the share ("closest to
   falling", "the most damaged vault") were flagged twice beside the Hits left every card and the wave bar show, and
   the hits a vault can still take is what says how close it is to falling. */
export function autoPick(game) {
  if (!airBuilt(game)) return null;
  const left = x => x.vault.hp, here = game.towns[patrolOf(game)], play = game.towns[game.active];
  const run = Object.values(game.towns).filter(x => x.def && x.def.board && !x.won && !x.waves.hold);
  const weak = run.sort((x, y) => left(x) - left(y) || (y === play) - (x === play))[0];
  return weak && weak !== here && (!run.includes(here) || left(weak) < left(here) - AIR.autoGap * (here.vault.max || 1)) ? weak.id : null;
}

export const air = {
  id: 'air',
  setup(game) { state(game); },
  claim,
  // the freight planes, once a step for the whole empire (in the background and while away too)
  tick(dt, game) {
    const a = state(game);
    if (a.auto && a.built && jobCount(game, 'patrol') > 0 && (a.autoClock = (a.autoClock || 0) + dt) >= AIR.autoEvery) {
      a.autoClock = 0;
      const to = autoPick(game);
      if (to) setPatrol(game, to);
    }
    const n = jobCount(game, 'freight');
    if (!n) return;
    a.trip = (a.trip || 0) - dt;
    for (; a.trip <= 0; a.trip += tripOf(game) / n) flyFreight(game);
  },
  // an old save's shared.air comes back as saved; one from before v31 has none (the migration adds it)
  init() {},
  load(town, game) {
    const a = state(game);
    a.built = !!a.built; a.clock = +a.clock || 0; if (a.patrol !== null && typeof a.patrol !== 'string') a.patrol = null;
    a.ups = { ...freshUps(), ...(a.ups && typeof a.ups === 'object' ? a.ups : {}) };
    a.work = a.work && AIR_UPS[a.work.id] && a.work.got ? a.work : null; a.auto = !!a.auto; a.autoClock = +a.autoClock || 0;
    jobsOf(game); a.trip = +a.trip || 0; a.flown = a.flown && typeof a.flown === 'object' ? a.flown : {}; a.last = a.last || null;
  },
};
