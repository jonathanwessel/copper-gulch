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
   empire's, not the Mesa's. Save v31, jobs from v32.
   Events: 'air:build' { town, coins }, 'air:patrol' { town, from }, 'air:job' { plane, job }, 'air:freight' { town,
   good, n, coins, from }. */
import { AIR } from '../data/air.js';
import { GOODS } from '../data/goods.js';
import { BUILDINGS } from '../data/buildings.js';
import { buildingsOf, demand, output, uses, KEEP_SECONDS } from './economy.js';
import { stallOf } from './stall.js';
import { eventFactor } from './market.js';

export const JOBS = ['patrol', 'freight'];
const fresh = () => ({ built: false, patrol: null, clock: 0, jobs: Array(AIR.planes).fill('patrol'), trip: 0, flown: {}, last: null });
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
/* Each plane's job, 'patrol' or 'freight' (every plane patrols in a save from before part 2). */
export function jobsOf(game) {
  const a = state(game);
  if (!Array.isArray(a.jobs) || a.jobs.length !== AIR.planes) a.jobs = Array.from({ length: AIR.planes }, (_, i) => (a.jobs && a.jobs[i] === 'freight' ? 'freight' : 'patrol'));
  return a.jobs;
}
export const jobCount = (game, job) => (airBuilt(game) ? jobsOf(game).filter(j => j === job).length : 0);
/* How many planes fly over this town now (0 when they patrol somewhere else, fly freight, or there is no Airfield). */
export const planesOver = (game, town) => (game && town && patrolOf(game) === town.id ? jobCount(game, 'patrol') : 0);
/* Set a plane's job. Returns true when it changed. */
export function setJob(game, plane, job) {
  if (!airBuilt(game) || !JOBS.includes(job) || !(plane >= 0 && plane < AIR.planes)) return false;
  const jobs = jobsOf(game);
  if (jobs[plane] === job) return false;
  jobs[plane] = job;
  if (job === 'freight' && !(state(game).trip > 0)) state(game).trip = AIR.trip;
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
  return { town: best.town, id: best.id, good: best.good, need: output(t, best.id) * uses(t, best.id, best.good) * AIR.load };
}
/* What a place could give of a good without its own workshops or towers going short (a route's spare). */
const spareOf = (t, g) => (t.goods[g] || 0) - (demand(t)[g] || 0) * KEEP_SECONDS - ((t.keep || {})[g] || 0);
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

export const air = {
  id: 'air',
  setup(game) { state(game); },
  // the freight planes, once a step for the whole empire (in the background and while away too)
  tick(dt, game) {
    const n = jobCount(game, 'freight');
    if (!n) return;
    const a = state(game);
    a.trip = (a.trip || 0) - dt;
    for (; a.trip <= 0; a.trip += AIR.trip / n) flyFreight(game);
  },
  // an old save's shared.air comes back as saved; one from before v31 has none (the migration adds it)
  init() {},
  load(town, game) {
    const a = state(game);
    a.built = !!a.built; a.clock = +a.clock || 0; if (a.patrol !== null && typeof a.patrol !== 'string') a.patrol = null;
    jobsOf(game); a.trip = +a.trip || 0; a.flown = a.flown && typeof a.flown === 'object' ? a.flown : {}; a.last = a.last || null;
  },
};
