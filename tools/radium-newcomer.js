// node tools/radium-newcomer.js [--seed N | --seeds 1,2,3] [--minutes 60] [--trace], one of the release bots (seeds 1-6,
// about a minute, after mesa-road): the newcomer bot in Radium Springs (PLAN.md M6b, Radium Springs part 2a2, rule 102:
// a newcomer plays a new town through its first new threats). Loads the Mesa-hour game tools/mesa-road.js keeps in
// .checks/radium-snap-<seed>.json, gives it what founding Radium Springs takes (the Mesa's best wave, the University's
// upgrades, the coins and the deeds of a Mesa charter, as tools/shots.js does; the Mesa is not reset, so its towers
// stay), founds Radium Springs and lets the newcomer of tools/firstplay.js play on from there (it follows the strip).
// Prints when the strip's Tesla step showed and cleared, the airships of Radium's first airship waves that flew and got
// through, the Jammers that rode and got through, the tower-seconds their pulses stopped (a share of the tower-seconds
// in Radium's waves), the breaches, its best wave and its towers.
// Gate: under AIR_MOST of the airships of waves airFrom-AIR_TO through, the Tesla step clears when it shows, and it wins
// Glowrock (part 3) within GC_MOST minutes of founding Radium Springs (the strip plays a new outpost first).
import fs from 'node:fs';
import path from 'node:path';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { foundTown, canFound } from '../src/core/empire.js';
import { goalNow } from '../src/core/goals.js';
import { TOWNS } from '../src/data/towns/index.js';
import { FOES } from '../src/data/foes.js';
import { newcomer } from './firstplay.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const MINUTES = +arg('minutes', 60), SEEDS = String(arg('seeds', arg('seed', '1,2,3,4,5,6'))).split(',').map(Number);
const TRACE = process.argv.includes('--trace');
// the line tools/mesa-newcomer.js holds the Mesa's newcomer to, and tools/radium-road.js the active player in Radium
export const AIR_MOST = .2, AIR_TO = 20;
// Glowrock (part 3): won within GC_MOST minutes of the founding, the outposts' limit in tools/mesa-newcomer.js (TS_MOST)
export const GC_MOST = 30;

export function radiumNewcomer(seed, minutes = MINUTES) {
  const file = path.join('.checks', 'radium-snap-' + seed + '.json');
  if (!fs.existsSync(file)) return { seed, err: 'no ' + file + ' (run tools/mesa-road.js first)' };
  const g = loadGame(decode(fs.readFileSync(file, 'utf8')).game), F = TOWNS.radium.found;
  g.towns.mesa.bestWave = Math.max(g.towns.mesa.bestWave || 0, F.wave);
  for (const [id, n] of Object.entries(F.nodes || {})) {
    if (!g.shared.tree.founded.includes(id)) g.shared.tree.founded.push(id);
    g.shared.tree.nodes[id] = Math.max(g.shared.tree.nodes[id] || 0, n);
  }
  g.town.coins += F.coins;
  g.shared.charter.deeds = Math.max(g.shared.charter.deeds, F.deeds || 0);
  if (!canFound(g, 'radium')) return { seed, err: 'cannot found Radium Springs' };
  foundTown(g, 'radium'); g.go('radium');
  const t0 = g.stats.steps * .25, min = () => (g.stats.steps * .25 - t0) / 60;
  const r = { seed, air: { fell: 0, got: 0 }, jam: { fell: 0, got: 0, pulses: 0, towers: 0 }, jamSec: 0, waveSec: 0, breaches: [], stepAt: null, stepDone: null, firstTesla: null, inRadium: 0, steps: 0, gcStep: null, gcAt: null, gcWon: null };
  const rt = () => g.towns.radium, emit = g.bus.emit.bind(g.bus);
  g.bus.emit = (type, e) => {
    const t = rt();
    if (t && e && e.town === 'radium') {
      const f = (type === 'leak' || type === 'kill') && t.waves.foes.find(x => x.id === e.foe);
      const kind = type === 'kill' ? e.kind : f && f.kind;
      if (kind && FOES[kind] && FOES[kind].air && t.wave <= AIR_TO) r.air[type === 'kill' ? 'fell' : 'got']++;
      if (kind === 'jammer') r.jam[type === 'kill' ? 'fell' : 'got']++;
      if (type === 'jam') { r.jam.pulses++; r.jam.towers += e.spots.length; }
      if (type === 'breach') r.breaches.push(t.wave);
    }
    return emit(type, e);
  };
  const hook = gm => {
    r.steps++;
    const t = gm.towns.radium;
    if (gm.active === 'radium') r.inRadium++;
    // tower-seconds in Radium's waves, and those a Jammer's pulse held (each step is a quarter second)
    if (t.waves.phase === 'wave') { r.waveSec += t.towers.length * .25; r.jamSec += t.towers.filter(x => x.jamT > 0).length * .25; }
    if (r.steps % 4) return false;
    if (TRACE && r.steps % 240 === 0) { const s0 = goalNow(gm); console.log(`  ${min().toFixed(0)} min in ${gm.active}: ${s0 ? s0.id + ' ' + (s0.text || '') : '-'} | Radium wave ${t.wave}${t.waves.hold ? ' held' : ''} vault ${Math.round(t.vault.hp)}/${t.vault.max} towers ${t.towers.map(x => x.kind[0] + x.level).join(' ')}`); }
    const s = gm.active === 'radium' ? goalNow(gm) : null;
    if (s && s.id === 'rs-tesla' && r.stepAt == null) r.stepAt = min();
    // Glowrock (part 3): when the strip asked for it, when the newcomer got there and when it won it
    if (s && s.id === 'rs-glow' && r.gcStep == null) r.gcStep = min();
    if (gm.active === 'glowrock' && r.gcAt == null) r.gcAt = min();
    if (r.gcWon == null && gm.towns.glowrock && gm.towns.glowrock.won) r.gcWon = min();
    if (r.stepAt != null && r.stepDone == null && gm.shared.goals.done['rs-tesla']) r.stepDone = min();
    if (r.firstTesla == null && t.towers.some(x => x.kind === 'tesla')) r.firstTesla = min();
    return false;
  };
  const nr = newcomer(seed, minutes, hook, g);
  if (TRACE) for (const [at, where, what, label] of nr.log) if (what === 'go' || what === 'resume' || what === 'hold') console.log(`  tap at ${((at - t0) / 60).toFixed(1)} min in ${where}: ${what} ${label}`);
  const t = rt();
  r.flew = r.air.fell + r.air.got; r.share = r.flew ? r.air.got / r.flew : 0;
  r.jamShare = r.waveSec ? r.jamSec / r.waveSec : 0;
  r.best = t.bestWave; r.wave = t.wave;
  r.inRadium = r.inRadium / Math.max(1, r.steps);
  r.towers = t.towers.map(x => x.kind[0] + x.level).join(' ');
  return r;
}

