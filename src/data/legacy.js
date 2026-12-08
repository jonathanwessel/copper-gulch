/* Legacy perks (GDD.md, The Convention; PLAN.md M7, the top layer part 2b). Pairs like the deed perks: once the empire
   holds `need` Legacy, the player picks one side of the pair on the Perks sheet. A pick stays for the rest of the life,
   and each Convention clears every pick, so the new life picks again (Legacy is kept, so every pair it reaches is open at
   once). The first call pays at least 4 Legacy (45 deeds), so both pairs open in the first new life.
   Each side changes a rule, not a stat (src/core/legacy.js):
     found.wave:  every town not yet founded needs this many fewer waves in the town that pays for it (and shows as
                  soon as it can be founded); the Capital is not a town and keeps its wave
     deeds:       this share more deeds from every town's waves, a named source on the `deeds` stat beside the Legacy's
                  own (src/core/charter.js deedStep reads it)
     build:       every Capital building is founded for free once the Capital stands (the Stock Exchange once it shows)
     influence:   the Capital gets this much Influence once it stands (once a life)
   First numbers (2026-12-07), to be measured by the second life's bot in part 3: the trade-off is which gate binds a
   strategy (the waves or the deeds), and fixed Capital buildings against Influence to spend on any branch.
   Text follows the owner's writing rule: plain, short, no colons or semicolons, what it does and never where or when. */
export const LEGACY_PERKS = [
  {
    id: 'trails', need: 2,
    // "Start", the founding card's own button word (fresh-eyes read of 2026.12.07-6: "open 10 waves sooner" read as a
    // town that starts 10 waves ahead)
    a: { name: 'Old Trails', about: 'Start new towns 10 waves sooner.', found: { wave: 10 } },
    // M7 part 3c (2026-12-08): "New towns need half the deeds" was a trap for every strategy (the offer 5-8 h later,
    // Radium Springs later too), since a player who signs fewer charters holds fewer deeds, so fewer deed perks and a
    // Convention still 45 away. Now the deeds side pays deeds faster, against Old Trails' waves.
    b: { name: 'Land Claims', about: 'Get 50% more deeds from waves.', deeds: .5 },
  },
  {
    id: 'statehouse', need: 4,
    // "built for free" read as either already built or costing nothing (the same read): they are built for the player
    a: { name: 'Capital Plans', about: 'Capital buildings are built for you at no cost.', build: true },
    b: { name: 'Old Favors', about: 'The Capital gets 150 Influence.', influence: 150 },
  },
];
export const LEGACY_PERK = Object.fromEntries(LEGACY_PERKS.map(p => [p.id, p]));
