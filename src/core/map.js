/* The empire map (GDD.md, Empire map), worked out from the game: the sites it shows, each town's badges, the routes
   that carry goods between towns, and how fast goods and coins flow. Pure: no DOM, no three.js, no Math.random.
     mapSites(game)        every site: open towns and outposts, towns not open yet (surveyed land) and the Capital's site
     siteInfo(game, id, m) what a town's badges and card show: wave, vault, income, alert
     lockedRules(game, id) what a town not open yet takes, as rules the card lists
     mapRoutes(game)       links { from, to, goods } that have carried goods
     FlowMeter             samples coins earned and goods moved, by simulated time, into rates per second
     wagonsFor(rate)       how many wagons a route shows and how fast they roll */
import { lawsCall } from './laws.js';
import { TOWNS, TOWN_ORDER } from '../data/towns/index.js';
import { SITES, CAPITAL } from '../data/empire.js';
import { BUILDINGS } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { isOutpost, gridOf } from './economy.js';
import { canFound, nextTowns, deedsOf, nodesHeld, foundRule } from './empire.js';
import { INSTITUTIONS } from '../data/institutions.js';
import { capitalOpen, capitalNext, canFoundCapital } from './capital.js';
import { CAPITAL_DEF } from '../data/capital.js';
import { treeCalls } from './tree.js';
import { retryState } from './automation.js';
import { waitsAway, atWall } from './defense.js';
import { savingFor, wallReady, wallUpsDone, WALL_UPS } from './goals.js';

/* Why a place wants the player now, or null. One source for the Map button's dot, the back button's dot, the map
   label's red word or dot and the goal strip's step to go there (clarity fix 5, one state one source):
     'lost'    it lost its vault or boss and holds its waves, and does not try again by itself;
     'hold'    the player held its waves, and no goal asks to save there;
     'wall'    at its wall (atWall) it has waited long enough, and the purse can pay for its upgrades (wallReady);
     'stuck'   Keep trying the boss is on, but no tower here can go up a level by itself;
     'wait'    out of play with no tower, so its clock waits;
     'raided'  raiders broke in while the player was elsewhere, until the player looks. */
export function needsYou(game, id) {
  const t = game.towns[id];
  if (!t || !t.waves) return null;
  const r = retryState(game, t);
  if (r === 'stuck') return 'stuck';
  // a town at its wall (atWall) holds with no dot: the strip no longer sends the player back to resume it, and its card
  // says to upgrade its towers first (the Gulch's loss loop, PLAN.md M6a)
  // ('wall' once it has waited WALL_WAIT with the coins for its upgrades, when the strip sends the player there)
  if (t.waves.hold && r !== 'again' && r !== 'climb') return t.waves.autoHold ? (atWall(t) ? (wallReady(game, t) ? 'wall' : null) : 'lost') : savingFor(game, t) ? null : 'hold';
  if (waitsAway(game, t)) return 'wait';
  if (game.active !== id && (t.breaches || 0) > ((t.flags && t.flags.breachSeen) || 0)) return 'raided';
  return null;
}
/* The Map button's dot: another place needs you, or something on the map wants a tap. */
export const mapDot = (game, here) => Object.keys(game.towns).some(id => id !== here && !!needsYou(game, id)) || mapCalls(game);

/* The map is open once a second town is, or a town to start is in sight (its Start card lives on the map). */
export const mapOpen = game => Object.keys(game.towns).length > 1 || nextTowns(game).length > 0;
/* Something on the map wants the player: a town ready to start, the Capital ready to build, or the Capital open with no
   contract running. */
export const mapCalls = game => nextTowns(game).some(n => n.ready) || canFoundCapital(game) || capitalCall(game);
/* What the built Capital waits on, by its card's tab: no contract running (Contracts) or a building or upgrade the
   Influence can pay for (Buildings). One source for the label's gold dot and the tabs' dots (theme 3a: the gold dot on
   the Capital's label was never explained, since its card opened on a running contract with nothing calling). */
// laws: a pair of laws open with no pick yet (M7, the top layer part 1), the Laws tab's dot
export const capitalCalls = game => { const open = capitalOpen(game); return { contracts: open && !game.shared.capital.active, buildings: open && treeCalls(game), laws: open && lawsCall(game) }; };
export const capitalCall = game => { const c = capitalCalls(game); return c.contracts || c.buildings || c.laws; };

