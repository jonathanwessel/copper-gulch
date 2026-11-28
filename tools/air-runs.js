// node tools/air-runs.js [--files .checks/mesa-end-1.json,...] [--waves 4] [--sets "hit=.02;hit=.03,planes=3"]: runs of the
// waves for the Airfield's patrol (PLAN.md M6b, the airfield part 1), the way tools/tesla-runs.js runs a tower. From the
// active player's games an hour into Thunder Mesa (.checks/mesa-end-N.json, kept by tools/tesla-runs.js), every town and
// outpost with towers plays its next waves from its wall (the wave after its best) on a copy with a vault that never
// falls, without the patrol, with it, and with the patrol and no towers. Prints, per town, the vault hits taken, the
// bosses that got through, and the planes' share of the damage; then how many walls the patrol turned (a boss that got
// through without it and fell with it) and the worst share the planes alone stop.
import fs from 'node:fs';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { Town } from '../src/core/town.js';
import { fight, startWave } from '../src/core/defense.js';
import { STEP } from '../src/core/clock.js';
import { AIR } from '../src/data/air.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const FILES = arg('files', [1, 2, 3, 4, 5, 6].map(n => '.checks/mesa-end-' + n + '.json').filter(f => fs.existsSync(f)).join(',')).split(',').filter(Boolean);
const WAVES = +arg('waves', 4);
const base = { ...AIR };

/* WAVES waves from wave w on a copy of the town: vault hits, raiders through, bosses through, and damage by who. */
function runs(town, w, { planes, towers = true }) {
  const c = Town.fromJSON(town.toJSON(), town.def);
  c.vault = { hp: 1e15, max: 1e15 }; c.arms = { t: 0, cd: 0, clock: 0 };
  if (!towers) c.towers = [];
  for (const t of c.towers) t.cd = 0;
  c.wave = w - 1; c.won = false;
  Object.assign(c.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [], shells: [], fires: [], bossLeaked: false });
  const out = { hits: 0, through: 0, killed: 0, bosses: 0, bossWaves: 0 };
  const g = { active: c.id, catching: false, dealt: {}, airDealt: {}, towns: { [c.id]: c }, shared: planes ? { air: { built: true, patrol: c.id, clock: 0 } } : {},
    bus: { emit(type, e) { if (type === 'leak') { out.hits += e.hp; out.through++; if (e.boss) out.bosses++; } if (type === 'kill') out.killed++; } } };
  for (let k = 0; k < WAVES; k++) {
    if (!startWave(g, c)) break;
    if (c.waves.queue.some(q => q === (c.def.bossAt && c.def.bossAt[c.wave]) || q === c.def.boss || q === 'wagon')) out.bossWaves++;
    for (let n = 0; c.waves.phase === 'wave' && n < 40000; n++) fight(g, c, STEP);
    c.vault.hp = 1e15;
  }
  const tw = Object.values(g.dealt[c.id] || {}).reduce((a, b) => a + b, 0), air = (g.airDealt[c.id] || {}).planes || 0;
  out.share = tw + air > 0 ? air / (tw + air) : 0;
  return out;
}

for (const set of (arg('sets', '') || '').split(';')) {
  Object.assign(AIR, base);
  for (const kv of set.split(',').filter(Boolean)) { const [k, v] = kv.split('='); AIR[k] = +v; }
  console.log(`set ${set || 'as shipped'} | hit ${AIR.hit}, planes ${AIR.planes}, rate ${AIR.rate} | ${WAVES} waves from each wall`);
  let turned = 0, walls = 0, worstAlone = 0, shares = [];
  for (const f of FILES) {
    const g = loadGame(decode(fs.readFileSync(f, 'utf8')).game);
    for (const t of Object.values(g.towns)) {
      if (!t.towers.length || !t.def.board) continue;
      const w = (t.won ? t.wave : t.bestWave + 1);
      const off = runs(t, w, { planes: 0 }), on = runs(t, w, { planes: AIR.planes }), alone = runs(t, w, { planes: AIR.planes, towers: false });
      const stop = alone.killed / Math.max(1, alone.killed + alone.through);
      worstAlone = Math.max(worstAlone, stop); shares.push(on.share);
      if (off.bosses > 0) { walls++; if (on.bosses < off.bosses) turned++; }
      console.log(`${f.replace(/^.*mesa-end-/, 'seed ').replace('.json', '')} | ${t.id.padEnd(10)} from wave ${String(w).padStart(2)} | without: ${String(Math.round(off.hits)).padStart(4)} hits, ${off.through} through, ${off.bosses} bosses | with: ${String(Math.round(on.hits)).padStart(4)} hits, ${on.through} through, ${on.bosses} bosses, planes ${(100 * on.share).toFixed(1)}% | planes alone stop ${(100 * stop).toFixed(0)}%`);
    }
  }
  shares.sort((a, b) => a - b);
  console.log(`set ${set || 'as shipped'} | walls turned ${turned} of ${walls} | planes' median share ${(100 * (shares[shares.length >> 1] || 0)).toFixed(1)}%, most ${(100 * (shares[shares.length - 1] || 0)).toFixed(1)}% | planes alone stop at most ${(100 * worstAlone).toFixed(0)}%`);
}
