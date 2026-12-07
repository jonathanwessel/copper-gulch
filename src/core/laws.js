/* Laws (GDD.md, Laws; PLAN.md M7, the top layer part 1). Pure: no DOM, no three.js, no Math.random.
   Three pairs (src/data/laws.js). A pair opens once its town has beaten its wave (Thunder Mesa's 20, 30 and 40), and the
   Capital stands.
   The player picks one side of an open pair on the Capital's Laws tab (a second tap picks); the pick stays, since only
   the Convention (M7 part 2a) will clear the laws. A picked side puts each of its effects on every town's and outpost's
   stats as a named source (the side's name: "Free Market"), so the explain view lists it and the stat's cap holds it;
   a town founded later gets the laws at once.
   Empire-wide state: game.shared.laws = { picked: { pair id: 'a' | 'b' }, seen: [pair ids whose opening was told] }.
   Charters keep it.
   Events: 'laws:open' { pair } (once a pair, the first step it is open, one pair a step), 'law:pick' { pair, side, name }.
   Nothing but the player picks: Auto and the goal strip never do (players stay in control). */
import { LAWS, LAW } from '../data/laws.js';
import { capitalOpen } from './capital.js';
import { vaultMax } from './defense.js';

const L = game => game.shared.laws;
/* A pair is open: its town is founded, its best wave is at least the pair's, and the Capital stands. Once open it stays
   open (seen), so the town's charter, which starts its waves over, never takes a pair away. */
export function lawOpen(game, id) {
  const law = LAW[id], o = law && law.opens, t = o && game.towns[o.town];
  if (!law || !capitalOpen(game)) return false;
  if (game.shared.laws && game.shared.laws.seen.includes(id)) return true;
  return !!t && Math.max(t.bestWave || 0, t.record || 0) >= o.wave;
}
/* The side picked in a pair ('a' or 'b'), or null. */
export const lawPicked = (game, id) => (game.shared.laws && game.shared.laws.picked[id]) || null;
/* The pairs that are open now, in order. */
export const openLaws = game => LAWS.filter(l => lawOpen(game, l.id));
/* The Laws tab shows once the first pair opens. */
export const lawsShown = game => !!game.shared.laws && openLaws(game).length > 0;
/* An open pair with no pick yet (the Capital's dot on its Laws tab). */
export const lawsCall = game => !!game.shared.laws && openLaws(game).some(l => !lawPicked(game, l.id));
/* The next pair to open: { law, town, wave } or null once every pair is open. */
export function nextLaw(game) {
  const l = LAWS.find(x => !lawOpen(game, x.id));
  return l ? { law: l, town: l.opens.town, wave: l.opens.wave } : null;
}

/* Why a side cannot be picked now: 'closed', 'done' (the pair has a pick), 'side' (no such side), or null. */
export function pickBlock(game, id, side) {
  if (!LAW[id] || !game.shared.laws || !lawOpen(game, id)) return 'closed';
  if (lawPicked(game, id)) return 'done';
  if (side !== 'a' && side !== 'b') return 'side';
  return null;
}
export function pickLaw(game, id, side) {
  if (pickBlock(game, id, side)) return false;
  L(game).picked[id] = side;
  applyAllLaws(game);
  // a smaller vault never holds more than it can take
  for (const t of Object.values(game.towns)) if (t.vault && t.waves) t.vault.hp = Math.min(t.vault.hp, vaultMax(t));
  game.bus.emit('law:pick', { pair: id, side, name: LAW[id][side].name });
  return true;
}

/* Every stat any law can touch, so a source is cleared when its side is not picked (after the Convention, M7). */
const STATS = [...new Set(LAWS.flatMap(l => ['a', 'b'].flatMap(s => l[s].effects.map(e => e.stat))))];
/* Put the laws on one town's stats. Safe to run again: it sets, never adds. */
export function applyLaws(game, town) {
  if (!town || !town.mods) return;
  const picked = (game.shared.laws && game.shared.laws.picked) || {};
  for (const law of LAWS) for (const s of ['a', 'b']) {
    const side = law[s], on = picked[law.id] === s, f = {};
    for (const e of side.effects) f[e.stat] = (f[e.stat] || 1) * e.mul;
    for (const st of STATS) town.mods.set(st, side.name, { mul: on ? (f[st] || 1) : 1 });
  }
}
export function applyAllLaws(game) { for (const t of Object.values(game.towns)) applyLaws(game, t); }

export const laws = {
  id: 'laws',
  setup(game) { if (!game.shared.laws) game.shared.laws = { picked: {}, seen: [] }; },
  init(town, game) { applyLaws(game, town); },
  load(town, game) {
    if (!game.shared.laws) game.shared.laws = { picked: {}, seen: [] };
    const s = L(game);
    s.picked = Object.fromEntries(Object.entries(s.picked || {}).filter(([id, v]) => LAW[id] && (v === 'a' || v === 'b')));
    s.seen = (s.seen || []).filter(id => LAW[id]);
    applyLaws(game, town);
  },
  // tell each pair's opening once, one pair a step (a save past two openings tells them one after the other)
  tick(dt, game) {
    const s = L(game);
    for (const l of LAWS) {
      if (s.seen.includes(l.id) || !lawOpen(game, l.id)) continue; // lawOpen is true for a seen pair, so seen goes first
      s.seen.push(l.id);
      game.bus.emit('laws:open', { pair: l.id });
      break;
    }
  },
};
