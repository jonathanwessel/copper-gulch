/* Goods. price: base price in coins. tier: 0 raw, 1 intermediate, 2 finished. town: the one town that makes it.
   color: its square on the goods strip and on costs (src/ui/play.js).
   grid: power, which is not a good. It is never kept or sold. The Water Wheel feeds it to the workshops each moment,
   and when they want more than it makes, all of them slow down alike (src/core/economy.js, gridShare).
   depth: how many units per second the empire market absorbs before the price halves (see src/core/market.js).
   Chain rule (checked by tools/audit.js): each made good is worth 1.3 to 1.6 times its inputs at base price. */
export const GOODS = {
  // Copper Gulch
  timber: { name: 'Timber', town: 'gulch', tier: 0, price: 1, depth: 4, color: '#6b4423' },
  ore:    { name: 'Copper ore', town: 'gulch', tier: 0, price: 1.5, depth: 3, color: '#3f9b5b' },
  clay:   { name: 'Clay', town: 'gulch', tier: 0, price: 1, depth: 4, color: '#9fb3bd' },
  planks: { name: 'Planks', town: 'gulch', tier: 1, price: 3, depth: 2, color: '#ecd296' },
  copper: { name: 'Copper', town: 'gulch', tier: 1, price: 6, depth: 1.2, color: '#e07a35' },
  bricks: { name: 'Bricks', town: 'gulch', tier: 1, price: 4.5, depth: 1.6, color: '#a3262b' },
  tools:  { name: 'Tools', town: 'gulch', tier: 2, price: 13, depth: .6, color: '#5b8fd6' },
  wagons: { name: 'Wagons', town: 'gulch', tier: 2, price: 36, depth: .3, color: '#f4f0e6' },
  // Iron Ridge (Dry Creek Outpost cuts stone too, as it digs copper ore, a good the Gulch makes)
  stone:  { name: 'Stone', town: 'ridge', tier: 0, price: 1.2, depth: 3, color: '#a9a39a' },
  iron:   { name: 'Iron ore', town: 'ridge', tier: 0, price: 2, depth: 3, color: '#9b5a3a' },
  coal:   { name: 'Coal', town: 'ridge', tier: 0, price: 1.5, depth: 3, color: '#2e2a28' },
  pigiron: { name: 'Pig iron', town: 'ridge', tier: 1, price: 7.7, depth: 1.4, color: '#5d5f63' },
  steel:  { name: 'Steel', town: 'ridge', tier: 1, price: 13, depth: 1, color: '#c3ced8' },
  rails:  { name: 'Rails', town: 'ridge', tier: 2, price: 36, depth: .4, color: '#7c8086' },
  boilers: { name: 'Boilers', town: 'ridge', tier: 2, price: 31, depth: .4, color: '#4f6b58' },
  locos:  { name: 'Locomotives', town: 'ridge', tier: 2, price: 165, depth: .1, color: '#3a2a2a' },
  // Silver Falls (Sandy Bend Outpost washes sand and digs quartz too). power's price only counts in the chain rule.
  sand:   { name: 'Sand', town: 'falls', tier: 0, price: 2, depth: 3, color: '#e6cf8c' },
  quartz: { name: 'Quartz', town: 'falls', tier: 0, price: 3, depth: 2.4, color: '#d9c8f0' },
  power:  { name: 'Power', town: 'falls', tier: 0, price: .5, depth: 1, color: '#ffd84a', grid: true },
  glass:  { name: 'Glass', town: 'falls', tier: 1, price: 6.3, depth: 1.6, color: '#8fd3e0' },
  wire:   { name: 'Wire', town: 'falls', tier: 1, price: 9.1, depth: 1.2, color: '#c86a2e' },
  bulbs:  { name: 'Light bulbs', town: 'falls', tier: 2, price: 22.3, depth: .5, color: '#fff2a8' },
  dynamos: { name: 'Dynamos', town: 'falls', tier: 2, price: 31.6, depth: .4, color: '#3d6e8f' },
  telegraphs: { name: 'Telegraphs', town: 'falls', tier: 2, price: 108, depth: .12, color: '#6b4a7a' },
  // Thunder Mesa (Tar Seep, its outpost in part 3, will pump crude oil and tap rubber too)
  oil:      { name: 'Crude oil', town: 'mesa', tier: 0, price: 2.5, depth: 3, color: '#3a2c1e' },
  bauxite:  { name: 'Bauxite', town: 'mesa', tier: 0, price: 3, depth: 3, color: '#c4683f' },
  rubber:   { name: 'Rubber', town: 'mesa', tier: 0, price: 2.5, depth: 3, color: '#7a8a4a' },
  fuel:     { name: 'Fuel', town: 'mesa', tier: 1, price: 7, depth: 1.6, color: '#e8a33a' },
  aluminum: { name: 'Aluminum', town: 'mesa', tier: 1, price: 18.2, depth: 1.2, color: '#e9eef2' },
  tires:    { name: 'Tires', town: 'mesa', tier: 1, price: 7, depth: 1.4, color: '#3a3a40' },
  motors:   { name: 'Motors', town: 'mesa', tier: 2, price: 48, depth: .5, color: '#8a3a2e' },
  autos:    { name: 'Automobiles', town: 'mesa', tier: 2, price: 125, depth: .2, color: '#2f5aa0' },
  airships: { name: 'Airships', town: 'mesa', tier: 2, price: 255, depth: .1, color: '#b0a0d0' },
  // Radium Springs (M6b, Radium Springs part 1a; a first pass on prices that part 1b tunes). Its Geyser Works makes
  // power for its own workshops, as the Falls' Water Wheel does there (power is each town's own grid, never shipped).
  pitchblende: { name: 'Pitchblende', town: 'radium', tier: 0, price: 4, depth: 3, color: '#3e4a3c' },
  helium:   { name: 'Helium', town: 'radium', tier: 0, price: 3.5, depth: 3, color: '#cfe6ee' },
  salts:    { name: 'Radium salts', town: 'radium', tier: 1, price: 12.3, depth: 1.4, color: '#8cf08c' },
  tubes:    { name: 'Radio tubes', town: 'radium', tier: 1, price: 14.9, depth: 1.4, color: '#e8b04a' },
  radios:   { name: 'Radios', town: 'radium', tier: 2, price: 87.4, depth: .4, color: '#7a4e2e' },
  rockets:  { name: 'Rockets', town: 'radium', tier: 2, price: 217, depth: .1, color: '#d8dce4' },
};
