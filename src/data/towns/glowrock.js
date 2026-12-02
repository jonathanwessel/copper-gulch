/* Glowrock: the fifth outpost, opened with Radium Springs (GDD.md, Outposts; PLAN.md M6b Radium Springs part 3).
   A camp in pale broken rock with a Bauxite Quarry (bauxite) and a Glowrock Shaft (pitchblende), the Crossbow and the
   Cannon, on one road that loops round the camp. Its bauxite and pitchblende go to the town in play first, then to the
   other towns' workshops (the Mesa's Aluminum Works, Radium's Radium Works). Waves 1 to 15 with the bandit wagon at 10
   and 15; winning wave 15 is its goal. Numbers follow Tar Seep's and Sandy Bend's, which the bots tuned (won in 8-11
   minutes); tools/radium-road.js checks the win, tools/radium-newcomer.js the newcomer's. */
export const GLOWROCK = {
  id: 'glowrock',
  kind: 'outpost',
  name: 'Glowrock',
  short: 'Glowrock',
  store: 'stockpile',
  era: 'Radio and radium',
  goods: ['bauxite', 'pitchblende'],
  buildings: ['bxquarry', 'glowshaft'],
  top: 'bauxite',
  start: { coins: 150, buildings: { bxquarry: 1 } },
  imports: [],
  towers: ['crossbow', 'cannon'],
  boss: 'bandits',
  goal: 15,
  opens: null,
  raid: 120,
  waves: { speed: .9, first: 30, pace: 60, bosses: [10, 15], bounty: w => 4.5 * 1.13 ** (w - 1), hp: w => 5.6 * 1.2 ** (w - 1) * (1 + w * .04) },
  // The road comes out of a crack in a pale rock face that glows faintly green from inside, loops once clockwise round
  // the two camps and ends at the stockpile beside where the loop began (Tar Seep's loop, which the pad and map rules
  // already pass).
  board: {
    cols: 8, rows: 9,
    plots: { bxquarry: [2.1, 3.3], glowshaft: [5.1, 3.3] },
    road: [
      [3.6, -6], [3.6, .5],
      [6.3, .5], [7.1, 1.3], [7.1, 6.7], [6.3, 7.5],
      [.9, 7.5], [.1, 6.7], [.1, 1.3], [.9, .5], [1.6, .5],
    ],
    vault: [2.2, .5],
    entrance: { kind: 'glowcrack', mouth: [3.6, -1.8], portal: [3.6, -5.6], width: 2.4, hide: .6 },
    spots: [
      [3.6, 2.2], [1.6, 5.9], [5.6, 5.9], [3.6, 4.8], [3.6, 9.2], [-1.9, 3.8], [9.1, 3.8],
      [5.4, 1.65], [5.6, -.65], [1.25, 1.8], [3.35, 6.35],
    ],
    crowd: 7,                     // normal towers up to this many cost the list price; each one after costs EXTRA_TOWER times the last (src/core/defense.js, towerCost)
    far: 7,
    pits: [],                       // outposts have no mortar pits
    frame: { x: 3.6, z: 3.6, w: 12.5, d: 12 },
    look: { sand: '#cfc5ad', sandD: '#b3a88e', dirt: '#7a705e', rut: '#4e463a', mesa: ['#9a9282', '#b4ac98', '#7c7568', '#c8c0aa'] },
  },
};
