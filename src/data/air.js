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
  // Auto patrol (the airfield, part 3), once the player turns it on: every `autoEvery` seconds the patrol goes to the
  // running place with the fewest Hits left, when that is `autoGap` of the vault where the planes are fewer than there
  autoEvery: 60,
  autoGap: .1,
};
/* The Airfield's upgrades (the airfield, part 3), each with its levels in order. One runs at a time: its coins are paid
   when it starts, then Thunder Mesa sends its goods as it has them to spare, before the market sells any (as a Capital
   contract takes its goods), and the level counts once they are all in.
   planes:  one more plane (it starts on patrol)
   payload: a patrol shot hits `hit` harder and a freight load is `load` bigger, a level
   range:   freight planes make `trip` more trips a level (the planes already reach every place and every raider in it,
            so their range is how often they fly)
   The goods are the real price: each level takes Thunder Mesa minutes of its output (in the active player's first hour
   there it makes about 100 airships, 200 automobiles, 4K motors, 20K tires and 100K fuel); at the first prices (3
   airships, 800 fuel) the patrol bought its levels within minutes and did 30% of the Mesa's first-hour damage against
   part 1's 16% (tools/mesa-road.js, PLANES_MAX). Patrol at every level: 4 planes at 1.4 times the hit is 2.8 times the
   patrol of part 1, still never a hold alone (test/airup.test.js). */
export const AIR_UPS = {
  planes: { name: 'More planes', about: 'One more plane.', levels: [
    { coins: 120000, goods: { airships: 12, motors: 40 } },
    { coins: 360000, goods: { airships: 30, motors: 100 } },
  ] },
  payload: { name: 'Bigger loads', about: 'Patrol shots hit harder. Freight planes carry more.', hit: .2, load: .5, levels: [
    { coins: 60000, goods: { fuel: 8000, autos: 20 } },
    { coins: 180000, goods: { fuel: 20000, autos: 50 } },
  ] },
  range: { name: 'More trips', about: 'Freight planes fly more often.', trip: .5, levels: [
    { coins: 60000, goods: { tires: 4000, fuel: 4000 } },
    { coins: 180000, goods: { tires: 10000, fuel: 10000 } },
  ] },
};
export const UP_ORDER = ['planes', 'payload', 'range'];