/* [{ id, at: [x, z], open, outpost, capital }] in the order towns open, the Capital's site first. */
export function mapSites(game) {
  const out = [{ id: 'capital', at: CAPITAL, open: capitalOpen(game), outpost: false, capital: true }];
  for (const id of TOWN_ORDER) {
    if (!SITES[id]) continue;
    out.push({ id, at: SITES[id], open: !!game.towns[id], outpost: TOWNS[id].kind === 'outpost', capital: false });
  }
  return out;
}

/* With a card open on a crowded map, the places the camera frames: the open place and its nearest neighbors on the
   map (clarity fix 8ah: in the Mesa era nine places shared a phone's strip above the card, and a fighting town had no
   room for any label). list: the places the home view frames ({ id, at }); id: the open place. Returns the ids to
   frame (the open place first), or null when the home view has room (OVER places or fewer, or the place is not on it). */
export const FOCUS_OVER = 6, FOCUS_N = 5;
/* The places a close frame picks its neighbors from: the Capital (always on the map, built or ready to build), every town
   and outpost the player has, and the open place (a locked one too). A locked town picked as a neighbor took the place of
   a town the card names, and the Gulch's card in landscape framed the Gulch, the Capital and the locked Thunder Mesa with
   Dry Creek and Pine Hollow off screen (the fresh-eyes read of clarity fix 8ah: map-wall, map-lost and map-retry). The
   crowded test still counts every place the home view frames: counting only the player's, the Capital's and Silver
   Falls' cards in the Iron Ridge era kept the whole map, and Iron Ridge had no room for a label beside a side card. */
export const ownedSites = (game, list, open = null) => list.filter(s => s.id === 'capital' || s.id === open || !!game.towns[s.id]);
export function focusSites(list, id, { over = FOCUS_OVER, n = FOCUS_N } = {}) {
  const me = list.find(s => s.id === id);
  if (!me || list.length <= over) return null;
  const d = s => Math.hypot(s.at[0] - me.at[0], s.at[1] - me.at[1]);
  return list.slice().sort((a, b) => d(a) - d(b) || (a.id < b.id ? -1 : 1)).slice(0, n).map(s => s.id);
}

/* The goods a town's buildings make, in the goods list's order. */
export function makesOf(id) {
  const d = TOWNS[id], set = new Set(Object.keys(d.board.plots).map(p => BUILDINGS[p] && BUILDINGS[p].makes).filter(Boolean));
  return Object.keys(GOODS).filter(g => set.has(g));
}

/* What a town that is not open yet takes: [{ kind: 'wave', town, wave, done } | { kind: 'coins', coins, done } |
   { kind: 'deeds', deeds, have, done } (deeds the empire holds) | { kind: 'nodes', inst, name, nodes, have, done } (upgrades of one
   Capital building, Thunder Mesa's Rail Office) | { kind: 'with', town } (it opens with that town) | { kind: 'win', town } (winning that outpost opens it) |
   { kind: 'later' }], and ready: it can be founded now. The Capital lists Iron Ridge's wave and the coins. */
export function lockedRules(game, id) {
  if (id === 'capital') {
    const f = CAPITAL_DEF.found, from = game.towns[f.from];
    return {
      rules: [{ kind: 'wave', town: f.from, wave: f.wave, done: !!from && (from.bestWave || 0) >= f.wave }, { kind: 'coins', coins: f.coins, done: !!from && from.coins + 1e-9 >= f.coins }],
      ready: canFoundCapital(game), seen: !!capitalNext(game),
    };
  }
  const f = foundRule(game, id);
  if (f) {
    const from = game.towns[f.from];
    return {
      rules: [{ kind: 'wave', town: f.from, wave: f.wave, done: !!from && (from.bestWave || 0) >= f.wave },
        ...(f.deeds ? [{ kind: 'deeds', deeds: f.deeds, have: deedsOf(game), done: deedsOf(game) >= f.deeds }] : []),
        ...Object.entries(f.nodes || {}).map(([inst, n]) => ({ kind: 'nodes', inst, name: INSTITUTIONS.find(i => i.id === inst).name, nodes: n, have: nodesHeld(game, inst), done: nodesHeld(game, inst) >= n })),
        { kind: 'coins', coins: f.coins, done: !!from && from.coins + 1e-9 >= f.coins }],
      ready: canFound(game, id),
    };
  }
  const parent = TOWN_ORDER.find(t => TOWNS[t].outpost === id);
  if (parent) return { rules: [{ kind: 'with', town: parent }], ready: false };
  const opener = TOWN_ORDER.find(t => TOWNS[t].opens === id);
  if (opener) return { rules: [{ kind: 'win', town: opener }], ready: false };
  return { rules: [], ready: false };
}

