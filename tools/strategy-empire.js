// node tools/strategy-empire.js [--seeds 6] [--nomesa] [--noradium] [--who active,minmax,swarm,economy,defense] [--lanes 12]: each strategy's
// own empire run, from a new game through the Capital and Silver Falls to Thunder Mesa (part 1c, 2026.11.26-7) (empire() in tools/balance.js with the Capital and
// the Falls), side by side in child processes. Prints per run when each place opened, the Ridge's best wave every half
// hour of the Falls save, and the Ridge's towers at the end, then the median time each strategy opens Silver Falls
// against the best one (PLAN.md M6a, the swarm's Ridge wall: the Falls strategy table starts every strategy from the
// active player's game, so no gate saw a strategy that never got there on its own).
// Since Radium Springs part 1c (2026-12-01) each run goes on from its own Mesa hour to Radium Springs (toRadium) and
// gates it the same way: founded on more than half the seeds, each median within 25% of the best, wave 10 at 7-9 minutes.
// Since Market depth part 3c2a (2026-12-04) `shares` is one more strategy: the active player's game to the end of the Mesa's
// first hour, then shares first on to an hour of Radium Springs (tools/shares.js); each run prints its shares, and a run
// whose shares carry over SHARE_MOST of the empire's coins fails.
// One run alone: node tools/strategy-empire.js --one <who> <seed>.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const argv = process.argv, arg = (k, d) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : d; };
/* A strategy's road to Radium Springs stops here, in hours of play from the new game: past the active player's window
   (RADIUM_AT, 12-17 h) by more than the gate's 25% from its best seed, so a run stopped here fails the gate anyway. */
export const RADIUM_STOP = 24;
const h = x => x == null ? 'never' : (x / 3600).toFixed(2) + ' h';

if (argv.includes('--one')) {
  const i = argv.indexOf('--one'), who = argv[i + 1], seed = +argv[i + 2];
  const { empire, toRadium } = await import('./balance.js');
  const { asStrategy } = await import('./shares.js'), [strat, first] = asStrategy(who);
  // on to Thunder Mesa too unless --nomesa (PLAN.md M6b, part 1c)
  const toMesa = !argv.includes('--nomesa');
  const e = empire(seed, strat, { capital: true, falls: true, mesa: toMesa, laws: who }), g = e.game, rt = g.towns.ridge;
  // and on to Radium Springs from the Mesa's hour unless --noradium (Radium Springs part 1c): the active player's road
  // (toRadium) played the strategy's own way, stopped at RADIUM_STOP hours of play so a strategy that never gets there
  // costs a bounded run
  const toRad = toMesa && !argv.includes('--noradium') && e.mesa != null;
  // the game at the end of the Mesa's hour is kept in .checks/strat-snap-<who>-<seed>.json, so one strategy's road to
  // Radium can be tried again in a few minutes: node tools/radium-road.js --seed N --strategy <who> --from <that file>
  if (toRad) {
    const { encode } = await import('../src/core/save.js'), fs = await import('node:fs');
    fs.mkdirSync('.checks', { recursive: true });
    fs.writeFileSync('.checks/strat-snap-' + who + '-' + seed + '.json', encode(g, 0));
    toRadium(seed, g, strat, e, () => g.stats.steps * .25, { maxMinutes: RADIUM_STOP * 60, sharesFirst: first });
  }
  const kinds = {}; for (const x of (rt && rt.towers) || []) kinds[x.kind] = (kinds[x.kind] || []).concat(x.level);
  const spots = rt ? rt.def.board.spots.length : 0;
  console.log(JSON.stringify({
    who, seed, dc: e.dc && e.dc.won, found: e.found, capital: e.capital ?? null, falls: e.fallsFound ?? null,
    ridgeAtCap: e.capSave ? e.capSave.final.best : null, ridgeBest: rt ? rt.bestWave : null, ridgeWave: rt ? rt.wave : null,
    log: e.fLog || [], towers: Object.entries(kinds).map(([k, v]) => k + ' ' + v.sort((a, b) => b - a).join(',')).join(' · '),
    pads: (rt ? rt.towers.length : 0) + '/' + spots, losses: rt ? (rt.breaches || 0) : null, end: g.stats.steps * .25,
    mesaRun: toMesa && e.fallsFound != null, mesa: e.mesaFound ?? null, mHeld: e.mHeld || 0, mPrice: e.mPriceMin ?? null, mSigned: e.mSigned || null,
    mW10: e.mesa ? e.mesa.w10 : null, mEarly: e.mesa ? e.mesa.breaches.filter(w => w <= 3) : [], fallsBest: g.towns.falls ? g.towns.falls.bestWave : null,
    mLog: (e.mLog || []).map(([hh, p, all, best]) => [hh, Math.round(p / 1e3), Math.round(all / 1e3), best]),
    mTowers: g.towns.mesa ? g.towns.mesa.towers.map(t => t.kind[0] + t.level).join(' ') : '',
    airUps: e.mesa && e.mesa.air ? e.mesa.air.ups || [] : [],
    radRun: toRad, radium: toRad ? e.radiumFound ?? null : null, rHeld: e.rHeld || 0, rPrice: e.rPriceMin ?? null,
    rSigned: e.rSigned || null, rW10: e.radium ? e.radium.w10 : null, rEarly: e.radium ? e.radium.breaches.filter(w => w <= 3) : [],
    rLog: (e.rLog || []).map(([hh, p, all, best, uni, deeds]) => [hh, Math.round(p / 1e3), Math.round(all / 1e3), best, uni, deeds]),
    rTowers: g.towns.radium ? g.towns.radium.towers.map(t => t.kind[0] + t.level).join(' ') : '',
    shares: e.shareSum || null, rEnd: g.towns.radium ? g.towns.radium.bestWave : null, rIncome: e.radium && e.radium.allAt ? Object.values(e.radium.allAt).pop() ?? null : null,
  }));
  process.exit(0);
}

