// node tools/radium-probe.js [--seed 1] [--minutes 20] [--strategy active] [--fresh]: Radium Springs' wave 10 from a
// Mesa-era game (PLAN.md M6b, Radium Springs part 1a; part 1b's bots will play the Mesa era to a real arrival). It takes
// the game an hour into Silver Falls that tools/mesa-probe.js keeps in .checks/mesa-snap-<seed>.json, plays the active
// player's road on to Thunder Mesa and its hour there (tools/balance.js toMesa, as tools/mesa-road.js does), prints the
// Mesa's best wave, the University's upgrades and the purse, then gives it what founding Radium Springs takes (the
// Mesa's wave, the University's four upgrades, and the price added to the purse, so the purse it keeps after paying is
// the one it had), founds it and plays it with goals on. Prints the minutes to wave 10 from getting there (the GDD's
// 7-9), the breaches in waves 1-3 and its best wave. The game after the Mesa hour is kept in
// .checks/radium-snap-<seed>.json so a second try skips the road (--fresh plays it again).
import fs from 'node:fs';
import path from 'node:path';
import { capitalPick, toMesa, playFalls } from './balance.js';
import { loadGame } from '../src/core/setup.js';
import { encode, decode } from '../src/core/save.js';
import { foundTown, canFound } from '../src/core/empire.js';
import { TOWNS } from '../src/data/towns/index.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SEED = +arg('seed', 1), MINUTES = +arg('minutes', 20), STRATEGY = arg('strategy', 'active');
const k = n => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1e3) + 'K';
const snapFile = path.join('.checks', 'radium-snap-' + SEED + '.json'), mesaSnap = path.join('.checks', 'mesa-snap-' + SEED + '.json');
let g;
const t0 = Date.now();
if (!process.argv.includes('--fresh') && fs.existsSync(snapFile)) g = loadGame(decode(fs.readFileSync(snapFile, 'utf8')).game);
else {
  if (!fs.existsSync(mesaSnap)) { console.log(`seed ${SEED}: no ${mesaSnap} (run node tools/mesa-probe.js --seed ${SEED} first)`); process.exit(1); }
  g = loadGame(decode(fs.readFileSync(mesaSnap, 'utf8')).game);
  const now = () => g.stats.steps * .25, out = { capital: now() };
  out.pick = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t));
  toMesa(SEED, g, 'active', out, now);
  if (!g.towns.mesa) { console.log(`seed ${SEED}: Thunder Mesa never opened`); process.exit(1); }
  fs.writeFileSync(snapFile, encode(g, 0));
  console.log(`seed ${SEED}: road to the Mesa and its hour ${((Date.now() - t0) / 60000).toFixed(1)} min, Mesa founded at ${(out.mesaFound / 3600).toFixed(2)} h`);
}
const F = TOWNS.radium.found, mesa = g.towns.mesa, play = g.stats.steps * .25;
console.log(`seed ${SEED}: at ${(play / 3600).toFixed(2)} h of play, purse ${k(g.town.coins)}, Mesa best wave ${mesa.bestWave}, University ${(g.shared.tree.nodes || {}).university || 0} upgrades, institutions ${g.shared.tree.founded.join(' ')}`);
mesa.bestWave = Math.max(mesa.bestWave || 0, F.wave);
if (!g.shared.tree.founded.includes('university')) g.shared.tree.founded.push('university');
g.shared.tree.nodes.university = Math.max(g.shared.tree.nodes.university || 0, F.nodes.university);
g.town.coins += F.coins;
if (!canFound(g, 'radium')) { console.log('cannot found Radium Springs'); process.exit(1); }
foundTown(g, 'radium'); g.go('radium');
const rs = g.towns.radium, from = rs.t, r = playFalls(SEED, g, STRATEGY, MINUTES, null);
// playFalls times wave 10 from the Falls' own clock; Radium Springs' starts at 0 when it is founded
const w10 = r.wave10 == null ? null : r.wave10 - from;
console.log(`seed ${SEED} ${STRATEGY}: Radium Springs wave 10 at ${w10 == null ? 'never' : (w10 / 60).toFixed(1) + ' min'} (want 7-9), breaches in waves 1-3: ${r.breaches.filter(w => w <= 3).join(',') || 'none'}, all breaches ${r.breaches.join(',') || 'none'}, best wave ${rs.bestWave} after ${MINUTES} min`);
console.log(`  towers ${rs.towers.map(t => t.kind[0] + t.level).join(' ')}, buildings ${TOWNS.radium.buildings.filter(b => rs.level(b)).map(b => b + ' ' + rs.level(b)).join(', ')} (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
