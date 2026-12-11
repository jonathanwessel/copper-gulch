/* Legacy perks (GDD.md, The Convention; PLAN.md M7, the top layer part 2b). Pure: no DOM, no three.js, no Math.random.
   Pairs in src/data/legacy.js. Once the empire holds a pair's `need` Legacy (game.shared.legacy.held, src/core/
   convention.js), the player picks one side; the pick stays for the rest of the life. callConvention builds a fresh
   game.shared.legacy with no picks, so each new life picks again.
   Empire-wide state: game.shared.legacy.picks = { pairId: 'a' | 'b' }, and favors: true once Old Favors paid its
   Influence in this life.
   The founding rules every screen and bot reads go through foundRule (one state, one source): the founding card, the map
   card, the goal strip and canFound all show the same wave and deeds.
   Events: 'legacy:pick' { id, side }. */
import { LEGACY_PERKS, LEGACY_PERK } from '../data/legacy.js';
import { TOWNS, TOWN_ORDER } from '../data/towns/index.js';
import { capitalOpen, capitalOf } from './capital.js';


const L = game => (game.shared && game.shared.legacy) || null;
const held = game => { const l = L(game); return (l && l.held) || 0; };
/* The side picked of one pair in this life, or null. */
export const legacyPick = (game, id) => { const l = L(game); return (l && l.picks && l.picks[id]) || null; };
/* The effect of the side picked of one pair, or null. */
const picked = (game, id) => { const s = legacyPick(game, id); return s ? LEGACY_PERK[id][s] : null; };

/* A pair's state: 'locked' (too little Legacy), 'open' (pick a side), or the side picked. */
export function legacyState(game, id) {
  const p = LEGACY_PERK[id], s = legacyPick(game, id);
  if (s) return s;
  return held(game) >= p.need ? 'open' : 'locked';
}
/* Pairs waiting for a pick in this life. */
export const legacyToPick = game => LEGACY_PERKS.filter(p => legacyState(game, p.id) === 'open').length;

/* Pick one side. Returns true when picked. The Capital's side acts at once if the Capital already stands. */
export function pickLegacy(game, id, side) {
  if (!LEGACY_PERK[id] || (side !== 'a' && side !== 'b') || legacyState(game, id) !== 'open') return false;
  const l = L(game);
  l.picks = { ...(l.picks || {}), [id]: side };
  game.bus.emit('legacy:pick', { id, side });
  applyCapitalPerks(game);
  for (const t of Object.values(game.towns || {})) applyLegacyDeeds(game, t);
  return true;
}

/* A side that pays more deeds from waves (Land Claims, M7 part 3c): a named source on the town's `deeds` stat, under the
   side's own name, so the explain view and the charter section show it. Safe to run any time: it sets what is picked and
   takes off what is not. */
export function applyLegacyDeeds(game, town) {
  if (!town || !town.mods) return;
  for (const p of LEGACY_PERKS) for (const s of ['a', 'b']) {
    const x = p[s];
    if (x.deeds) town.mods.set('deeds', x.name, { mul: legacyPick(game, p.id) === s ? 1 + x.deeds : 1 });
  }
}
/* The share more deeds from waves the picked sides give (0 with none). */
export const legacyPickDeeds = game => LEGACY_PERKS.reduce((n, p) => { const x = picked(game, p.id); return n + ((x && x.deeds) || 0); }, 0);
/* The picked side that pays more deeds from waves, or null. */
export const legacyDeedsPick = game => { for (const p of LEGACY_PERKS) { const x = picked(game, p.id); if (x && x.deeds) return x; } return null; };

/* What founding a town takes in this life: its data's found rule, with the Legacy picks on it. null for a town that is
   never founded (an outpost, Dry Creek). Every reader of a town's founding wave or deeds goes through here. */
// picks: the picks to read in place of this life's ({ pairId: side }), so foundExample asks what a side would do
export function foundRule(game, id, picks = null) {
  const f = TOWNS[id] && TOWNS[id].found;
  if (!f) return null;
  let out = f;
  for (const p of LEGACY_PERKS) {
    const s = picks ? picks[p.id] : legacyPick(game, p.id), x = s ? p[s] : null;
    if (!x || !x.found) continue;
    out = { ...out };
    if (x.found.wave) {
      out.wave = Math.max(1, out.wave - x.found.wave);
      out.shows = Math.min(out.shows ?? out.wave, out.wave);
    }
    if (x.found.deeds && out.deeds) out.deeds = Math.ceil(out.deeds * x.found.deeds);
  }
  return out;
}

/* A worked example of a side that changes a founding wave (Old Trails, Words theme 5: its one line read two ways in four
   wordings, so the pick shows what it does to a real town). The next town in order not yet founded, with the wave it
   needs in the town that pays for it with this side picked and without, both from foundRule (one source):
   { town, from, wave, base, coins, deeds } (the price it still needs, so the example says the wave is not the whole gate:
   fix 3j part 2 item 7, "Save coins to open Iron Ridge" at wave 38 read as the perk doing nothing). null when the side
   changes no wave or every town is founded. */
export function foundExample(game, pairId, side) {
  const p = LEGACY_PERK[pairId], x = p && p[side];
  if (!x || !x.found || !x.found.wave) return null;
  const mine = (L(game) && L(game).picks) || {};
  for (const id of TOWN_ORDER) {
    if (!TOWNS[id] || !TOWNS[id].found || (game.towns && game.towns[id])) continue;
    const without = foundRule(game, id, { ...mine, [pairId]: null }), withIt = foundRule(game, id, { ...mine, [pairId]: side });
    return { town: TOWNS[id].name, from: TOWNS[withIt.from].name, wave: withIt.wave, base: without.wave, coins: withIt.coins || 0, deeds: withIt.deeds || 0 };
  }
  return null;
}

/* The Capital's Influence (Old Favors, once a life). Safe to run every step: it does only what is still missing.
   Capital Plans' share off every upgrade is read where a price is (nodeOff in src/core/tree.js). */
export function applyCapitalPerks(game) {
  if (!game.shared || !game.shared.tree || !game.shared.capital || !capitalOpen(game)) return;
  const l = L(game);
  if (!l) return;
  for (const p of LEGACY_PERKS) {
    const x = picked(game, p.id);
    if (!x) continue;
    if (x.influence && !l.favors) {
      l.favors = true;
      capitalOf(game).influence += x.influence;
    }
  }
}

export const legacy = {
  id: 'legacy',
  setup(game) { const l = L(game); if (l) { if (!l.picks) l.picks = {}; l.favors = !!l.favors; } },
  init(town, game) { applyLegacyDeeds(game, town); },
  load(town, game) {
    const l = L(game);
    if (!l) return;
    const picks = {};
    for (const [id, s] of Object.entries(l.picks || {})) if (LEGACY_PERK[id] && (s === 'a' || s === 'b')) picks[id] = s;
    l.picks = picks; l.favors = !!l.favors;
    applyLegacyDeeds(game, town);
  },
  tick(dt, game) { applyCapitalPerks(game); },
};
