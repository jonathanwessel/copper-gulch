/* Production: every building makes its good from its inputs, each step, as far as the yard holds the inputs.
   Surplus is sold on the empire market, keeping a buffer of each input the town's workshops need.
   Buildings are leveled with coins; reaching each milestone level doubles a building's output. */
import { BUILDINGS, MILESTONES } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { sell, sellMode, sellsNow, eventFactor, held } from './market.js';

export const KEEP_SECONDS = 10; // a workshop's inputs are kept for this many seconds of its use, never sold
/* A part the town makes in a workshop of its own for another of its own workshops (the Mesa's motors for its Airship
   Works) keeps KEEP_CHAIN seconds of their use instead while that maker runs in bursts (bufferOf: a Motor Works held back while the
   towers' aluminum comes first, src/core/defense.js, reserves), and with 10 seconds kept the market sold each burst's
   motors while the Airship Works then waited minutes for the next (tools/airship-trace.js, 2026.11.29-5). */
export const KEEP_CHAIN = 120;

/* The buildings this town can have, in production order (suppliers before their consumers). */
export function buildingsOf(town) {
  const ids = town.def ? town.def.buildings : Object.keys(BUILDINGS).filter(id => BUILDINGS[id].town === town.id);
  return ids.slice().sort((a, b) => GOODS[BUILDINGS[a].makes].tier - GOODS[BUILDINGS[b].makes].tier);
}

/* How much of a good a building uses for each unit it makes (research can raise it, e.g. Hot Furnaces). */
export const uses = (town, id, g) => BUILDINGS[id].inputs[g] * town.mods.factor('use:' + id + ':' + g);

export const milestonesAt = level => MILESTONES.filter(m => level >= m).length;

/* Units per second a building makes at full supply. */
export function output(town, id) {
  const b = BUILDINGS[id], L = town.level(id);
  if (!L) return 0;
  return b.rate * L * 2 ** milestonesAt(L) * town.mods.factor('prod') * town.mods.factor('prod:' + id);
}

/* What each part of a building's rate comes from, for the "explain" view. */
export function explainOutput(town, id) {
  const b = BUILDINGS[id], L = town.level(id), m = milestonesAt(L);
  return [
    { source: 'Base rate', factor: b.rate }, { source: 'Level ' + L, factor: L },
    ...(m ? [{ source: m + ' milestone' + (m > 1 ? 's' : ''), factor: 2 ** m }] : []),
    ...town.mods.explain('prod').parts.map(p => ({ source: p.source, factor: p.mul })),
    ...town.mods.explain('prod:' + id).parts.map(p => ({ source: p.source, factor: p.mul })),
  ];
}

export function cost(town, id, levels = 1) {
  const b = BUILDINGS[id], L = town.level(id), f = town.mods.factor('cost') * town.mods.factor('cost:build');
  let sum = 0;
  for (let i = 0; i < levels; i++) sum += Math.ceil(b.cost * b.growth ** (L + i) * f);
  return sum;
}

/* What still blocks a building: [{ id, level }] of unmet needs (empty when it can be built). */
export function missing(town, id) {
  return Object.entries(BUILDINGS[id].needs || {}).filter(([n, lv]) => town.level(n) < lv).map(([n, lv]) => ({ id: n, level: lv }));
}
export const unlocked = (town, id) => missing(town, id).length === 0;

/* Buy one level. Returns true when bought. by: who bought it, 'foreman' or none for the player (the board stays quiet
   for a foreman, Juice part 1). */
export function build(game, town, id, by) {
  if (!BUILDINGS[id] || !unlocked(town, id)) return false;
  const c = cost(town, id);
  if (!town.spend(c)) return false;
  const level = town.buildings[id] = town.level(id) + 1;
  game.bus.emit('build', by ? { town: town.id, id, level, cost: c, by } : { town: town.id, id, level, cost: c });
  if (MILESTONES.includes(level)) game.bus.emit('milestone', { town: town.id, id, level });
  return true;
}

/* How much of a good the town keeps for its own workshops, never sold, shipped or flown away: KEEP_SECONDS of their
   use, or KEEP_CHAIN for a part one of its own workshops makes while that maker runs in bursts: it ran short in the
   last BURST_SECONDS (town.burst). Only then: a steady chain keeps 10 seconds, since its buffer grows with every level,
   and two minutes of the Ridge's pig iron, steel, rails and boilers held from the market cost the newcomer the coins of
   its towers (Silver Falls never opened on 3 of 12 seeds of tools/climb-probe.js, against 0 of 12). The stall counter
   is no memory for it: it falls to 0 within 30 seconds of a run, and the market then sold the run's motors. Sales,
   routes, contracts and freight all read it. */