/* A town's badges: { wave, best, won, vault (0 to 1), income (coins a second), inPlay, alert, short } where alert is
   'lost' (it lost its vault or its boss while away and holds its waves, and is not trying again by itself), 'retry' (Keep
   trying the boss is on and it waits for a tower to go up a level), 'retrying' (it plays back up to its boss), 'raided' (raiders broke in while the player
   was elsewhere, until the player goes there), 'vault' (its vault or stockpile is under half), 'short' (a workshop is short of goods; short names it and needs the
   input it has least of) or null. */
export function siteInfo(game, id, meter = null) {
  const t = game.towns[id];
  if (!t) return null;
  const v = t.vault || { hp: 1, max: 1 };
  const vault = v.max > 0 ? Math.max(0, Math.min(1, v.hp / v.max)) : 1;
  const short = Object.keys(t.starved || {}).find(b => t.starved[b] === true && t.level(b) > 0) || null;
  const ins = short && BUILDINGS[short] ? Object.entries(BUILDINGS[short].inputs || {}).filter(([g]) => !GOODS[g].grid || gridOf(t).share < 1) : [];
  const needs = ins.length ? ins.reduce((a, b) => ((t.goods[b[0]] || 0) / b[1] < (t.goods[a[0]] || 0) / a[1] ? b : a))[0] : null;
  return {
    wave: t.wave || 0, best: t.bestWave || 0, won: !!t.won, vault, inPlay: game.active === id,
    income: meter ? meter.income[id] || 0 : 0,
    alert: retryState(game, t) === 'again' ? 'retry' : retryState(game, t) === 'climb' ? 'retrying' : retryState(game, t) === 'stuck' || (t.waves && t.waves.autoHold) ? 'lost' : game.active !== id && (t.breaches || 0) > ((t.flags && t.flags.breachSeen) || 0) ? 'raided' : vault < .5 ? 'vault' : short ? 'short' : null, short, needs,
  };
}

/* What a town's waves are doing, the same words in every town (owner, 2026-11-20: "In map view it's hard to see the
   status of the waves in each city"): { state, timer, left, size, wave, raid }, where state is
     'fight'  a wave (or a won outpost's raid) is on the road: left raiders of size still to come or riding;
     'next'   counting down to the next wave: timer seconds;
     'raids'  a won outpost counting down to its next light raid (raid: seconds between raids);
     'hold'   its waves are held: by the player, or after a loss (needs: the player must go there; Keep trying the
              boss never holds, it plays the last wave it beat again);
     'wait'   out of play with no tower yet, so its clock waits for the player (src/core/defense.js, waitsAway).
   null for a place not open. */
export function siteState(game, id) {
  const t = game.towns[id];
  if (!t || !t.waves) return null;
  const ws = t.waves, raid = t.won ? (t.def.raid || 120) : 0, base = { wave: t.wave || 0, won: !!t.won, raid };
  if (ws.phase !== 'break') {
    const left = (ws.queue || []).length + (ws.foes || []).filter(f => f.hp > 0).length;
    return { ...base, state: 'fight', left, size: Math.max(left, ws.size || 0), timer: 0 };
  }
  // a town at its wall counts the upgrades its waves wait for (theme 3a, 8bc item 6: On hold in gray there beside a red
  // On hold after a loss, one word in two colors)
  if (ws.hold) return { ...base, state: 'hold', needs: !!needsYou(game, id), retry: retryState(game, t) === 'again', wall: atWall(t) && wallUpsDone(t) < WALL_UPS ? [wallUpsDone(t), WALL_UPS] : null, timer: ws.timer, left: 0, size: 0 };
  if (waitsAway(game, t)) return { ...base, state: 'wait', needs: true, timer: ws.timer, left: 0, size: 0 };
  return { ...base, state: t.won ? 'raids' : 'next', timer: Math.max(0, ws.timer), left: 0, size: 0 };
}

/* The outposts that make a good (an outpost's goods go to the towns that use them). */
const outpostsMaking = (game, g) => Object.values(game.towns).filter(o => isOutpost(o) && makesOf(o.id).includes(g)).map(o => o.id);

/* The open outposts that top a town up (src/core/economy.js, feed): [{ from, goods }] for each outpost that makes a
   good this town's buildings use, whether or not any has moved yet, in the order the towns open. A town's map card names
   them (clarity fix 8z: the Mesa's card named no line for Tar Seep's crude oil and rubber until a workshop ran low).
   An outpost has none. goods: the ones it makes now (a built maker there); later: [{ good, plot }] for a good whose
   maker there is not built yet (fix 3c item 1: Radium's card said "Glowrock sends pitchblende" while Glowrock had only
   its Bauxite Quarry, and its bar showed bauxite alone). */