const seeds = +arg('seeds', 6), who = arg('who', 'active,minmax,swarm,economy,defense,shares').split(','), lanes = +arg('lanes', 10);
const jobs = []; for (const w of who) for (let s = 1; s <= seeds; s++) jobs.push([w, s]);
const me = fileURLToPath(import.meta.url), runs = [];
let next = 0;
const lane = async () => {
  while (next < jobs.length) {
    const [w, s] = jobs[next++];
    const out = await new Promise(done => {
      let buf = '';
      const p = spawn(process.execPath, [me, '--one', w, String(s)], { stdio: ['ignore', 'pipe', 'inherit'] });
      p.stdout.on('data', d => { buf += d; });
      p.on('exit', () => done(buf));
    });
    const line = out.trim().split(/\r?\n/).filter(l => l.startsWith('{')).pop();
    if (!line) { console.log(`${w} ${s}: no result`); continue; }
    const r = JSON.parse(line); runs.push(r);
    const half = r.log.filter(([t]) => Math.abs(t * 2 - Math.round(t * 2)) < .05).map(([t, w2, k]) => `${t}h w${w2} ${k}K`).join(' ');
    console.log(`${r.who} ${r.seed} | Dry Creek ${h(r.dc)} | Ridge ${h(r.found)} | Capital ${h(r.capital)} (Ridge best ${r.ridgeAtCap}) | Falls ${h(r.falls)} | Ridge best ${r.ridgeBest}, pads ${r.pads}, ${r.towers} | ${half}`);
    if (r.mesaRun) console.log(`   Mesa ${h(r.mesa)} (Falls best ${r.fallsBest}, charter ${r.mSigned ? h(r.mSigned.at) + ' w' + r.mSigned.wave : 'none'}, held ${Math.round(r.mHeld / 60)} min${r.mPrice == null ? '' : ' of a ' + Math.round(r.mPrice) + ' min price'}) | wave 10 ${r.mW10 == null ? 'never' : (r.mW10 / 60).toFixed(1) + ' min'} | breaches 1-3 ${r.mEarly.join(',') || 'none'} | ${r.mTowers} | each hour ${r.mLog.map(([hh, p, all, b]) => hh + 'h ' + p + 'K ' + all + 'K/min w' + b).join(', ')}`);
    if (r.shares) { const x = r.shares; console.log(`   Shares: Stock Exchange ${h(x.founded)}, ${x.buys} bought ${JSON.stringify(x.towns)}, spent ${Math.round(x.spent / 1e6)}M, sold ${Math.round(x.back / 1e6)}M, held ${Math.round(x.held / 1e6)}M, net ${Math.round(x.net / 1e3)}K, added ${Math.round(x.added / 1e3)}K, ${(100 * x.part).toFixed(1)}% of the empire's coins | Radium best ${r.rEnd}, ${Math.round((r.rIncome || 0) / 1e3)}K/min at its hour's end`); }
    if (r.radRun) console.log(`   Radium ${h(r.radium)} (charter ${r.rSigned ? h(r.rSigned.at) + ' w' + r.rSigned.wave : 'none'}, held ${Math.round(r.rHeld / 60)} min${r.rPrice == null ? '' : ' of a ' + Math.round(r.rPrice) + ' min price'}) | wave 10 ${r.rW10 == null ? 'never' : (r.rW10 / 60).toFixed(1) + ' min'} | breaches 1-3 ${r.rEarly.join(',') || 'none'} | ${r.rTowers} | each hour ${r.rLog.map(([hh, p, all, b, u, d]) => hh + 'h ' + p + 'K ' + all + 'K/min w' + b + ' u' + u + ' d' + d).join(', ')}`);
  }
};
await Promise.all(Array.from({ length: lanes }, lane));
const med = a => { const b = a.filter(x => x != null).sort((x, y) => x - y); return b.length * 2 <= a.length ? null : b[Math.floor(b.length / 2)]; };
/* Evaluation 3 fix 3e (REVIEW.md theme 6): shares first plays the active player's game to the end of the Mesa's first
   hour by design, so its Capital, Silver Falls and Thunder Mesa are the active player's to the number, and a table that
   showed them as its own read as a strategy that kept up. They print as the active player's and stay out of the best and
   the gate; it is compared from the Stock Exchange on, at Radium Springs (and sharesDistinct checks it plays its own game
   there). A run whose early milestones differ from the active one's on its seed fails: then it no longer copies them. */