export function bufferOf(town, g, need = demand(town)) {
  const w = need[g] || 0;
  if (!(w > 0)) return 0;
  const burst = town.burst || {};
  const own = buildingsOf(town).some(id => BUILDINGS[id].makes === g && town.level(id) > 0 && Object.keys(BUILDINGS[id].inputs).length && (burst[id] || 0) > 0);
  return w * (own ? KEEP_CHAIN : KEEP_SECONDS);
}
/* Units per second each good is used by the town's workshops at full supply. */
export function demand(town) {
  const d = {};
  for (const id of buildingsOf(town)) {
    const out = output(town, id);
    for (const g of Object.keys(BUILDINGS[id].inputs)) if (!isGrid(g)) d[g] = (d[g] || 0) + out * uses(town, id, g);
  }
  return d;
}

/* The power grid (Silver Falls): power is made and used in the same moment, never kept or sold. gridShare is the share
   of what the workshops want that the grid can give (1 when it keeps up); every workshop on the grid runs at that
   share. { made, want, share } in units a second. */
export const isGrid = g => !!(GOODS[g] && GOODS[g].grid);
export function gridOf(town) {
  let made = 0, want = 0;
  for (const id of buildingsOf(town)) {
    const b = BUILDINGS[id];
    if (isGrid(b.makes)) made += output(town, id);
    for (const g of Object.keys(b.inputs)) if (isGrid(g)) want += output(town, id) * uses(town, id, g);
  }
  return { made, want, share: want > 1e-9 ? Math.min(1, made / want) : 1 };
}
export const onGrid = id => Object.keys(BUILDINGS[id].inputs).some(isGrid);
/* What a building really makes a second now (town.ran, smoothed), or its full output before the game has run it. The
   building's card shows this number, so a line that counts on it says what the card beside it says. A camp, which needs
   nothing, makes its full output, as its card says (its smoothed rate only lags a new bonus). */
export function madeNow(town, id) {
  const r = town.ran && town.ran[id];
  return Math.max(0, r === undefined || !Object.keys(BUILDINGS[id].inputs).length ? output(town, id) : r);
}
/* What the town's workshops really take of a good a second now: each one's real rate times what it uses. A workshop
   held off the tower reserve takes little, so this is what the stock really loses (Words theme 3 item 1: the short line
   read the Tire Works' full want of rubber, more than the Rubber Farm made, and said "Upgrade the Rubber Farm to make
   more rubber" while the farm's card showed 7.9 made and 2.1 taken, the rubber in by about 2 minutes). */
export function usedNow(town, g) {
  let rate = 0;
  if (isGrid(g)) return rate;
  for (const id of buildingsOf(town)) if (g in BUILDINGS[id].inputs && town.level(id)) rate += madeNow(town, id) * uses(town, id, g);
  return rate;
}

/* Make goods for dt seconds. Records which buildings ran short of inputs in town.starved, and in town.ran[id] what
   each one really made a second, smoothed over about RAN_SECONDS (its card shows it when short, review of 2026.11.19-4:
   "Makes 1 boiler a second" beside "Not enough bricks"). town.ran is optional and only for the screen. */
export const RAN_SECONDS = 3;
/* Workshops leave the tower reserve alone (owner, 2026-11-19: "It's a pain to build towers"): a workshop only uses
   what the town has above town.keepUse (the towers' own need, src/core/defense.js, reserves), so the Smelter never eats
   the ore a Cannon is waiting for. A workshop held back
   that way is marked town.starved[id] = 'towers' (its card says so). WORKSHOP.spare false is the rule before
   2026.11.19-15 (tools/reserve.js compares them). */
export const WORKSHOP = { spare: true };
/* A short good is shared out among the workshops that use it by what each wants (produce). false: first come, first
   served, the rule before 2026.11.30-2 (for A/B runs: setShareFair). */