if (process.argv[1] && process.argv[1].endsWith('radium-newcomer.js')) {
  let bad = 0;
  const from = TOWNS.radium.waves.airFrom;
  for (const seed of SEEDS) {
    const r = radiumNewcomer(seed);
    if (r.err) { console.log(`seed ${seed}: ${r.err}`); bad++; continue; }
    const f = x => x == null ? 'never' : x.toFixed(1) + ' min';
    const gcLate = r.gcWon == null || r.gcWon > GC_MOST;
    const miss = !r.flew || r.share >= AIR_MOST || (r.stepAt != null && r.stepDone == null) || gcLate;
    if (miss) bad++;
    // a step that never showed says why (Evaluation 3 fix 3e: "Glowrock step never" on every seed and "Tesla step shown
    // never" on three read as steps the newcomer was never shown; the Glowrock step waits for Radium's wave 20, and the
    // newcomer had won Glowrock by 16 minutes through the new outpost's own steps, and the Tesla step comes only while no
    // Tesla Coil stands, so a newcomer who built one first never needed it)
    const why = (at, first, what) => at != null ? f(at) : first != null ? `never, not needed (${what} at ${f(first)})` : 'never';
    console.log(`seed ${seed}: Tesla step shown ${why(r.stepAt, r.firstTesla, 'a Tesla Coil built')}, cleared ${f(r.stepDone)}, first Tesla ${f(r.firstTesla)}; airships in waves ${from}-${AIR_TO} ${r.air.got} of ${r.flew} through (${Math.round(100 * r.share)}%, want under ${100 * AIR_MOST}%); Jammers ${r.jam.got} of ${r.jam.fell + r.jam.got} through, ${r.jam.pulses} pulses stopped ${r.jam.towers} towers, ${Math.round(100 * r.jamShare)}% of tower-seconds in waves; breaches ${r.breaches.join(',') || 'none'}; best wave ${r.best}, in Radium ${Math.round(100 * r.inRadium)}% of the time; towers ${r.towers}; Glowrock step ${why(r.gcStep, r.gcWon, 'Glowrock won')}, there ${f(r.gcAt)}, won ${f(r.gcWon)}${gcLate ? ' (want within ' + GC_MOST + ' min)' : ''}${miss ? '  MISS' : ''}`);
  }
  console.log(bad ? 'FAIL radium-newcomer: ' + bad + ' miss' : 'ok radium-newcomer');
  process.exit(bad ? 1 : 0);
}
