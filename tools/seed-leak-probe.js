// node tools/seed-leak-probe.js [--bot newcomer|active] [--seed 3] [--before 1,2] [--minutes 600] [--bmin 600]
//   [--every 30] [--order alone-first|x]: plays one seed of a bot, and the same seed after the --before seeds in the
// same process, and prints where the two first differ (PLAN.md M6b, the climb probe's seeds share state in one process).
// A seed must read the same however many seeds ran before it in one process. With --order x it only prints the seed's
// marks after the --before seeds, so a second process run with --before "" gives the reading alone (a seed run first in
// the same process would fill any shared memo itself and hide what it leaks).
//   newcomer: tools/firstplay.js for --minutes, its marks every --every minutes (the purse, each town's wave and towers).
//   active: tools/balance.js empire() through the Capital and Silver Falls, its result as one line a top-level field.
// Found with it: the bots' road memos (cover, along, lineShare in tools/balance.js) kept a number worked out from
// whichever reach in a 0.01 rounding came first, so seed 3 read seed 2's numbers from Iron Ridge's charter on.
import { newcomer } from './firstplay.js';
import { empire } from './balance.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const BOT = arg('bot', 'newcomer'), SEED = +arg('seed', 3), BEFORE = String(arg('before', '1,2')).split(',').filter(Boolean).map(Number);
const MIN = +arg('minutes', 600), EVERY = +arg('every', 30) * 60, BMIN = +arg('bmin', 600);
const ORDER = arg('order', 'alone-first');

export function marks(seed, minutes, every = EVERY) {
  const out = [];
  newcomer(seed, minutes, (g, at) => {
    if (g.stats.steps % (every * 4) !== 0) return false;
    const towns = Object.values(g.towns).map(t => `${t.id}:w${t.wave}/${t.bestWave} v${Math.round(t.vault.hp)} t${t.towers.length}:${t.towers.reduce((a, x) => a + x.level, 0)}`).join(' ');
    out.push({ at, line: `purse ${Math.round(g.shared.purse.coins)} ${towns}` });
    return false;
  });
  return out;
}
const flat = v => JSON.stringify(v, (k, x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x));
export function activeMarks(seed) {
  const e = empire(seed, 'active', { capital: true, falls: true });
  return Object.keys(e).filter(k => k !== 'fallsSnap').map(k => ({ at: k, line: k + ' ' + flat(e[k]).slice(0, 400) }));
}
const run = (seed, min) => (BOT === 'active' ? activeMarks(seed) : marks(seed, min));
if (process.argv[1] && process.argv[1].split(String.fromCharCode(92)).join('/').endsWith('tools/seed-leak-probe.js')) {
  let alone = null, after;
  if (ORDER === 'alone-first') { alone = run(SEED, MIN); for (const s of BEFORE) run(s, BMIN); after = run(SEED, MIN); }
  else { for (const s of BEFORE) run(s, BMIN); after = run(SEED, MIN); }
  if (!alone) { for (const m of after) console.log((typeof m.at === 'number' ? Math.round(m.at / 60) + ' ' : '') + m.line); process.exit(0); }
  const i = alone.findIndex((m, k) => !after[k] || m.line !== after[k].line);
  if (i < 0) { console.log(`seed ${SEED}: the same alone and after seeds ${BEFORE.join(',')} (${alone.length} marks)`); process.exitCode = 0; }
  else { console.log(`seed ${SEED}: differs first at ${alone[i].at}`); console.log('  alone ' + alone[i].line); console.log('  after ' + (after[i] ? after[i].line : '-')); process.exitCode = 1; }
}
