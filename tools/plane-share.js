// node tools/plane-share.js [--files a.json,b.json] [--waves 6] [--hit .02]: the planes' share box (PLAN.md M7, rule 67).
// From the active player's games an hour into Thunder Mesa (.checks/radium-snap-N.json, kept by tools/mesa-road.js),
// the Mesa plays its next waves from where it stands on a copy whose vault never falls, with its planes as the save has
// them (count and Bigger loads), and again with no planes. Per wave it prints the raiders, the bosses, the towers' damage
// and the planes', and the raiders that got through with and without the patrol; so it shows whether the share is high
// because the planes hit hard or because the towers do little. --hit tries another patrol shot in this process only.
import fs from 'node:fs';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { Town } from '../src/core/town.js';
import { fight, startWave } from '../src/core/defense.js';
import { STEP } from '../src/core/clock.js';
import { AIR } from '../src/data/air.js';
import { FOES } from '../src/data/foes.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const FILES = arg('files', [1, 2, 3, 4, 5, 6].map(n => '.checks/radium-snap-' + n + '.json').filter(f => fs.existsSync(f)).join(',')).split(',').filter(Boolean);
const WAVES = +arg('waves', 6), TOWN = arg('town', 'mesa');
if (arg('hit') != null) AIR.hit = +arg('hit');
const k = n => n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'K' : Math.round(n) + '';

function play(g0, town, w, air) {
  const c = Town.fromJSON(town.toJSON(), town.def);
  c.vault = { hp: 1e15, max: 1e15 }; c.arms = { t: 0, cd: 0, clock: 0 };
  for (const t of c.towers) t.cd = 0;
  c.wave = w - 1; c.won = false;
  Object.assign(c.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [], shells: [], fires: [], bossLeaked: false });
  const rows = [];
  let row = null;
  const g = { active: c.id, catching: false, dealt: {}, airDealt: {}, towns: { [c.id]: c }, shared: air ? { air: JSON.parse(JSON.stringify({ ...air, patrol: c.id, clock: 0 })) } : {},
    bus: { emit(type, e) { if (!row) return; if (type === 'leak') { row.through++; if (e.boss) row.bosses++; } } } };
  for (let i = 0; i < WAVES; i++) {
    if (!startWave(g, c)) break;
    const q = c.waves.queue.slice();
    row = { wave: c.wave, n: q.length, boss: q.filter(x => FOES[x] && FOES[x].boss).length, through: 0, bosses: 0, secs: 0 };
    const tw0 = Object.values(g.dealt[c.id] || {}).reduce((a, b) => a + b, 0), a0 = (g.airDealt[c.id] || {}).planes || 0;
    for (let n = 0; c.waves.phase === 'wave' && n < 40000; n++) { fight(g, c, STEP); row.secs += STEP; }
    row.towers = Object.values(g.dealt[c.id] || {}).reduce((a, b) => a + b, 0) - tw0;
    row.planes = ((g.airDealt[c.id] || {}).planes || 0) - a0;
    rows.push(row);
    c.vault.hp = 1e15;
  }
  return rows;
}

let allT = 0, allP = 0;
for (const f of FILES) {
  const g = loadGame(decode(fs.readFileSync(f, 'utf8')).game), t = g.towns[TOWN], a = g.shared.air;
  if (!t || !a || !a.built) { console.log(f + ': no ' + TOWN + ' or no Airfield'); continue; }
  const planes = (a.jobs || []).filter(j => j === 'patrol').length || AIR.planes;
  const w = t.bestWave + 1;
  console.log(`${f} | ${TOWN} best wave ${t.bestWave}, towers ${t.towers.length} (${t.towers.map(x => x.kind[0] + x.level).join(' ')}) | planes ${planes}, ups ${JSON.stringify(a.ups)}`);
  const on = play(g, t, w, a), off = play(g, t, w, null);
  let T = 0, P = 0;
  on.forEach((r, i) => {
    T += r.towers; P += r.planes;
    console.log(`  wave ${r.wave}: ${r.n} raiders, ${r.boss} boss, ${r.secs.toFixed(0)} s | towers ${k(r.towers)}, planes ${k(r.planes)} = ${(100 * r.planes / (r.towers + r.planes || 1)).toFixed(1)}% | through ${r.through} (${r.bosses} boss) with, ${off[i] ? off[i].through + ' (' + off[i].bosses + ' boss)' : '-'} without`);
  });
  allT += T; allP += P;
  console.log(`  share over ${on.length} waves ${(100 * P / (T + P || 1)).toFixed(1)}%`);
}
console.log(`all files: planes ${(100 * allP / (allT + allP || 1)).toFixed(1)}% at hit ${AIR.hit}`);