export let SHARE_FAIR = true;
export const setShareFair = on => { SHARE_FAIR = !!on; };
/* town.stall[id]: seconds a built workshop has run under STALL_SHARE of its rate for want of a good, held for towers or not (src/core/stall.js). */
export const STALL_SHARE = .5, STALL_SECONDS = 20, STALL_MAX = 60;
/* town.burst[id]: seconds left in which a workshop that ran short counts as running in bursts (bufferOf). Set on each short step, counted down while it runs. */
export const BURST_SECONDS = 300;
export function produce(town, dt) {
  town.starved = {};
  const stall = town.stall ||= {}, burst = town.burst ||= {};
  const ran = town.ran ||= {}, k = 1 - Math.exp(-dt / RAN_SECONDS);
  // the workers are out fighting (Call to arms, src/core/arms.js): nothing is made
  if (town.arms && town.arms.t > 1e-9) { for (const id of Object.keys(ran)) ran[id] -= ran[id] * k; return; }
  const grid = buildingsOf(town).some(onGrid) ? gridOf(town).share : 1, keep = WORKSHOP.spare ? town.keepUse || {} : {};
  // a good short for every workshop that uses it is shared out by what each one wants, never first come first served
  // (2026.11.30-2: idle seed 4's Gulch held its timber at the towers' line for hours, and the Sawmill, first in line
  // and raised by its foreman, took all that came in above it, so the Kiln and the Smelter stood and Iron Ridge's
  // Boiler Shop and Locomotive Works starved after them)
  const ask = {};
  for (const id of buildingsOf(town)) {
    const b = BUILDINGS[id], want = output(town, id) * dt;
    if (!(want > 0) || isGrid(b.makes)) continue;
    for (const g of Object.keys(b.inputs)) if (!isGrid(g)) ask[g] = (ask[g] || 0) + (onGrid(id) ? want * grid : want) * uses(town, id, g);
  }
  // each workshop in turn takes its part of what is there now, by its want against what every workshop still to come
  // wants (ask counts down), so a good made earlier in the step still reaches the ones after it
  const part = (g, mine, there) => (!SHARE_FAIR || !(ask[g] > there) ? Infinity : there * mine / ask[g]);
  for (const id of buildingsOf(town)) {
    const b = BUILDINGS[id], want = output(town, id) * dt;
    if (!(want > 0) || isGrid(b.makes)) { delete ran[id]; continue; } // power goes straight onto the grid
    let made = onGrid(id) ? want * grid : want;
    const need = Object.keys(b.inputs).filter(g => !isGrid(g)).map(g => [g, uses(town, id, g)]);
    let all = made;
    const full = made;
    for (const [g, n] of need) {
      const have = town.goods[g] || 0, free = Math.max(0, have - (keep[g] || 0));
      all = Math.min(all, have / n, part(g, full * n, have) / n);
      made = Math.min(made, free / n, part(g, full * n, free) / n);
    }
    for (const [g, n] of need) ask[g] -= full * n;
    if (made < want * .999) town.starved[id] = all >= want * .999 ? 'towers' : true;
    ran[id] = id in ran ? ran[id] + (made / dt - ran[id]) * k : made / dt;
    // short of a good, or held back for the towers (its maker is too small for both): climbs while short, falls twice as fast once it runs
    if (Object.keys(b.inputs).length) {
      const short = !!town.starved[id] && ran[id] < want / dt * STALL_SHARE;
      stall[id] = Math.max(0, Math.min(STALL_MAX, (stall[id] || 0) + (short ? dt : -2 * dt)));
      if (short) burst[id] = BURST_SECONDS; else if (burst[id]) { burst[id] = Math.max(0, burst[id] - dt); if (!burst[id]) delete burst[id]; }
    }
    if (made <= 0) continue;
    for (const [g, n] of need) town.goods[g] -= made * n;
    town.addGood(b.makes, made);
    town.made[b.makes] = (town.made[b.makes] || 0) + made;
  }
}

/* Outposts (GDD.md, Outposts): an outpost that is not in play sends its goods to the towns. The town in play draws
   what its workshops are short of first, up to their KEEP_SECONDS buffer, then the other towns' workshops, and the rest
   of the outpost's surplus sells into the shared purse, at the prices of the town in play (its research and perks on
   prices), as the outpost's own earnings. feedTarget returns that town, or null; feedTowns the towns it feeds, the one
   in play first. */
export const isOutpost = town => !!(town && town.def && town.def.kind === 'outpost');
export function feedTarget(game, town) {
  const a = game.town;
  return isOutpost(town) && a && a !== town && !isOutpost(a) ? a : null;
}
export function feedTowns(game, town) {
  if (!isOutpost(town) || game.town === town) return [];
  const all = Object.values(game.towns).filter(t => !isOutpost(t));
  return all.sort((a, b) => (b === game.town) - (a === game.town));
}
/* How much of a good a town's yard is topped up to by routes and outposts: its workshops' KEEP_SECONDS buffer, on top
   of what its towers hold of it (town.keepUse), since a workshop never uses that part (the airfield, part 2: with the
   buffer alone, the Mesa held 5.5K rubber for its towers, so Tar Seep's rubber was all sold and the Tire Works stood
   short 37 minutes of 38, tools/freight-probe.js). A good no workshop of the town uses is not topped up. */
