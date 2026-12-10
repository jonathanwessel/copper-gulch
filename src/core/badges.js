/* Badges (GDD.md, Badges; PLAN.md M7, Juice and extras part 5). Pure: no DOM, no three.js, no Math.random.
   A badge is earned once and kept for good: a charter starts only a town over, and the Convention carries
   game.shared.badges into the new life (src/core/convention.js).
   What earns each badge is read from the game's own state (earnedNow), so a save from before badges gets every badge
   its state shows when it loads, quietly, by the same rule the game uses as it plays. The one badge the state cannot
   show, a boss wave beaten with no raider through, is told by the wave's end (src/core/defense.js, 'wave:clear' with
   clean and boss), since a wave's raiders that got through are not kept after it.
   Empire-wide state: game.shared.badges = { got: { id: step it was earned } }.
   Events: 'badge' { id, n } (n: badges held now), never while a save loads. */
import { BADGES, BADGE, BADGE_GROUPS } from '../data/badges.js';
import { wavesOf, bossKind } from './defense.js';
import { conventionOffered } from './convention.js';
import { pioneerHeld } from './pioneer.js';

export const CHECK_EVERY = 8;
const S = game => game.shared.badges || (game.shared.badges = { got: {} });
const got = game => { const s = S(game); return s.got || (s.got = {}); };
export const hasBadge = (game, id) => !!(game.shared.badges && game.shared.badges.got && game.shared.badges.got[id]);
export const badgeCount = game => Object.keys((game.shared.badges && game.shared.badges.got) || {}).filter(id => BADGE[id]).length;
/* The badges a game has not earned yet (ids), Pioneer left out unless asked for (only the old game's players earn it). */
export const badgesLeft = (game, { pioneer = false } = {}) => BADGES.filter(b => (pioneer || b.id !== 'pioneer') && !hasBadge(game, b.id)).map(b => b.id);

/* The banner a new badge shows, with the name its chip on the Menu wears ("New badge, War wagon. You beat the war
   wagon."; fresh-eyes read of the first badges build: without the name a player could not match it to its chip). */
export const badgeBanner = id => 'New badge. ' + (BADGE[id].label || BADGE[id].name) + '. ' + BADGE[id].done + '.';
/* What each badge earned says, in the order they came (the Badges card says its first few: the third fresh-eyes read
   could not tell a bare "War wagon" was a boss beaten, nor which Copper Gulch badge was meant). */
export function badgeDones(game) {
  const g = (game.shared.badges && game.shared.badges.got) || {};
  return Object.keys(g).filter(id => BADGE[id]).sort((a, b) => g[a] - g[b] || BADGES.indexOf(BADGE[a]) - BADGES.indexOf(BADGE[b])).map(id => BADGE[id].done);
}
/* The names of the badges earned, in the order they came. */
export function badgeNames(game) {
  const g = (game.shared.badges && game.shared.badges.got) || {};
  return Object.keys(g).filter(id => BADGE[id]).sort((a, b) => g[a] - g[b] || BADGES.indexOf(BADGE[a]) - BADGES.indexOf(BADGE[b])).map(id => BADGE[id].label || BADGE[id].name);
}
/* The line under the Menu's badges for one chip: what the player did once earned, what earns it before. */
export const badgeLine = (game, id) => hasBadge(game, id) ? BADGE[id].done + '.' : 'Not yet. ' + BADGE[id].how + '.';
/* The chip the line shows before any tap: the first badge in the list not earned yet (the next to go for), else the first. */
export const badgeFirstOpen = game => { const rows = badgeRows(game).flatMap(gr => gr.badges); return (rows.find(b => !b.got) || rows[0] || {}).id || null; };
/* The line of the first badge earned ("You beat the bandit wagon"), '' with none. */
export function firstBadgeLine(game) {
  const g = (game.shared.badges && game.shared.badges.got) || {};
  const ids = Object.keys(g).filter(id => BADGE[id]).sort((a, b) => g[a] - g[b] || BADGES.indexOf(BADGE[a]) - BADGES.indexOf(BADGE[b]));
  return ids.length ? BADGE[ids[0]].done : '';
}
/* What the Menu's Badges section shows: per group, its badges with got true or false. A hidden badge (Pioneer) is
   listed only once earned, and a group with nothing to list is left out. */
