/* Founding new towns (GDD.md, Towns and eras). A later town names in its data what founding it takes
   (town.def.found): the town that pays (from), the best wave that town must have reached (wave) and the coins it pays
   (coins), and for some the deeds the empire must hold (deeds; they are kept, not spent). It shows as a locked town
   button once the paying town's best wave reaches `shows`. Founding opens the town and its outpost (town.def.outpost).
   The paying town held its waves to save the price (the goal strip asks for that), so founding starts them again
   (Evaluation 2, 2026-11-19: the newcomer bot played the new town for an hour while the Gulch sat on hold behind it).
   A hold from a loss (autoHold) stays: that one waits for the player to come back.
   Events: 'town:found' { town, from, coins, resumed }. */
import { TOWNS, TOWN_ORDER } from '../data/towns/index.js';
import { setHold } from './defense.js';
// the founding rule with the Legacy picks on it (M7 part 2b): every reader of a town's wave or deeds goes through it
import { foundRule } from './legacy.js';
export { foundRule };

/* Deeds the empire holds (game.shared.charter, src/core/charter.js), read here without importing the charter system. */
export const deedsOf = game => (game.shared && game.shared.charter && game.shared.charter.deeds) || 0;
const deedsOk = (game, f) => !f.deeds || deedsOf(game) >= f.deeds;
/* Empire tree upgrades bought in one institution (game.shared.tree, src/core/tree.js), read here without importing it.
   A town that names nodes ({ transport: 3 }, Thunder Mesa) needs that many upgrades of each before it can be founded. */
export const nodesHeld = (game, id) => (game.shared && game.shared.tree && game.shared.tree.nodes && game.shared.tree.nodes[id]) || 0;
const nodesOk = (game, f) => !f.nodes || Object.entries(f.nodes).every(([id, n]) => nodesHeld(game, id) >= n);

/* Towns not yet open whose founding the player can see: [{ id, from, wave, coins, ready, short }]. */
export function nextTowns(game) {
  const out = [];
  for (const id of TOWN_ORDER) {
    const f = foundRule(game, id);
    if (!f || game.towns[id]) continue;
    const from = game.towns[f.from];
    if (!from || (from.bestWave || 0) < (f.shows ?? f.wave)) continue;
    out.push({ id, ...f, waveOk: from.bestWave >= f.wave, coinsOk: from.coins + 1e-9 >= f.coins, deedsOk: deedsOk(game, f), nodesOk: nodesOk(game, f), ready: canFound(game, id) });
  }
  return out;
}

/* Can the player found this town now? */
export function canFound(game, id) {
  const f = TOWNS[id] && foundRule(game, id), from = f && game.towns[f.from];
  return !!(f && from && !game.towns[id] && from.bestWave >= f.wave && from.coins + 1e-9 >= f.coins && deedsOk(game, f) && nodesOk(game, f));
}

/* Found it: the paying town pays, the town and its outpost open. Returns the new town, or null. */
export function foundTown(game, id) {
  if (!canFound(game, id)) return null;
  const d = TOWNS[id], from = game.towns[d.found.from];
  from.coins -= d.found.coins;
  const t = game.addTown(id);
  if (d.outpost && TOWNS[d.outpost] && !game.towns[d.outpost]) game.addTown(d.outpost);
  const resumed = !!(from.waves && from.waves.hold && !from.waves.autoHold);
  if (resumed) setHold(game, from, false);
  game.bus.emit('town:found', { town: id, from: from.id, coins: d.found.coins, resumed });
  return t;
}
