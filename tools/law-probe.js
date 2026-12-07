// node tools/law-probe.js [--who active,minmax,swarm,economy,defense,shares] [--seeds 1,2,3] [--pairs trade,army,borders]
// [--jobs 14] [--base a]: laws (PLAN.md M7, the top layer part 1). For each strategy and seed it plays that strategy's own
// Mesa-hour game (.checks/strat-snap-<who>-<seed>.json, kept by tools/strategy-empire.js) on to an hour of Radium
// Springs with tools/radium-road.js, once with every pair on the base side and once for each pair with that pair on the
// other side, and prints for each pair which side did better: Radium Springs founded sooner by over CLOSE_MIN minutes,
// else a better Radium best wave by over CLOSE_WAVE, else close. The variety rule asks that each side of each pair is the
// better pick in some run. --none adds a run with no law at all (what a law adds).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const WHO = arg('who', 'active,minmax,swarm,economy,defense,shares').split(','), SEEDS = arg('seeds', '1,2,3').split(',').map(Number);
const PAIRS = arg('pairs', 'trade,army,borders').split(','), JOBS = +arg('jobs', 14), BASE = arg('base', 'a');
// a run's luck: a change too small to matter moved Radium's founding by a median 7 minutes, up to 17 (--luck, 18 runs,
// 2026-12-06), so one seed's win under that is luck: each strategy is judged by the median of its seeds' differences,
// and a side is its better pick only past CLOSE_MIN
export const CLOSE_MIN = 8, CLOSE_WAVE = 1;
const other = s => (s === 'a' ? 'b' : 'a');
const lawsOf = flip => PAIRS.map(p => p + '=' + (flip === '-' ? '-' : p === flip ? other(BASE) : BASE)).join(',');

const jobs = [];
for (const who of WHO) for (const seed of SEEDS) {
  const from = path.join('.checks', 'strat-snap-' + who + '-' + seed + '.json');
  if (!fs.existsSync(from)) { console.log(`${who} ${seed}: no ${from}`); continue; }
  for (const flip of [null, ...PAIRS, ...(process.argv.includes('--none') ? ['-'] : [])]) jobs.push({ who, seed, from, flip, laws: lawsOf(flip) });
  // --luck: the base again with a change too small to matter (CG_LAW_NUDGE), so the two differ by luck alone
  if (process.argv.includes('--luck')) jobs.push({ who, seed, from, flip: 'luck', laws: lawsOf(null), nudge: true });
}
const t0 = Date.now();
const run = j => new Promise(done => {
  let text = '';
  const p = spawn(process.execPath, ['tools/radium-road.js', '--seed', String(j.seed), '--strategy', j.who, '--from', j.from], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CG_LAWS: j.laws, ...(j.nudge ? { CG_LAW_NUDGE: '1' } : {}) } });
  p.stdout.on('data', d => { text += d; }); p.stderr.on('data', d => { text += d; });
  p.on('exit', code => {
    const f = text.match(/Radium Springs founded at ([0-9.]+) h/), w = text.match(/Radium breaches .*?best wave (\d+)/);
    j.found = f ? +f[1] : null; j.wave = w ? +w[1] : null; j.code = code;
    if (j.found == null) j.tail = text.split('\n').slice(-5).join(' | ');
    done(j);
  });
});
const queue = jobs.slice(), active = [];
async function worker() { while (queue.length) await run(queue.shift()); }
await Promise.all(Array.from({ length: Math.min(JOBS, jobs.length) }, worker));