export function badgeRows(game) {
  return BADGE_GROUPS.map(gr => ({ ...gr, badges: BADGES.filter(b => b.group === gr.id && (!b.hidden || hasBadge(game, b.id))).map(b => ({ id: b.id, name: b.name, got: hasBadge(game, b.id) })) }))
    .filter(gr => gr.badges.length);
}
/* Badges listed on the Menu (hidden ones only once earned): { got, of }. */
export function badgeTally(game) {
  const rows = badgeRows(game).flatMap(gr => gr.badges);
  return { got: rows.filter(b => b.got).length, of: rows.length };
}

/* The boss kinds a town has beaten: one for each boss wave up to its best wave, or its record from before its last
   charter (boss waves are gates: a town is past a boss wave only once its boss fell). */
export function bossesBeaten(town) {
  const best = Math.max(town.bestWave || 0, town.record || 0), W = wavesOf(town), out = new Set();
  if (!(best > 0)) return out;
  if (W.bosses) { for (const w of W.bosses) if (w <= best) out.add(bossKind(town, w)); }
  else if (W.boss > 0) for (let w = W.boss; w <= best; w += W.boss) out.add(bossKind(town, w));
  return out;
}

/* Every badge the game's state shows as earned now (ids). */
export function earnedNow(game) {
  const out = [];
  for (const t of Object.values(game.towns)) {
    for (const k of bossesBeaten(t)) if (BADGE['boss:' + k]) out.push('boss:' + k);
    if (BADGE['town:' + t.id]) out.push('town:' + t.id);
    if ((t.charters || 0) > 0 && BADGE['charter:' + t.id]) out.push('charter:' + t.id);
  }
  // Copper Gulch opens only once Dry Creek's bandit wagon falls, so a game with the Gulch has beaten it, even one that
  // never held Dry Creek (a test start in a later town): the Menu said "Bandit wagon. Not yet." beside the Gulch's and
  // the Ridge's bosses beaten (Evaluation 3 fix 3b item 1)
  if (game.towns.gulch && BADGE['boss:bandits']) out.push('boss:bandits');
  if (game.shared.capital && game.shared.capital.open) out.push('town:capital');
  const l = game.shared.legacy;
  if ((l && (l.offered || l.calls > 0)) || (game.shared.charter && conventionOffered(game))) out.push('convention');
  if (pioneerHeld(game) > 0) out.push('pioneer');
  return out;
}

/* Give a badge. Returns true when it is new. quiet: no event (a save loading). */
export function earnBadge(game, id, quiet = false) {
  if (!BADGE[id] || hasBadge(game, id)) return false;
  got(game)[id] = Math.max(1, (game.stats && game.stats.steps) || 0);
  if (!quiet) game.bus.emit('badge', { id, n: badgeCount(game) });
  return true;
}

/* Give every badge the state shows. Returns the ids given. */
export function checkBadges(game, quiet = false) {
  const given = [];
  for (const id of earnedNow(game)) if (earnBadge(game, id, quiet)) given.push(id);
  return given;
}

export const badges = {
  id: 'badges',
  setup(game) {
    S(game); got(game);
    // the bus outlives a Convention's new life (src/core/convention.js keeps it), and so does this game object
    game.bus.on('wave:clear', e => { if (e.clean && e.boss) earnBadge(game, 'clean'); });
  },
  load(town, game) { got(game); checkBadges(game, true); },
  // every CHECK_EVERY steps (2 sec): the state it reads moves at the pace of waves and foundings. Time away's coarse
  // chunks do not count steps, so what they earned is given at the next step that checks.
  tick(dt, game) { if (((game.stats && game.stats.steps) || 0) % CHECK_EVERY === 0) checkBadges(game); },
};
