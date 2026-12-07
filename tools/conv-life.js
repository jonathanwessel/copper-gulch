// node tools/conv-life.js [--seeds 6] [--minutes 60]: the second life's first hour (M7, the top layer part 2a3). Each
// seed's game at the Convention's offer (.checks/conv-snap-N.json, kept by tools/radium-road.js --conv 45) calls the
// Convention and plays on as the active player from Dry Creek (balance.js empire, the release bots' own first hour),
// beside a first life of the same seed. It prints when Dry Creek was won and Iron Ridge founded in each life, and the
// Legacy held. Gate: every second life plays its hour with no crash and with Legacy on its coins.
import fs from 'node:fs';
import path from 'node:path';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { callConvention, legacyHeld } from '../src/core/convention.js';
import { empire } from './balance.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
const SEEDS = arg('seeds', 6), MIN = arg('minutes', 60);
const fails = [];
const m = s => s == null ? 'never' : (s / 60).toFixed(1) + ' min';
console.log('seed | Legacy | Dry Creek won (1st / 2nd life) | Iron Ridge founded (1st / 2nd life)');
for (let seed = 1; seed <= SEEDS; seed++) {
  const f = path.join('.checks', 'conv-snap-' + seed + '.json');
  if (!fs.existsSync(f)) { fails.push('seed ' + seed + ': no ' + f + ' (run tools/radium-road.js --conv 45 first)'); continue; }
  const g = loadGame(decode(fs.readFileSync(f, 'utf8')).game);
  const paid = callConvention(g);
  if (paid < 1) { fails.push('seed ' + seed + ': the snap is not at the offer'); continue; }
  const from = g.stats.steps * .25;
  let two;
  try { two = empire(seed, 'active', { game: g, gulchMinutes: MIN, ridgeMinutes: 1 }); } catch (e) { fails.push('seed ' + seed + ': the second life crashed: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' / ')); continue; }
  const one = empire(seed, 'active', { gulchMinutes: MIN, ridgeMinutes: 1 });
  const legacy = g.towns.drycreek.mods.explain('income', 1).parts.find(p => p.source === 'Legacy');
  if (!legacy) fails.push('seed ' + seed + ': no Legacy on the coins of the new life');
  const found = (o, base) => o.found == null ? null : o.found - base;
  console.log(`  ${seed} | ${legacyHeld(g)} | ${m(one.dc && one.dc.won)} / ${m(two.dc && two.dc.won)} | ${m(found(one, 0))} / ${m(found(two, from))}`);
}
if (fails.length) { console.log('FAIL second life\n' + fails.join('\n')); process.exit(1); }
console.log('ok second life: ' + SEEDS + ' seeds played their first hour after the Convention');