const key = j => j.who + ' ' + j.seed;
const groups = {};
for (const j of jobs) (groups[key(j)] ||= {})[j.flip === null ? 'base' : j.flip] = j;
const wins = {}, luck = [];
const fmt = j => (j ? (j.found == null ? 'never' : j.found.toFixed(2) + ' h') + ' w' + (j.wave ?? '?') : '-');
console.log(`laws probe: base side ${BASE} on every pair, then one pair flipped (Radium founded, Radium best wave)`);
for (const [k, g] of Object.entries(groups)) {
  const parts = [k + ': base ' + fmt(g.base)];
  if (g['-']) parts.push('none ' + fmt(g['-']));
  if (g.luck) { const d = Math.abs((g.luck.found ?? 99) - (g.base.found ?? 99)) * 60; luck.push(d); parts.push('luck ' + fmt(g.luck) + ' (' + d.toFixed(0) + ' min)'); }
  for (const p of PAIRS) {
    const a = g.base, b = g[p];
    if (!a || !b) continue;
    let win = 'close';
    const fa = a.found ?? 99, fb = b.found ?? 99;
    if (Math.abs(fa - fb) * 60 > CLOSE_MIN) win = fa < fb ? BASE : other(BASE);
    else if (a.wave != null && b.wave != null && Math.abs(a.wave - b.wave) > CLOSE_WAVE) win = a.wave > b.wave ? BASE : other(BASE);
    (wins[p] ||= { a: [], b: [], close: [] })[win].push(k);
    parts.push(`${p} ${other(BASE)} ${fmt(b)} (${win})`);
  }
  console.log('  ' + parts.join(', '));
  for (const j of Object.values(g)) if (j.tail) console.log('    ' + (j.flip ?? 'base') + ': ' + j.tail);
}
for (const p of PAIRS) { const w = wins[p] || { a: [], b: [], close: [] }; console.log(`${p} by seed: a better in ${w.a.length} (${w.a.join(', ')}), b better in ${w.b.length} (${w.b.join(', ')}), close ${w.close.length}`); }
// The gate (decided 2026-12-06 on 6 seeds): each side of each pair is the better pick in some run by more than
// CLOSE_MIN (the box's variety rule, per seed), and no side is a trap, worse than the other by more than CLOSE_MIN for
// every strategy (by strategy: the median over its seeds of flipped - base, in minutes of Radium's founding; negative:
// the flipped side founds sooner). The median of 6 seeds moves about 3 minutes by luck, a run up to 17, so a side that
// wins one run is not enough alone, and a pair as even as Trade (within 5 minutes for five strategies of six) is
// balance, not a failure.
const fails = [];
for (const p of PAIRS) {
  const by = {}, won = { a: [], b: [] };
  for (const g of Object.values(groups)) { const a = g.base, b = g[p]; if (!a || !b) continue; (by[a.who] ||= []).push(((b.found ?? 99) - (a.found ?? 99)) * 60); }
  const line = [];
  for (const [who, d] of Object.entries(by)) {
    const m = d.slice().sort((x, y) => x - y)[d.length >> 1], side = m < -CLOSE_MIN ? other(BASE) : m > CLOSE_MIN ? BASE : null;
    if (side) won[side].push(who);
    line.push(`${who} ${m >= 0 ? '+' : ''}${m.toFixed(0)}${side ? ' ' + side : ''}`);
  }
  console.log(`${p} by strategy (median minutes, ${other(BASE)} against ${BASE}): ${line.join(', ')}`);
  const w = wins[p] || { a: [], b: [] };
  for (const s of ['a', 'b']) {
    if (!w[s].length) fails.push(`${p} ${s} is the better pick in no run`);
    if (won[s === 'a' ? 'b' : 'a'].length === Object.keys(by).length) fails.push(`${p} ${s} is a trap: worse for every strategy`);
  }
}
console.log(fails.length ? 'FAIL ' + fails.join('; ') : 'ok each side of each pair is the better pick in some run, and none is a trap');
process.exitCode = fails.length ? 1 : 0;
if (luck.length) { const a = luck.slice().sort((x, y) => x - y); console.log(`luck: founding moved ${a.map(x => x.toFixed(0)).join(', ')} minutes by a change too small to matter (median ${a[a.length >> 1].toFixed(0)}, CLOSE_MIN ${CLOSE_MIN})`); }
console.log(`(${((Date.now() - t0) / 60000).toFixed(1)} min, ${jobs.length} runs)`);