const { SAME_TO_MESA, sharesCopied } = await import('./shares.js');
const copied = w => SAME_TO_MESA[w] && who.includes(SAME_TO_MESA[w]);
const rows = who.map(w => { const rs = runs.filter(r => r.who === w); return { w, copy: copied(w), n: rs.filter(r => r.falls != null).length, of: rs.length, falls: med(rs.map(r => r.falls)), cap: med(rs.map(r => r.capital)), mn: rs.filter(r => r.mesa != null).length, mesa: med(rs.map(r => r.mesa)), mesaRun: rs.some(r => r.mesaRun), rn: rs.filter(r => r.radium != null).length, radium: med(rs.map(r => r.radium)), radRun: rs.some(r => r.radRun) }; });
const own = rows.filter(r => !r.copy), asOf = r => `the ${SAME_TO_MESA[r.w]} game to the Mesa's first hour`;
const best = Math.min(...own.map(r => r.falls ?? Infinity));
console.log('strategy | Capital (median) | Silver Falls (median) | opened on | behind the best');
for (const r of rows) console.log(r.copy ? `  ${r.w} | ${asOf(r)}` : `  ${r.w} | ${h(r.cap)} | ${h(r.falls)} | ${r.n}/${r.of} | ${r.falls == null ? '-' : Math.round(100 * (r.falls / best - 1)) + '%'}`);
const mBest = Math.min(...own.map(r => r.mesa ?? Infinity));
if (rows.some(r => r.mesaRun)) {
  console.log('strategy | Thunder Mesa (median) | founded on | behind the best');
  for (const r of rows) console.log(r.copy ? `  ${r.w} | ${asOf(r)}` : `  ${r.w} | ${h(r.mesa)} | ${r.mn}/${r.of} | ${r.mesa == null ? '-' : Math.round(100 * (r.mesa / mBest - 1)) + '%'}`);
}
const rBest = Math.min(...rows.map(r => r.radium ?? Infinity));
if (rows.some(r => r.radRun)) {
  console.log('strategy | Radium Springs (median) | founded on | behind the best');
  for (const r of rows) console.log(`  ${r.w} | ${h(r.radium)} | ${r.rn}/${r.of} | ${r.radium == null ? '-' : Math.round(100 * (r.radium / rBest - 1)) + '%'}`);
}
// the gate (CLAUDE.md, Strategies must stay close): every strategy's median Silver Falls within SLACK of the best one,
// and a median at all (it opens on more than half the seeds); a line within 5% of the limit prints "close"
const SLACK = 1.25, W10 = [7, 9], misses = [];
/* Radium wave-10 misses known by name, each with the box that works it: printed as known, not failed, so the release
   bots stay usable while the box is open (as tools/shots.js keeps LEFT). Any other run outside 7-9 still fails, and a
   known run that comes inside the window prints so, to be taken off. Part 1c, 2026-12-01: at 70 s economy and
   defense met Radium's wave 10 at 9.2 min on seed 6 (every other run 7.2-8.8); 68 s moved defense 1 to 9.0 and the
   active player's own up, since the bots call by the share of the gap the last wave used. */
