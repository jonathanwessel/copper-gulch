// node tools/legacy-probe.js [--who active,minmax,swarm,economy,defense] [--seeds 1,2,3,4,5,6] [--jobs 14] [--tag T]
// [--hours 20] [--luck active,swarm] [--claims X] [--flips ba,ab]: the Legacy pairs by strategy (PLAN.md M7, the top layer part 3c). For each strategy
// and seed it plays the second life (tools/second-life.js --who S) from the active player's offer snap once with every
// pair on its first side ("aa": Old Trails and Capital Plans) and once with each pair flipped ("ba": Land Claims,
// "ab": Old Favors), and prints for each pair which side reached the Convention's offer again sooner, by strategy (the
// median over its seeds of flipped - base, in minutes), as tools/law-probe.js judges the laws. --luck S,T adds for those
// strategies the base again with a change too small to matter (CG_LEGACY_NUDGE: the Legacy's coins a thousandth higher),
// so the two differ by luck alone, and the close line is judged against it. --claims X sets Land Claims' share more deeds
// from waves in every run (tuning), --favors N Old Favors' Influence, --flips ba plays only that flip beside the base,
// --reuse T reads the base runs of an earlier probe with tag T, --reuse-flip T its flipped runs (the flip holds Old Favors,
// so --plans leaves an "ab" run as it was; part 3c2), --plans X sets Capital Plans' share off every upgrade (tuning).
// The gate (the variety rule): each side of each pair is the better pick for some strategy by more than CLOSE_MIN, and
// no side is a trap (worse for every strategy).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { LEGACY_PERKS } from '../src/data/legacy.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const WHO = arg('who', 'active,minmax,swarm,economy,defense').split(','), SEEDS = arg('seeds', '1,2,3,4,5,6').split(',').map(Number);
const JOBS = +arg('jobs', 14), TAG = arg('tag', 'lp'), HOURS = arg('hours', '20');
const LUCK = (arg('luck', '') || '').split(',').filter(Boolean), CLAIMS = arg('claims', null), FAVORS = arg('favors', null), PLANS = arg('plans', null), REUSE = arg('reuse', null), REUSE_FLIP = arg('reuse-flip', null), FLIPS_ONLY = arg('flips', 'ba,ab').split(',');
// a side is a strategy's better pick only past this many minutes of the offer's time (first guess, judged against --luck)
export const CLOSE_MIN = +arg('close', 20);
const FLIPS = { ba: LEGACY_PERKS[0].id, ab: LEGACY_PERKS[1].id };
// a run that never reached the offer counts as this many hours, as law-probe counts a town never founded
const NEVER = 99;

fs.mkdirSync('.checks', { recursive: true });
const jobs = [];
for (const seed of SEEDS) for (const who of WHO) {
  for (const sides of ['aa', ...FLIPS_ONLY]) jobs.push({ who, seed, sides });
  if (LUCK.includes(who)) jobs.push({ who, seed, sides: 'aa', luck: true });
}
// Capital Plans is a base side, so a base played before with other numbers is not this base
if (REUSE && PLANS != null) throw new Error('--reuse reads base runs, which --plans changes: play the base again');
const t0 = Date.now();
const run = j => new Promise(done => {
  // --reuse T: a base run (aa, no nudge) already played under tag T is read, not played again (the base holds neither flipped side, so --claims and --favors leave it as it was; --plans changes it, so the two are refused together)
  // --reuse-flip T: a flipped run played under tag T, read the same way (Capital Plans is in the base only, so --plans leaves it)
  const from = j.luck ? null : j.sides === 'aa' ? REUSE : REUSE_FLIP;
  const old = from ? path.join('.checks', `legacy-${from}-${j.who}-${j.seed}-${j.sides}.txt`) : null;
  const oldLine = old && fs.existsSync(old) ? fs.readFileSync(old, 'utf8').split('\n').find(l => l.startsWith('result ')) : null;
  if (oldLine) { j.code = 0; j.r = JSON.parse(oldLine.slice(7)); done(j); return; }
  const file = path.join('.checks', `legacy-${TAG}-${j.who}-${j.seed}-${j.sides}${j.luck ? '-luck' : ''}.txt`), out = fs.openSync(file, 'w');
  const p = spawn(process.execPath, ['tools/second-life.js', '--seed', String(j.seed), '--sides', j.sides, '--who', j.who, '--hours', HOURS],
    { stdio: ['ignore', out, out], env: { ...process.env, ...(j.luck ? { CG_LEGACY_NUDGE: '1' } : {}), ...(CLAIMS != null ? { CG_CLAIMS: CLAIMS } : {}), ...(FAVORS != null ? { CG_FAVORS: FAVORS } : {}), ...(PLANS != null ? { CG_PLANS: PLANS } : {}) } });
  p.on('exit', code => {
    fs.closeSync(out);
    const txt = fs.readFileSync(file, 'utf8'), line = txt.split(/\r?\n/).find(l => l.startsWith('result '));
    j.code = code; j.r = line ? JSON.parse(line.slice(7)) : null;
    if (!j.r) j.tail = txt.trim().split(/\r?\n/).slice(-3).join(' | ');
    console.log(`  done ${j.who} ${j.seed} ${j.sides}${j.luck ? ' luck' : ''}: ${j.r ? 'offer ' + fmt(j) : 'no result (exit ' + code + ')'} (${((Date.now() - t0) / 60000).toFixed(0)} min)`);
    done(j);
  });
});
const at = j => (j && j.r && j.r.conv != null ? j.r.conv / 3600 : NEVER);
const fmt = j => (!j || !j.r ? '-' : (j.r.conv == null ? 'never' : at(j).toFixed(2) + ' h') + ' (Radium ' + (j.r.radium == null ? 'never' : (j.r.radium / 3600).toFixed(2) + ' h') + ', deeds ' + j.r.deeds + ')');
const queue = jobs.slice();
async function worker() { while (queue.length) await run(queue.shift()); }
await Promise.all(Array.from({ length: Math.min(JOBS, jobs.length) }, worker));

