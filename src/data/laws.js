/* Laws (GDD.md, Institutions and the Empire tree, Laws; PLAN.md M7, the top layer part 1). Three pairs, picked at the
   Capital's Laws tab: once a pair opens, the player picks one side, and it stays (only the Convention, M7 part 2a, will
   clear the laws). Each side helps every town and outpost in one way and costs it in another, so the pick follows how
   the empire plays, not a bigger number. Each effect is a named source on a stat (the side's name, so the explain
   view shows "Free Market"), inside the stat's published cap (src/core/mods.js).
   opens: { town, wave } the pair opens once that town is founded and its best wave is at least `wave` (0: founded).
          The pairs open one at a time through the Thunder Mesa era (the bots found it at 10-11 h, beat its pirate
          airship at wave 20 within the hour and reach wave 40 near 11.5 h, then found Radium Springs at 13-14 h), so
          each choice comes with something new to do and never all three on one screen at once. Not at the founding:
          Tar Seep, the airships, the Airfield and the Stock Exchange all come then, and a law that moves prices there
          changed what the new town's first towers cost (2026-12-06: Free Market picked at the founding put the
          Airfield's planes at 26% of the Mesa's first hour, over their 25% line).
   effects: { stat, mul } as the Empire tree's.
   Text follows the writing rule (PLAN.md): each side one short line of what it does, no advice on when to pick it. */

export const LAWS = [
  {
    id: 'trade', name: 'Trade', opens: { town: 'mesa', wave: 20 },
    a: { name: 'Free Market', about: 'Goods sell for 35% more. Towers, buildings and research cost 10% more.', effects: [{ stat: 'price', mul: 1.35 }, { stat: 'cost', mul: 1.1 }] },
    b: { name: 'Planned Economy', about: 'Towers, buildings and research cost 15% less. Goods sell for 10% less.', effects: [{ stat: 'cost', mul: .85 }, { stat: 'price', mul: .9 }] },
  },
  {
    id: 'army', name: 'Army', opens: { town: 'mesa', wave: 30 },
    a: { name: 'Militia', about: 'Towers cost 35% less. Towers hit 15% softer.', effects: [{ stat: 'cost:towerNew', mul: .65 }, { stat: 'cost:towerUp', mul: .65 }, { stat: 'towerDmg', mul: .85 }] },
    b: { name: 'Standing Army', about: 'Towers hit 25% harder. Towers cost 20% more.', effects: [{ stat: 'towerDmg', mul: 1.25 }, { stat: 'cost:towerNew', mul: 1.2 }, { stat: 'cost:towerUp', mul: 1.2 }] },
  },
  {
    id: 'borders', name: 'Borders', opens: { town: 'mesa', wave: 40 },
    a: { name: 'Open Borders', about: 'Raiders drop 50% more coins. Your vaults take 10% fewer hits.', effects: [{ stat: 'bounty', mul: 1.5 }, { stat: 'vault', mul: .9 }] },
    b: { name: 'Protectionism', about: 'Your vaults take 30% more hits. Raiders drop 25% fewer coins.', effects: [{ stat: 'vault', mul: 1.3 }, { stat: 'bounty', mul: .75 }] },
  },
];
export const LAW = Object.fromEntries(LAWS.map(l => [l.id, l]));
