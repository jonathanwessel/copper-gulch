/* Radium Springs: the fifth town. Radio and radium: pitchblende and helium, and power from the Geyser Works, then
   radium salts and radio tubes, then radios and rockets. Its Tube Works needs glass from Silver Falls, its Radio Works
   aluminum from Thunder Mesa, and its Rocket Works motors and fuel from Thunder Mesa (src/core/economy.js, ship).
   Founding it takes the University's fourth upgrade as well as a wave and coins. The road comes in part 1a (PLAN.md
   M6b), the sky lane in part 2a, the static field that jams towers in part 2b, the steam giant in part 2c, and its
   outpost (Glowrock Camp) in part 3. */
export const RADIUM = {
  id: 'radium',
  name: 'Radium Springs',
  short: 'Radium Springs',
  era: 'Radio and radium',
  makesText: 'radium salts, radio tubes, radios and rockets', // on the sheet that founds it
  goods: ['pitchblende', 'helium', 'power', 'salts', 'tubes', 'radios', 'rockets'],
  buildings: ['pitchmine', 'heliumwell', 'geyser', 'saltworks', 'tubeworks', 'radioworks', 'rocketworks'],
  top: 'rockets',
  start: { coins: 6000, buildings: { pitchmine: 1 } },
  imports: ['glass', 'aluminum', 'motors', 'fuel'], // glass from Silver Falls, the rest from Thunder Mesa
  outpostSoon: 'glowrock', // its outpost, Glowrock Camp, comes in part 3 (tools/audit.js reads PLAN.md for the open box)
  // the Falls' pace (70 s, rushMore 6): at the Mesa's 72 s the active player's wave 10 came at 7.8-9.0 min on 6 seeds,
  // at 70 s at 7.6-8.8 (tools/radium-probe.js, 2026.11.30-4)
  // airships from wave 11 as in the Mesa (part 2a): after the first boss, so the wave-10 gate of every strategy is the
  // road's alone, and every airEvery-th raider flies the sky lane, where only the Tesla Coil reaches it
  // Jammers from wave 12 (part 2b, the static field): every jamEvery-th raider, one wave after the first airships, so
  // the two new threats come one at a time
  waves: { pace: 70, rushMore: 6, airEvery: 5, airFrom: 11, jamEvery: 7, jamFrom: 12 },
  // the steam giant from wave 20 (part 2c); the first boss, at wave 10, is still the war wagon, as in the Mesa, so every
  // strategy's wave-10 gate stays the same
  boss: 'giant',
  bossAt: { 10: 'wagon' },
  research: ['deepbores', 'steamvents', 'glassblowers', 'leadwalls', 'spotters', 'bathhouse', 'nightshift'], // src/data/research.js
  researchOpens: 'saltworks',
  // founding it (src/core/empire.js): Thunder Mesa's best wave, the deeds of a Mesa charter, the University's fourth
  // upgrade and coins from the purse (GDD.md, Towns). Set by part 1b with tools/radium-road.js, which plays the Mesa era
  // on from its first hour: by then the active player has the Mesa's wave 30 and all 5 University upgrades, and the
  // Mesa era's last new thing comes at 18.7-19.5 h with nothing new from 20 h to 31 h. A price alone (the first 30M)
  // held the Mesa's waves 134-135 minutes for the save and founded it at 15 h. The deeds ask for the Mesa's charter, as
  // the Mesa asks for the Falls' (22: the 12 the Mesa needed and 10 from the Mesa's charter, which the bot signs at its
  // wave 63, 13.0-13.8 h), then the climb back to wave 30, and 6M is a save of 20-22 minutes, the Mesa's own.
  found: { from: 'mesa', wave: 30, deeds: 22, coins: 6e6, nodes: { university: 4 }, shows: 20 },
  // The board: the road comes out of a glowing fissure in the north-east and switches back across the town four times
  // (west, east, west, then east to the vault in the south-east), the Mesa's road turned the other way. Workshops stand
  // between the passes; the pads between them reach two passes, and the ones outside the bends reach the bend.
  board: {
    cols: 10, rows: 13,
    plots: {
      pitchmine: [2, 2.4], geyser: [5, 2.4], heliumwell: [8, 2.4],
      saltworks: [2, 6.4], tubeworks: [5, 6.4],
      radioworks: [5, 10.4], rocketworks: [8, 10.4],
    },
    road: [
      [9.6, -6], [9.6, -.2], [9, .4],              // out of the fissure, then west
      [1, .4], [.4, 1], [.4, 3.8], [1, 4.4],       // the first pass and the west bend
      [9, 4.4], [9.6, 5], [9.6, 7.8], [9, 8.4],    // east, and the east bend
      [1, 8.4], [.4, 9], [.4, 11.8], [1, 12.4],    // west again
      [8, 12.4],                                   // east to the vault
    ],
    vault: [9, 12.4],
    // the sky lane (part 2a): airships come out of a radium storm off the north-west corner and swing across the town in
    // a wide S over the workshops to the vault, the Mesa's lane turned the other way as its road is. They fly at
    // sky.height; their shadows cross the ground.
    sky: {
      path: [[-1.4, -4], [.2, -1.8], [2.8, 1.2], [7, 3.4], [8.8, 5.6], [7, 8], [2.5, 9], [.8, 10.8], [2, 13.6], [6, 14.2]],
      height: 1.7,
      entrance: { kind: 'storm', mouth: [0, -2], portal: [-1.4, -4], width: 3, hide: 2.2 },
    },
    entrance: { kind: 'fissure', mouth: [9.6, -1.8], portal: [9.6, -5.6], width: 2.4, hide: .6, mesa: ['#9a8c74', '#b6a88c', '#7e725e', '#cbbf9e'] },
    spots: [
      [3.5, 2.4], [6.5, 2.4], [3.5, 6.4], [6.5, 6.4], [3.5, 10.4], [6.5, 10.4], // between the workshops: two passes each
      [-1.4, 2.4], [-1.4, 10.4], [11.4, 6.4], [5, 14.4],                       // outside the bends and the last pass
      // mortar pits (their indexes are in `pits`): well back from the road, with several passes inside the Mortar's ring
      [-3.4, 6.4], [4.4, -3.2], [2, 15.6], [12, 9.8],
      // more pads along the outer sides of the road and its corners, none near where raiders come out of the fissure
      [1.9, 13.55], [-.75, 11.85], [3.65, 13.55], [-.75, 3.85], [10.75, 7.85], [5, -1.4], [1.8, -1.4], [7.4, 14],
      // the two open lots between the passes, where the Mesa has workshops
      [8, 6.4], [2, 10.4],
    ],
    crowd: 12,                     // normal towers up to this many cost the list price (src/core/defense.js, towerCost)
    far: 10,
    pits: [10, 11, 12, 13],         // the mortar pits by index (the first is `far`); the pads after them are normal ones
    frame: { x: 5, z: 6.4, w: 13.6, d: 15.4 },
    look: { sand: '#d2c6a4', sandD: '#b5a782', dirt: '#7e705a', rut: '#564a3a', mesa: ['#9a8c74', '#b6a88c', '#7e725e', '#cbbf9e'] },
  },
};
