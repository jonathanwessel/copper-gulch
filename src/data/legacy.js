/* Legacy perks (GDD.md, The Convention; PLAN.md M7, the top layer part 2b). Pairs like the deed perks: once the empire
   holds `need` Legacy, the player picks one side of the pair on the Perks sheet. A pick stays for the rest of the life,
   and each Convention clears every pick, so the new life picks again (Legacy is kept, so every pair it reaches is open at
   once). The first call pays at least 4 Legacy (45 deeds), so both pairs open in the first new life.
   Each side changes a rule, not a stat (src/core/legacy.js):
     found.wave:  every town not yet founded needs this many fewer waves in the town that pays for it (and shows as
                  soon as it can be founded); the Capital is not a town and keeps its wave
     deeds:       this share more deeds from every town's waves, a named source on the `deeds` stat beside the Legacy's
                  own (src/core/charter.js deedStep reads it)
     nodeOff:     this share off the Influence of every Capital upgrade for the rest of the life (src/core/tree.js nodePrice)
     influence:   the Capital gets this much Influence once it stands (once a life)
   First numbers (2026-12-07), to be measured by the second life's bot in part 3: the trade-off is which gate binds a
   strategy (the waves or the deeds), and a lasting share off every upgrade against one pot of Influence at the start.
   Text follows the owner's writing rule: plain, short, no colons or semicolons, what it does and never where or when. */
export const LEGACY_PERKS = [
  {
    id: 'trails', need: 2,
    // fresh-eyes reads: "open 10 waves sooner" (2026.12.07-6) read as a town that starts 10 waves ahead, and "Start new
    // towns 10 waves sooner" (2026.12.08-2) and "Reach 10 fewer waves to start each new town" (2026.12.08-3) the same, so it
    // names the town where the waves are counted
    a: { name: 'Old Trails', about: 'Open new towns 10 waves sooner in the town before.', found: { wave: 10 } },
    // M7 part 3c (2026-12-08): "New towns need half the deeds" was a trap for every strategy (the offer 5-8 h later,
    // Radium Springs later too), since a player who signs fewer charters holds fewer deeds, so fewer deed perks and a
    // Convention still 45 away. Now the deeds side pays deeds faster, against Old Trails' waves.
    b: { name: 'Land Claims', about: 'Get 50% more deeds from waves.', deeds: .5 },
  },
  {
    id: 'statehouse', need: 4,
    // M7 part 3c2 (2026-12-08): "Capital buildings are built for you at no cost" was the better pick for no strategy,
    // since a second life founds all five itself within half an hour of the Capital. Now a lasting share off every
    // upgrade's Influence, against Old Favors' one pot at the start: 35% (tools/legacy-probe.js --plans, 30 to 50%), where
    // Old Favors is the economy player's pick and Capital Plans the defense player's; at 50% Old Favors was a trap. Its
    // worked example (src/ui/sheets.js legacyExample, from nodePrice) says the total over all 30 upgrades, so it can be
    // weighed against Old Favors' 150: "312 less in all" on this line read as 312 off each upgrade (Words theme 6)
    a: { name: 'Capital Plans', about: 'Capital upgrades cost 35% less Influence.', nodeOff: .35 },
    b: { name: 'Old Favors', about: 'Your Capital starts with 150 Influence for upgrades.', influence: 150 },
  },
];
export const LEGACY_PERK = Object.fromEntries(LEGACY_PERKS.map(p => [p.id, p]));