export function fillTo(to, g, need = demand(to)) {
  const w = need[g] || 0;
  return w > 0 ? w * KEEP_SECONDS + ((to.keepUse || {})[g] || 0) : 0;
}
/* Move goods from an outpost into a town's yard, up to fillTo. Records them in to.drawn[good]. */
export function feed(game, from, to, extra) {
  const need = demand(to);
  for (const g of Object.keys(extra)) {
    const n = Math.min(extra[g], fillTo(to, g, need) - (to.goods[g] || 0));
    if (!(n > 1e-9)) continue;
    from.goods[g] -= n; extra[g] -= n; to.addGood(g, n);
    to.drawn = to.drawn || {}; to.drawn[g] = (to.drawn[g] || 0) + n;
    if (!to.flags['drew:' + from.id]) { to.flags['drew:' + from.id] = true; game.bus.emit('outpost:draw', { town: to.id, from: from.id, good: g }); }
  }
}

/* Routes (GDD.md, Supply chains): a town ships the goods it makes to every later town that imports them, as much as
   that town's workshops are short of (up to fillTo: their KEEP_SECONDS buffer over what its towers hold), from what it has above its own buffer and
   tower reserve. No coins change hands: every town shares one purse, so a route only moves goods (from.sent counts
   them). Shipping goes on in every town, in play or not, and before the maker sells anything. to.shipped[good] counts what came in; the first load of a good emits 'route:open'.
   Routes ignore the Sell switch: it only stops sales on the market. */
export function importers(game, town) {
  return Object.values(game.towns).filter(t => t !== town && !isOutpost(t) && t.def && (t.def.imports || []).some(g => GOODS[g].town === town.id));
}
export function ship(game, from, dt) {
  const tos = importers(game, from);
  if (!tos.length) return;
  const need = demand(from), keep = from.keep || {};
  for (const to of tos) {
    const want = demand(to);
    for (const g of to.def.imports) {
      if (GOODS[g].town !== from.id) continue;
      const spare = (from.goods[g] || 0) - bufferOf(from, g, need) - (keep[g] || 0);
      const n = Math.min(spare, fillTo(to, g, want) - (to.goods[g] || 0));
      if (!(n > 1e-9)) continue;
      from.goods[g] -= n; to.addGood(g, n);
      from.sent = from.sent || {}; from.sent[g] = (from.sent[g] || 0) + n;
      to.shipped = to.shipped || {}; to.shipped[g] = (to.shipped[g] || 0) + n;
      if (!to.flags['route:' + g]) { to.flags['route:' + g] = true; game.bus.emit('route:open', { town: to.id, from: from.id, good: g }); }
    }
  }
}

/* Sell what the town does not need: every good not set to Off (town.sell[good] !== false), above the workshops'
   buffer and what the town keeps for its next tower (town.keep, set by the defense), after routes and the Capital's
   contract have taken theirs. Imported goods are never sold. An outpost out of play first feeds the towns and sells
   the rest. A good on Skip busts or Booms only still feeds the towns; only its sale waits (src/core/market.js). */
export function sellSurplus(game, town, dt) {
  ship(game, town, dt);
  for (const s of game.systems) if (s.claim) s.claim(game, town, dt); // the Capital's running contract takes its goods next (src/core/capital.js)
  const need = demand(town), keep = town.keep || {}, extra = {}, imports = (town.def && town.def.imports) || [];
  for (const g of Object.keys(town.goods)) {
    if (town.sell[g] === false || imports.includes(g)) continue;
    const n = town.goods[g] - bufferOf(town, g, need) - (keep[g] || 0);
    if (n > 1e-9) extra[g] = n;
  }
  for (const to of feedTowns(game, town)) feed(game, town, to, extra);
  const prices = feedTarget(game, town) || town;
  for (const [g, n] of Object.entries(extra)) {
    const mode = sellMode(town, g);
    if (n > 1e-9 && sellsNow(mode, eventFactor(game, g))) sell(game, town, g, held(mode, n, dt), dt, prices);
  }
}

/* How long coins count as earned lately (town.recent): a fallen vault loses at most that much (src/core/defense.js). */
export const RECENT_SECONDS = 300;

export const economy = {
  id: 'economy',
  init(town) {
    const s = town.def && town.def.start;
    town.made = {}; town.sell = {}; town.starved = {}; town.drawn = {}; town.shipped = {}; town.stall = {}; town.burst = {};
    // a new town's start coins go into the purse once; a charter starts the town over but never touches the purse
    if (s) { if (!town.charters) town.coins += s.coins || 0; Object.assign(town.buildings, s.buildings || {}); }
  },
  load(town) { town.made ||= {}; town.sell ||= {}; town.starved ||= {}; town.drawn ||= {}; town.shipped ||= {}; town.stall ||= {}; town.burst ||= {}; },
  step(town, dt, game) { produce(town, dt); sellSurplus(game, town, dt); town.recent = (town.recent || 0) * Math.exp(-dt / RECENT_SECONDS); },
};