// Empty since part 1e (2026-12-02): economy's seed 6 came inside once it built as many towers as the active player at
// a new town's first waves with a rich purse (rich in STRATEGIES, tools/balance.js).
export const RADIUM_W10_KNOWN = {};
// the shares (part 3c2a): a run whose shares carry over SHARE_MOST of the empire's coins fails (radium-road's line)
const { SHARE_MOST, sharesDistinct } = await import('./shares.js');
// and the shares-first player plays its own game, not the active player's (sharesDistinct)
if (who.includes('shares') && who.includes('active')) misses.push(...sharesDistinct(runs));
for (const x of runs) if (x.shares && x.shares.part > SHARE_MOST) misses.push(`${x.who} ${x.seed}: shares carried ${(100 * x.shares.part).toFixed(1)}% of the empire's coins (at most ${100 * SHARE_MOST}%)`);
misses.push(...sharesCopied(runs, h));
// every seed, not only the median: a seed over WORST times the best median is a wall the median hides (fix 3e part 2)
const { worstMisses, WORST } = await import('./strategy-worst.js');
misses.push(...worstMisses(runs, 'falls', best, 'Silver Falls', w => copied(w)));
if (rows.some(r => r.mesaRun)) misses.push(...worstMisses(runs, 'mesa', mBest, 'Thunder Mesa', w => copied(w), x => x.mesaRun));
if (rows.some(r => r.radRun)) misses.push(...worstMisses(runs, 'radium', rBest, 'Radium Springs', () => false, x => x.radRun));
const worstOf = f => runs.filter(x => x[f] != null && !copied(x.who)).sort((a, b) => b[f] - a[f])[0];
for (const [f, b, n] of [['falls', best, 'Silver Falls'], ['mesa', mBest, 'Thunder Mesa'], ['radium', rBest, 'Radium Springs']]) { const x = worstOf(f); if (x && Number.isFinite(b)) console.log(`worst seed: ${n} ${x.who} ${x.seed} at ${h(x[f])}, ${(x[f] / b).toFixed(2)} times the best median (limit ${WORST})`); }
for (const r of rows) {
  // a copied run's Falls and Mesa are the active player's (SAME_TO_MESA): only its Radium Springs is gated
  if (!r.copy) {
  if (r.falls == null) misses.push(`${r.w}: Silver Falls opened on ${r.n} of ${r.of} seeds in its own empire run (want more than half)`);
  else if (r.falls > best * SLACK) misses.push(`${r.w}: Silver Falls at ${h(r.falls)}, ${Math.round(100 * (r.falls / best - 1))}% behind the best (${h(best)}, limit 25%)`);
  else if (r.falls > best * SLACK * .95) console.log(`close: ${r.w} opens Silver Falls ${Math.round(100 * (r.falls / best - 1))}% behind the best (limit 25%)`);
  // part 1c: the same for Thunder Mesa, plus its wave 10 at 7-9 minutes from getting there on every seed that founds it
  if (r.mesaRun) {
  if (r.mesa == null) misses.push(`${r.w}: Thunder Mesa founded on ${r.mn} of ${r.of} seeds in its own empire run (want more than half)`);
  else if (r.mesa > mBest * SLACK) misses.push(`${r.w}: Thunder Mesa at ${h(r.mesa)}, ${Math.round(100 * (r.mesa / mBest - 1))}% behind the best (${h(mBest)}, limit 25%)`);
  else if (r.mesa > mBest * SLACK * .95) console.log(`close: ${r.w} founds Thunder Mesa ${Math.round(100 * (r.mesa / mBest - 1))}% behind the best (limit 25%)`);
  for (const x of runs.filter(y => y.who === r.w && y.mesa != null)) {
    if (x.mW10 == null || x.mW10 < W10[0] * 60 || x.mW10 > W10[1] * 60) misses.push(`${r.w} ${x.seed}: Mesa wave 10 at ${x.mW10 == null ? 'never' : (x.mW10 / 60).toFixed(1) + ' min'} (want ${W10.join('-')})`);
    if (x.mEarly.length) misses.push(`${r.w} ${x.seed}: the Mesa breached in waves ${x.mEarly.join(',')}`);
    // the Mesa's save holds at most twice its price over the income when it started, plus 10 minutes for a short price
    // (the long Mesa saves box, 2026.11.26-10: the Ridge's and Sandy Bend's foremen spent 52-87 minute saves)
    if (x.mPrice != null && x.mHeld / 60 > 2 * x.mPrice + 10) misses.push(`${r.w} ${x.seed}: the Mesa save held ${Math.round(x.mHeld / 60)} min for a price of ${Math.round(x.mPrice)} min of income (want at most twice, plus 10)`);
  }
  }
  }
  // Radium Springs part 1c: the same for Radium Springs, on to it from each strategy's own Mesa hour (toRadium), with
  // its save held at most twice its price over the median income while it saved, plus 10 minutes (rule 60)
  if (!r.radRun) continue;
  if (r.radium == null) misses.push(`${r.w}: Radium Springs founded on ${r.rn} of ${r.of} seeds in its own empire run (want more than half)`);
  else if (r.radium > rBest * SLACK) misses.push(`${r.w}: Radium Springs at ${h(r.radium)}, ${Math.round(100 * (r.radium / rBest - 1))}% behind the best (${h(rBest)}, limit 25%)`);
  else if (r.radium > rBest * SLACK * .95) console.log(`close: ${r.w} founds Radium Springs ${Math.round(100 * (r.radium / rBest - 1))}% behind the best (limit 25%)`);
  for (const x of runs.filter(y => y.who === r.w && y.radium != null)) {
    const known = RADIUM_W10_KNOWN[r.w + ' ' + x.seed], out10 = x.rW10 == null || x.rW10 < W10[0] * 60 || x.rW10 > W10[1] * 60;
    if (known) console.log(out10 ? `known (${known}): ${r.w} ${x.seed} Radium wave 10 at ${x.rW10 == null ? 'never' : (x.rW10 / 60).toFixed(1) + ' min'}` : `known (${known}) now inside 7-9: ${r.w} ${x.seed}, take it off RADIUM_W10_KNOWN`);
    else if (out10) misses.push(`${r.w} ${x.seed}: Radium wave 10 at ${x.rW10 == null ? 'never' : (x.rW10 / 60).toFixed(1) + ' min'} (want ${W10.join('-')})`);
    if (x.rEarly.length) misses.push(`${r.w} ${x.seed}: Radium Springs breached in waves ${x.rEarly.join(',')}`);
    if (x.rPrice != null && x.rHeld / 60 > 2 * x.rPrice + 10) misses.push(`${r.w} ${x.seed}: the Radium save held ${Math.round(x.rHeld / 60)} min for a price of ${Math.round(x.rPrice)} min of income (want at most twice, plus 10)`);
  }
}
// the Airfield's upgrades (the airfield, part 3): each one is the pick of some strategy's value rule (airUpPick in
// tools/balance.js) on some seed in the Mesa's hour, and more than one kind is someone's first pick (the variety report)
if (rows.some(r => r.mesaRun)) {
  const { UP_ORDER } = await import('../src/data/air.js');
  const by = Object.fromEntries(UP_ORDER.map(id => [id, new Set()])), first = {};
  for (const r of runs) { for (const [id] of r.airUps || []) by[id].add(r.who); if ((r.airUps || []).length) first[r.airUps[0][0]] = (first[r.airUps[0][0]] || 0) + 1; }
  console.log('Airfield upgrades bought by: ' + UP_ORDER.map(id => id + ' ' + ([...by[id]].join(',') || 'nobody')).join(' | ') + ' · first picks ' + JSON.stringify(first));
  for (const id of UP_ORDER) if (!by[id].size) misses.push('the Airfield upgrade ' + id + ' was never bought by any strategy');
  if (Object.keys(first).length < 2) misses.push('every strategy picks the same Airfield upgrade first: ' + JSON.stringify(first));
}
console.log(misses.length ? misses.map(m => 'FAIL ' + m).join('\n') : 'ok');
process.exitCode = misses.length ? 1 : 0;
