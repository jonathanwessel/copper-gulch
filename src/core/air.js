/* The Airfield (GDD.md, Late-game depth). Pure: no DOM, no three.js, no Math.random.
   One per empire, built once in Thunder Mesa (AIR.town) with coins from the purse and goods from the Mesa's yard. Its
   planes patrol one place at a time (any town or outpost the player has), picked on its card, and shoot there: each
   plane fires AIR.rate times a second at a boss on the road or in the sky first, else at the raider nearest the vault,
   on any lane (src/core/defense.js, fight). The background battle counts the patrol too (waveRun keys its runs by the
   planes over the town).
   Empire-wide state: game.shared.air = { built, patrol, clock } (built or not, the place the planes patrol, and their
   shot clock). A charter keeps it, as it keeps the Capital's institutions: it is the empire's, not the Mesa's. Save v31.
   Events: 'air:build' { town, coins }, 'air:patrol' { town, from }. */
import { AIR } from '../data/air.js';

const state = game => game.shared.air || (game.shared.air = { built: false, patrol: null, clock: 0 });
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
/* How many planes fly over this town now (0 when they patrol somewhere else or there is no Airfield). */
export const planesOver = (game, town) => (game && town && patrolOf(game) === town.id ? AIR.planes : 0);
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

export const air = {
  id: 'air',
  setup(game) { state(game); },
  // an old save's shared.air comes back as saved; one from before v31 has none (the migration adds it)
  init() {},
  load(town, game) { const a = state(game); a.built = !!a.built; a.clock = +a.clock || 0; if (a.patrol !== null && typeof a.patrol !== 'string') a.patrol = null; },
};
