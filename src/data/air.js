/* The Airfield (GDD.md, Late-game depth; owner idea, 2026-11-20). One per empire, built once in Thunder Mesa with coins
   and the Mesa's own goods. Its planes patrol one place at a time, picked on its card (any town or outpost), and shoot
   raiders on the road and in the sky there. The trade-off is which place gets them.
   town:    where it is built (its card and model live on this town's board)
   cost:    coins from the purse and goods from that town's yard
   planes:  how many planes fly the patrol
   rate:    shots a second for each plane
   hit:     one shot, as a share of a plain raider's health on this wave there (so a patrol is as light in Dry Creek
            as in the Mesa)
   trip:    seconds between a freight plane's loads (the airfield, part 2: each plane is patrol or freight)
   load:    one load, in seconds of the waiting workshop's use of the good at full rate (so a load is as big in
            Dry Creek as in the Mesa)
   markup:  a load bought far away, when no place has it to spare, costs this many times the good's base price
   Numbers from runs of the waves, not a guess (tools/air-runs.js, PLAN.md M6b, the airfield part 1): at 0.02 a hit the
   planes do a median 6% of a town's damage over its next 4 waves from its wall (20% at most, in a town far past its
   wall), cut the raiders that get through by 10-60%, and alone stop at most 7% of a wave (test/air.test.js). At 0.06
   they did 19-37% of the damage, too much for a patrol. */
export const AIR = {
  town: 'mesa',
  // the coins are about half a minute of the empire's income when the Mesa opens: its goods are the real price
  cost: { coins: 100000, goods: { aluminum: 400, fuel: 400, motors: 2 } },
  planes: 2,
  rate: 1,
  hit: .02,
  trip: 60,
  load: 120,
  markup: 1.5,
};
