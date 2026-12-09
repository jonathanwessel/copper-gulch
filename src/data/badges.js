/* Badges (GDD.md, Badges; PLAN.md M7, Juice and extras part 5): marks of what the player has done, kept for good, through
   every charter and the Convention. The game's missions are the goal strip's goals; badges are the few big moments.
     group: where the Menu sheet lists it (BADGE_GROUPS).   name: its label there.
     done:  what the player did, in the banner and on its line once earned ("You beat the war wagon").
     how:   what earns it, on its line while not earned ("Beat the war wagon").
     label: its name on that line where a chip of another group has the same name ("Iron Ridge charter").
     hidden: listed only once earned (Pioneer: only a player of the old game can earn it).
   What earns each one is read from the game (src/core/badges.js, earnedNow), except "Perfect boss wave", which is told
   at the end of the wave (the wave's raiders that got through are not kept after it). */
import { FOES } from './foes.js';
import { TOWNS } from './towns/index.js';
import { CONVENTION } from './convention.js';

export const BADGE_GROUPS = [
  { id: 'boss', name: 'Bosses beaten' },
  { id: 'town', name: 'Towns founded' },
  { id: 'charter', name: 'Charters signed' },
  { id: 'feat', name: 'Feats' },
];

// the bosses in the order a player meets them (Dry Creek, the Gulch, the Ridge, the Falls, the Mesa's sky, Radium Springs)
const BOSSES = ['bandits', 'wagon', 'train', 'steamer', 'skypirate', 'giant'];
// the towns a player founds, in order; the Gulch opens by winning Dry Creek (fresh-eyes read of the first badges build:
// with a Copper Gulch chip under Charters signed and none under Towns founded the list read as broken)
const FOUNDED = ['gulch', 'ridge', 'capital', 'falls', 'mesa', 'radium'];
const CHARTERED = ['gulch', 'ridge', 'falls', 'mesa', 'radium'];
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);

export const BADGES = [
  ...BOSSES.map(k => ({ id: 'boss:' + k, group: 'boss', boss: k, name: FOES[k].name, done: 'You beat the ' + lower(FOES[k].name), how: 'Beat the ' + lower(FOES[k].name) })),
  ...FOUNDED.map(id => id === 'capital'
    ? { id: 'town:capital', group: 'town', town: 'capital', name: 'The Capital', done: 'You built the Capital', how: 'Build the Capital' }
    : id === 'gulch'
      ? { id: 'town:gulch', group: 'town', town: 'gulch', name: TOWNS.gulch.name, done: 'You opened Copper Gulch', how: 'Win Dry Creek to open Copper Gulch' }
      : { id: 'town:' + id, group: 'town', town: id, name: TOWNS[id].name, done: 'You founded ' + TOWNS[id].name, how: 'Found ' + TOWNS[id].name }),
  ...CHARTERED.map(id => ({ id: 'charter:' + id, group: 'charter', town: id, name: TOWNS[id].name, label: TOWNS[id].name + ' charter', done: 'You signed a charter in ' + TOWNS[id].name, how: 'Sign a charter in ' + TOWNS[id].name + '. Charters open later in the game' })),
  { id: 'clean', group: 'feat', name: 'Perfect boss wave', done: 'You beat a boss wave with no raider getting through', how: 'Beat a boss wave with no raider getting through' },
  { id: 'convention', group: 'feat', name: 'The Convention', done: 'You can call the Convention', how: 'Reach wave ' + CONVENTION.wave + ' in Radium Springs and hold ' + CONVENTION.deeds + ' deeds' },
  { id: 'pioneer', group: 'feat', name: 'Pioneer', done: 'You played the old Copper Gulch', how: 'Play the old Copper Gulch', hidden: true },
];
export const BADGE = Object.fromEntries(BADGES.map(b => [b.id, b]));
