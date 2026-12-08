/* The old-save bonus (PLAN.md M7, Old-save bonus): a player who played the old game on this device starts a new game
   with a few deeds, read once from the old game's lifetime coins. The interface reads the old save (src/ui/storage.js,
   readOldCoins; the old key is read, never written) and calls grantPioneer on the first game this device plays after the release, new or loaded.
   Empire-wide state: game.shared.pioneer = { deeds } (0 before it is given, and in a game with no old save; a missing
   entry reads as 0, since a loaded game's shared parts are always objects).
   The Convention starts a new life without it: the deeds it gave are in the deeds the call turned into Legacy. */
import { applyAll } from './charter.js';
import { PIONEER } from '../data/perks.js';

/* Deeds for the old game's lifetime coins: one for each tenfold past PIONEER.from, at most PIONEER.most. */
export function pioneerDeeds(coins) {
  const c = Number(coins);
  if (!isFinite(c) || c < PIONEER.from) return 0;
  return Math.min(PIONEER.most, 1 + Math.floor(Math.log10(c / PIONEER.from) + 1e-9));
}

/* Give a new game its deeds. Returns the deeds given (0 when none, or when this game already has them). */
export function grantPioneer(game, coins) {
  const n = pioneerDeeds(coins);
  if (n < 1 || pioneerHeld(game) > 0) return 0;
  game.shared.pioneer = { deeds: n };
  game.shared.charter.deeds += n;
  applyAll(game);
  game.bus.emit('pioneer:grant', { deeds: n });
  return n;
}

export const pioneerHeld = game => (game.shared.pioneer && game.shared.pioneer.deeds) || 0;
