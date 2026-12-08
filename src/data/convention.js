/* The Convention (GDD.md, The Convention; PLAN.md M7, the top layer part 2a). The next place after Radium Springs: once
   Radium Springs stands and the empire holds `deeds` deeds, the player can call it. It starts the whole empire over in
   Dry Creek and pays Legacy, which is kept for good.
   deeds:    the deeds held that offer it (45: the active bot's Radium charter at its wave 113 makes them at 23.0-23.4 h,
             after the game's last new thing at 21.4-22.3 h; 40 came at about 21 h, while Radium still had research to do)
   town:     the town that must stand before it is offered
   perDeeds: 1 Legacy for every this many deeds held at the call (4 at 45)
   income:   each Legacy adds this share to the coins earned in every town, added up as deeds are (4 Legacy is 100%
             more; stacked at first, 144% beside 4 x 25% read as a mistake in the fresh-eyes read of 2026.12.07-3)
   start:    where the new life starts */
export const CONVENTION = {
  deeds: 45,
  town: 'radium',
  // wave: the town's best wave that must stand too, its first boss (the steam giant at 20). The M7 target's mission reader
  // (tools/second-life.js, 2026.12.08-5) found the second life with Land Claims offered the call 20 minutes into Radium
  // Springs, before its boss, on 5 of 6 seeds, so the call skipped that town's new things
  wave: 20,
  perDeeds: 10,
  income: .25,
  // waveDeeds: each Legacy adds this share to the deeds a town's waves pay (4 Legacy, a wave deed every 2.5 waves in place
  // of 5), added up as the coins are. M7 part 3b (2026-12-07, tools/second-life.js): with coins alone the second life
  // came back to the offer at 74-94% of the first life's time, since the offer waits for deeds; deeds twice as fast
  // read 43% with Old Trails
  waveDeeds: .25,
  start: 'drycreek',
  name: 'the Convention',
};