export function outpostFeeds(game, id) {
  const t = game.towns[id];
  if (!t || isOutpost(t)) return [];
  const uses = new Set(); for (const b of Object.keys(TOWNS[id].board.plots)) for (const g of Object.keys((BUILDINGS[b] && BUILDINGS[b].inputs) || {})) uses.add(g);
  const makerOf = (o, g) => Object.keys(TOWNS[o].board.plots).find(p => BUILDINGS[p] && BUILDINGS[p].makes === g);
  return TOWN_ORDER.filter(o => o !== id && isOutpost(game.towns[o])).map(o => {
    const all = makesOf(o).filter(g => uses.has(g)), built = g => game.towns[o].level(makerOf(o, g)) > 0;
    return { from: o, goods: all.filter(built), later: all.filter(g => !built(g)).map(g => ({ good: g, plot: makerOf(o, g) })) };
  }).filter(x => x.goods.length || x.later.length);
}

/* Links that have carried goods: town to town by route (to.shipped) and outpost to town (to.drawn).
   [{ key: 'from>to', from, to, goods: [good], total }] sorted by key. */
export function mapRoutes(game) {
  const links = new Map();
  const add = (from, to, g, n) => {
    if (!(n > 0) || !game.towns[from] || from === to) return;
    const key = from + '>' + to, l = links.get(key) || { key, from, to, goods: [], total: 0 };
    if (!l.goods.includes(g)) l.goods.push(g);
    l.total += n; links.set(key, l);
  };
  for (const to of Object.values(game.towns)) {
    if (isOutpost(to)) continue;
    for (const [g, n] of Object.entries(to.shipped || {})) add(GOODS[g] && GOODS[g].town, to.id, g, n);
    for (const [g, n] of Object.entries(to.drawn || {})) {
      const from = outpostsMaking(game, g);
      for (const o of from) add(o, to.id, g, n / from.length);
    }
  }
  return [...links.values()].sort((a, b) => (a.key < b.key ? -1 : 1));
}

/* Coins earned by each town and goods moved on each link, as rates per second of simulated time. Sampled every
   SAMPLE simulated seconds and smoothed, so a catch-up after time away counts at its real pace. A town whose charter
   starts it over (its lifetime drops) starts again from there. */
export const SAMPLE = 2;
export class FlowMeter {
  constructor() { this.last = null; this.income = {}; this.flow = {}; }
  snap(game) {
    const life = {}, moved = {};
    for (const [id, t] of Object.entries(game.towns)) life[id] = t.lifetime || 0;
    for (const l of mapRoutes(game)) moved[l.key] = l.total;
    return { t: game.clock.t, life, moved };
  }
  /* Call as often as you like; it samples once SAMPLE simulated seconds have passed. Returns true when it did. */
  update(game) {
    if (this.last && game.clock.t - this.last.t < SAMPLE) return false; // (the snapshot walks every route: not every frame)
    const now = this.snap(game);
    if (!this.last) { this.last = now; return false; }
    const secs = now.t - this.last.t;
    // a short wait weighs less than a long one (a catch-up of an hour replaces the old rate outright)
    const k = Math.min(1, secs / (SAMPLE * 4));
    const rate = (a, b) => Math.max(0, (a - (b || 0)) / secs);
    for (const [id, n] of Object.entries(now.life)) {
      const was = this.last.life[id];
      const r = was === undefined || n < was ? 0 : rate(n, was);
      this.income[id] = this.income[id] === undefined || n < (was ?? 0) ? r : this.income[id] + (r - this.income[id]) * k;
    }
    for (const [key, n] of Object.entries(now.moved)) {
      const r = rate(n, this.last.moved[key]);
      this.flow[key] = this.flow[key] === undefined ? r : this.flow[key] + (r - this.flow[key]) * k;
    }
    for (const key of Object.keys(this.flow)) if (!(key in now.moved)) delete this.flow[key];
    this.last = now;
    return true;
  }
  get total() { return Object.values(this.income).reduce((a, b) => a + b, 0); }
}

/* A route's wagons: none while nothing moves, then one more for each doubling of the goods a second, up to 6; they
   roll faster as the route gets busier. speed is in map units a second. */
export function wagonsFor(rate) {
  if (!(rate > .01)) return { count: 0, speed: 0 };
  return { count: Math.min(6, 1 + Math.floor(Math.log2(1 + rate))), speed: .9 + Math.min(1.1, rate * .08) };
}
