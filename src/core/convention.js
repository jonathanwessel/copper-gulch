/* The Convention (GDD.md, The Convention; PLAN.md M7, the top layer part 2a2). Pure: no DOM, no three.js, no Math.random.
   Once Radium Springs stands past its wave CONVENTION.wave and the empire holds CONVENTION.deeds deeds, the Convention is offered. Calling it pays
   1 Legacy for every CONVENTION.perDeeds deeds held and starts the whole empire over in Dry Creek, in place (the
   interface and the bus keep their reference to the game).
   It resets: every town and outpost, the Capital and its contracts, Influence, the Empire tree, laws, shares, the
   Airfield, the purse, deeds and the deed perk picks, and the goal strip (it leads the new life from Dry Creek again).
   It keeps: Legacy, the explainers seen (game.shared.seen), the badges (game.shared.badges, src/core/badges.js), the
   game's stats and clock, and the settings (those live outside the game, in the interface's own options).
   Each Legacy adds CONVENTION.income to the coins earned in every town, added up as deeds are, as the named source "Legacy".
   Each new life plays on its own random stream (the seed gets the life's number), so it never replays the last one.
   Empire-wide state: game.shared.legacy = { held, calls, offered, last: { deeds, legacy, at } | null }.
   Events: 'convention:offer' { deeds } (once a life, the first step it is offered), 'convention:call' { deeds, legacy, held }. */
import { CONVENTION } from '../data/convention.js';
import { Game } from './game.js';

// picks and favors belong to the Legacy perks (src/core/legacy.js): each life starts with none
const fresh = () => ({ held: 0, calls: 0, offered: false, last: null, picks: {}, favors: false });
const L = game => game.shared.legacy || (game.shared.legacy = fresh());

export const legacyHeld = game => (game.shared.legacy && game.shared.legacy.held) || 0;
const deedsNow = game => (game.shared.charter && game.shared.charter.deeds) || 0;
/* Legacy a call would pay now (0: not offered). */
export const legacyFor = game => conventionOffered(game) ? Math.floor(deedsNow(game) / CONVENTION.perDeeds) : 0;
/* The deeds that pay the next Legacy after the ones held now. */
export const nextLegacyDeeds = game => (Math.floor(deedsNow(game) / CONVENTION.perDeeds) + 1) * CONVENTION.perDeeds;
/* The Convention can be called: its town stands and the empire holds enough deeds. */
export const conventionOffered = game => { const t = game.towns[CONVENTION.town]; return !!t && Math.max(t.bestWave || 0, t.record || 0) >= CONVENTION.wave && deedsNow(game) >= CONVENTION.deeds; };
/* The coins multiplier Legacy gives every town. */
export const legacyMul = held => 1 + CONVENTION.income * Math.max(0, held || 0);

/* Put Legacy on one town's stats. Safe to run again: it sets, never adds. */
export function applyLegacy(game, town) {
  if (!town || !town.mods) return;
  town.mods.set('income', 'Legacy', { mul: legacyMul(legacyHeld(game)) });
  // and the deeds its waves pay (M7 part 3b: src/core/charter.js deedStep reads the stat)
  town.mods.set('deeds', 'Legacy', { mul: legacyDeedMul(legacyHeld(game)) });
}
/* The deeds multiplier Legacy gives every town's waves (CONVENTION.waveDeeds a Legacy, added up). */
export const legacyDeedMul = held => 1 + CONVENTION.waveDeeds * Math.max(0, held || 0);

/* Call the Convention: pays the Legacy, then starts the empire over in place. Returns the Legacy paid (0: not offered).
   The interface backs the save up before it calls this (src/ui/storage.js, backupSave). */
export function callConvention(game) {
  const paid = legacyFor(game);
  if (paid < 1) return 0;
  const deeds = deedsNow(game), old = L(game);
  const legacy = { held: old.held + paid, calls: old.calls + 1, offered: false, last: { deeds, legacy: paid, at: game.stats.steps }, picks: {}, favors: false };
  const seen = JSON.parse(JSON.stringify(game.shared.seen || {}));
  // badges are kept for good (src/core/badges.js)
  const badges = JSON.parse(JSON.stringify(game.shared.badges || { got: {} }));
  // the seed of the first life stays as it was; each later life adds its number, so its dice are its own
  const base = String(game.seed).replace(/~\d+$/, '');
  const next = new Game({ seed: base + '~' + legacy.calls, systems: game.systems, defs: game.defs });
  const keep = { bus: game.bus, systems: game.systems, defs: game.defs, clock: game.clock, stats: game.stats };
  // every own property, hidden ones too (the Empire tree's game.mods is not enumerable), so nothing of the old life stays
  for (const k of Object.getOwnPropertyNames(game)) delete game[k];
  Object.defineProperties(game, Object.getOwnPropertyDescriptors(next));
  Object.assign(game, keep);
  game.shared.seen = seen;
  game.shared.badges = badges;
  game.shared.legacy = legacy;
  game.addTown(CONVENTION.start);
  game.bus.emit('convention:call', { deeds, legacy: paid, held: legacy.held });
  return paid;
}

export const convention = {
  id: 'convention',
  setup(game) { if (!game.shared.legacy) game.shared.legacy = fresh(); },
  init(town, game) { applyLegacy(game, town); },
  load(town, game) {
    const l = L(game);
    l.held = Math.max(0, Math.floor(l.held || 0)); l.calls = Math.max(0, Math.floor(l.calls || 0)); l.offered = !!l.offered; l.last = l.last || null;
    applyLegacy(game, town);
  },
  // tell the offer once a life, the first step it stands
  tick(dt, game) {
    const l = L(game);
    if (l.offered || !conventionOffered(game)) return;
    l.offered = true;
    game.bus.emit('convention:offer', { deeds: deedsNow(game) });
  },
};
