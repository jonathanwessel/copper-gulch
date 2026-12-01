// node tools/wall-probe.js --from <snap> --strategy <who> [--seed N] [--hours H]: one strategy's Mesa climb to its charter
// on the road to Radium Springs (Radium Springs part 1c, 2026-12-01: minmax and economy signed the Mesa's charter at
// waves 58-59 at about 17 h, against wave 63 at 13 h for the others). Plays toRadium (tools/balance.js) from a Mesa-hour
// game (tools/strategy-empire.js keeps one per run in .checks/strat-snap-<who>-<seed>.json) and prints every half hour of
// play: the Mesa's wave and best wave, its losses and why, its towers, the purse, and the coins spent in that half hour
// by what was bought and where (a drop in the purse goes to the first buy of its step).
import fs from 'node:fs';
import { capitalPick, toRadium, tune } from './balance.js';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const who = arg('strategy', 'economy'), seed = +arg('seed', 1), file = arg('from', `.checks/strat-snap-${who}-${seed}.json`);
const g = loadGame(decode(fs.readFileSync(file, 'utf8')).game);
const now = () => g.stats.steps * .25, out = {}, k = n => Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1e3) + 'K';
out.pick = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t));
let pend = [], prev = g.shared.purse.coins, sum = {}, losses = [], next = Math.ceil(now() / 1800 + 1e-9) * 1800;
const tag = what => e => pend.push(what + '@' + e.town);
for (const n of ['tower:build', 'tower:upgrade', 'build', 'foreman:hire', 'node:buy', 'air:up', 'institution:found']) g.bus.on(n, tag(n));
g.bus.on('breach', e => { if (e.town === 'mesa') losses.push(e.wave + (e.why ? ' ' + e.why : '')); });
const step = g.step.bind(g);
g.step = dt => {
  step(dt);
  const purse = g.shared.purse.coins;
  if (pend.length && purse < prev) sum[pend[0]] = (sum[pend[0]] || 0) + prev - purse;
  pend = []; prev = purse;
  if (now() < next) return;
  next += 1800;
  const m = g.towns.mesa, top = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([x, v]) => x + ' ' + k(v)).join(', ');
  console.log(`${(now() / 3600).toFixed(1)} h | Mesa wave ${m.wave} best ${m.bestWave}${m.waves.hold ? ' held' : ''} | losses ${losses.join(',') || '-'} | purse ${k(purse)} | towers ${m.towers.map(t => t.kind[0] + t.level).join(' ')} | spent ${top}`);
  sum = {}; losses = [];
};
// --tune k=v,...: try a bot number in this process (tune in tools/balance.js)
for (const kv of (arg("tune") || "").split(",").filter(Boolean)) { const [a, b] = kv.split("="); tune(a, +b); }
const hours = +arg("hours", 7);
toRadium(seed, g, who, out, now, { maxMinutes: now() / 60 + hours * 60 });
console.log(`${who} ${seed}: Radium ${out.radiumFound == null ? 'never' : (out.radiumFound / 3600).toFixed(2) + ' h'}, charter ${out.rSigned ? 'wave ' + out.rSigned.wave : 'none'}`);
