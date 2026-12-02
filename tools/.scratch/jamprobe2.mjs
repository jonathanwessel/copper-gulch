import { newGame } from '../../src/core/setup.js';
import { foundTown } from '../../src/core/empire.js';
import { startWave, fight } from '../../src/core/defense.js';
import { STEP } from '../../src/core/clock.js';
import { TOWNS } from '../../src/data/towns/index.js';
import { JAM, FOES } from '../../src/data/foes.js';
const F = TOWNS.radium.found;
function radium(seed) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = F.wave; g.town.coins = F.coins * 1.1; g.shared.charter.deeds = F.deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = 4;
  foundTown(g, 'radium'); g.go('radium'); return g;
}
const [n, lv, w] = (process.argv[2] || '8,10,16').split(',').map(Number);
for (const reach of [0, 2.2, 2.6, 3.0]) {
  const g = radium('jam4'), t = g.town, B = t.def.board;
  t.towers = B.spots.map((_, i) => i).filter(i => !B.pits.includes(i)).slice(0, n).map(i => ({ spot: i, kind: 'crossbow', level: lv, path: 'a', fork: null, cd: 0, spent: 1, pulses: 0 }));
  t.wave = w; t.waves.phase = 'break'; t.waves.timer = 0; t.vault.hp = t.vault.max = 1e9;
  JAM.reach = reach;
  let jams = 0, hit = 0, leaks = 0, jl = 0, life = [];
  g.bus.on('jam', e => { jams++; hit += e.spots.length; });
  g.bus.on('leak', e => { leaks++; });
  startWave(g, t);
  const q = t.waves.queue.slice();
  for (let k = 0; k < 4000 && t.waves.phase === 'wave'; k++) { fight(g, t, STEP); }
  console.log(`n${n} lv${lv} w${w} reach ${reach}: ${q.length} raiders (${q.filter(x => x === 'jammer').length} jammers), pulses ${jams}, towers hit ${hit}, through ${leaks}, wave ${t.waves.age.toFixed(0)} s`);
}