const groups = {};
for (const j of jobs) (groups[j.who + ' ' + j.seed] ||= {})[j.luck ? 'luck' : j.sides] = j;
console.log('legacy probe: base aa (Old Trails, Capital Plans), then one pair flipped (the offer again, Radium founded, deeds held)');
const luck = [];
for (const [k, g] of Object.entries(groups)) {
  const parts = [k + ': aa ' + fmt(g.aa)];
  for (const s of ['ba', 'ab']) parts.push(s + ' ' + fmt(g[s]));
  if (g.luck) { const d = Math.abs(at(g.luck) - at(g.aa)) * 60; luck.push(d); parts.push('luck ' + fmt(g.luck) + ' (' + d.toFixed(0) + ' min)'); }
  console.log('  ' + parts.join(', '));
  for (const j of Object.values(g)) if (j.tail) console.log('    ' + j.sides + ': ' + j.tail);
  for (const j of Object.values(g)) for (const [id, n] of Object.entries((j.r && j.r.unfollowed) || {})) if (n > 30) console.log(`    ${j.sides}: the late bot sat ${n} min under "${id}" (rule 34)`);
}
const fails = [];
for (const [flip, pair] of Object.entries(FLIPS).filter(([f]) => FLIPS_ONLY.includes(f))) {
  const P = LEGACY_PERKS.find(p => p.id === pair), by = {}, won = { a: [], b: [] };
  for (const g of Object.values(groups)) { if (!g.aa || !g[flip]) continue; (by[g.aa.who] ||= []).push((at(g[flip]) - at(g.aa)) * 60); }
  const line = [];
  for (const [who, d] of Object.entries(by)) {
    const m = d.slice().sort((x, y) => x - y)[d.length >> 1], side = m < -CLOSE_MIN ? 'b' : m > CLOSE_MIN ? 'a' : null;
    if (side) won[side].push(who);
    line.push(`${who} ${m >= 0 ? '+' : ''}${m.toFixed(0)}${side ? ' ' + P[side].name : ''} [${d.map(x => x.toFixed(0)).join(' ')}]`);
  }
  console.log(`${P.a.name} or ${P.b.name} by strategy (median minutes to the offer, ${P.b.name} against ${P.a.name}): ${line.join(', ')}`);
  for (const s of ['a', 'b']) {
    if (!won[s].length) fails.push(`${P[s].name} is the better pick for no strategy`);
    if (won[s === 'a' ? 'b' : 'a'].length === Object.keys(by).length) fails.push(`${P[s].name} is a trap: worse for every strategy`);
  }
}
if (luck.length) { const a = luck.slice().sort((x, y) => x - y); console.log(`luck: the offer moved ${a.map(x => x.toFixed(0)).join(', ')} minutes by a change too small to matter (median ${a[a.length >> 1].toFixed(0)}, CLOSE_MIN ${CLOSE_MIN})`); }
console.log((fails.length ? 'FAIL ' + fails.join('; ') : 'ok each side of each Legacy pair is the better pick for some strategy, and none is a trap') + ` (${((Date.now() - t0) / 60000).toFixed(1)} min, ${jobs.length} runs)`);
process.exitCode = fails.length ? 1 : 0;
