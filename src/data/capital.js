/* The Capital (GDD.md, The Capital). It makes nothing and has no road or raiders. It is founded once, from Iron Ridge,
   and posts federal contracts: an order for goods one of your towns makes. A filled contract pays coins and Influence.
   found: what founding it takes (the town that pays, the best wave it must have reached, the coins from the purse,
          and the best wave at which it first shows as in sight).
   contracts: board (offers on the board at once), minutes (an ask is about this many minutes of the maker's spare
          output, picked at random in the range), pay (coins per unit, times the good's base price), influence
          (Influence for an ask of `per` minutes, by the good's tier), least (the smallest ask, in units, by tier),
          retry (seconds before an empty spot on the board looks again). */
/* The Capital in one sentence, on its map card and its own card before it is built (review of 2026.11.23-9: two
   sentences there read as a manual). */
// clarity fix 8ai: "Influence, which buys upgrades for every town" read as a manual
// clarity fix 8av item 5: "Goods sent here earn coins and Influence for upgrades in every town." still read as a manual,
// the third flag, so it takes the form every other place's card leads with, what the place does (as "Makes fuel, ..."),
// with no word on what Influence is for; the Capital's own card says that once it stands
// coins alone (Words theme 2 part 2a, 8ba item 4): this line shows only before the Capital is built, when no Influence
// counter is on screen yet; the built Capital's card and its tip name Influence
export const CAPITAL_ABOUT = 'Buys goods from your towns for coins.';
export const CAPITAL_DEF = {
  name: 'Capital',               // the map label's name too (review of 2026.11.20-10: "Capital" against "The Capital")
  short: 'Capital',
  // set 2026-11-18 with tools/balance.js: the GDD's first sketch (Ridge wave 15 + 2M) was written before the economy was
  // tuned; the bots hold about 20-60K coins a minute at the Ridge's second hour, so 2M was hours of saving.
  // 60K since clarity fix 3 (2026-11-23): the newcomer bot reaches the Ridge's wave 30 at 109-123 min earning 6.5-10K
  // a minute (tools/capital-probe.js), so 150K was 15-23 minutes of every coin and it never saved; 60K is 6-9 minutes
  // there and 4-5 minutes of saving for the active bot
  found: { from: 'ridge', wave: 30, coins: 25000, shows: 25 }, // 60K until clarity fix 3b part 2: a held Ridge earns about 3K a minute, so 60K was 19 minutes of holding
  contracts: {
    board: 3,
    minutes: [4, 8],
    per: 6,
    pay: 1.5,
    influence: { 1: 4, 2: 8 },
    least: { 1: 20, 2: 5 },
    retry: 10,
    // Two kinds of contract open as the Capital fills them (clarity fix 3b part 3a, 2026-11-23: the careful bots went
    // 54-70 minutes with nothing new between the third institution and Call to arms, while the Ridge climbed waves
    // 39-47; contracts fill about every 6-8 minutes in every strategy, so a count lands at the same time for each).
    //   at: contracts filled before the kind opens. chance: a new offer is this kind when none is on the board or
    //   running. minutes: its own ask. influence and pay: times a plain one's Influence and coins for the same minutes.
    //   time (rush only): the deadline, this many times the ask at the town's spare rate when it is drawn.
    kinds: {
      rush: { at: 6, chance: .5, minutes: [2, 3], influence: 1.25, pay: 1, time: 1.6 },
      big: { at: 15, chance: .5, minutes: [14, 20], influence: 1, pay: 1 },
    },
  },
};

/* The Capital's city on the empire map (src/assets/models/capital.js), in map units round the Capital's site. A round
   stone plaza; the capitol toward the back with its steps toward +z (the camera's home side) and the contract board in
   front of them; one lot for each institution round it, the Market Board at the plaza's front gate, so every building
   faces the camera and none hides behind the dome. A lot shows survey stakes until its institution is founded, then
   its building rises there. Footprints are rectangles (w across, d deep, turned by ry); trees are [x, z].
   test/city.test.js checks they all stay on the plaza and clear of each other and of the towns. */
export const CITY = {
  plaza: 2.5,
  capitol: { at: [0, -1], w: 2.3, d: 1.66, ry: 0 },
  board: { at: [0, .4], w: .9, d: .3, ry: 0 },
  lots: {
    market: { at: [0, 1.75], w: .9, d: .7, ry: 0 },
    bank: { at: [-1.55, .9], w: .8, d: .7, ry: .6 },
    transport: { at: [1.55, .9], w: .9, d: .7, ry: -.6 },
    university: { at: [-1.8, -.55], w: .8, d: .7, ry: 1.1 },
    war: { at: [1.8, -.55], w: .72, d: .8, ry: -1.1 },
    stocks: { at: [-1.0, 1.72], w: .6, d: .5, ry: .35 },
  },
  lamps: [[-.72, .5], [.72, .5]],
  trees: [.1, 1.05, 3.03, -1.57, -2.3, -.84].map(a => [+(Math.cos(a) * 2.2).toFixed(2), +(Math.sin(a) * 2.2).toFixed(2)]),
};
