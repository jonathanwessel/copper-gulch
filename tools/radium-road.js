// node tools/radium-road.js: the active player's road from Thunder Mesa to Radium Springs (PLAN.md M6b, Radium Springs
// part 1b), one of the release bots in tools/bots.js, after mesa-road. It runs 6 seeds side by side (each a child of this
// file, into .checks/radium-road-<seed>.txt) and gates them: Radium Springs founded inside RADIUM_AT hours of play on
// every seed, never before the Mesa era's firsts (the Airship Works, the Airfield and the Mesa's charter), its wave 10 at 7-9 minutes from
// getting there with no breach in waves 1-3, and every Radium strip step done within its `within` (src/data/goals.js).
// Each seed starts from the game an hour into the Mesa that tools/mesa-road.js keeps in .checks/radium-snap-<seed>.json
// (tools/radium-probe.js --fresh makes one from .checks/mesa-snap-<seed>.json), plays on in the Mesa with toRadium
// (tools/balance.js), and prints one line each hour of play: the purse, what every town earned in the last minute, the
// Mesa's best wave, the University's upgrades, the deeds held, what the Mesa's charter would pay and how many new things
// came that hour (a building, a research level, a goal, an upgrade), then the last new things and when they came.
// It also gates the Tesla Coil's level-20 fork in the Mesa (FORK_SEEDS, 2026.12.03-4), and the shares (Market depth part
// 3c1): each seed prints the shares the player parked its Radium save in, and fails shares that carry over SHARE_MOST of
// the empire's coins (tools/shares.js). --noshares plays without the Stock Exchange, as before part 3c1.
// node tools/radium-road.js --conv 45 --play 900 --tag T: the long-run bot to the first Convention's offer (M7), which keeps
// .checks/conv-snap-N.json and gates the offer's time and the badges (every one but Pioneer earned by then); without
// --play 900 it stops an hour into Radium Springs, long before the offer.
// node tools/radium-road.js --seed N [--block] [--hours H] [--coins C] [--wave W] [--save M]: one seed. --block never
// founds Radium Springs, to see when the Mesa era runs out of new things; --coins and --wave try another founding rule in
// this process only, --save the minutes of income the save waits for.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { capitalPick, toRadium, RADIUM_PLAY, RADIUM_AT, SB_MAX } from './balance.js';
import { SHARE_MOST, asStrategy } from './shares.js';
import { loadGame } from '../src/core/setup.js';
import { applyAllLaws } from '../src/core/laws.js';
import { decode } from '../src/core/save.js';
import { TOWNS } from '../src/data/towns/index.js';
import { GOALS } from '../src/data/goals.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { goalNow } from '../src/core/goals.js';
import { goalBuilding, forkJudge, FORK_CLOSE, tune } from './balance.js';
import { FORKS, PATHS, FORK_LEVEL } from '../src/data/towers.js';
import { FOES } from '../src/data/foes.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const k = n => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1e3) + 'K';
export const RADIUM_W10 = [7, 9], SEEDS = 6;
// the Mesa era's firsts, which Radium Springs never comes before (as the Mesa never comes before the Telegraph Works
// and the Falls' charter): its top workshop, the Airfield and its charter
export const ERA_FIRSTS = ['b mesa airshipworks', 'airfield', 'charter mesa'];
/* A save held over twice its price over the median income while it saved, plus SAVE_SLACK minutes, is traced for what
   spent the purse (PLAN.md rule 60; the Mesa's own check is in tools/strategy-empire.js). */
export const SAVE_SLACK = 10;
/* Radium Springs' airships (part 2a): under AIR_MOST of those in its first airship waves (its airFrom to AIR_TO) get
   through for the active player, the line tools/mesa-newcomer.js holds the Mesa's newcomer to. */
export const AIR_MOST = .2, AIR_TO = 20;
// Radium's steps and its outpost's (Glowrock, part 3), which the active player wins first, as it wins Tar Seep
const RADIUM_GOALS = GOALS.filter(x => (x.town === 'radium' || x.town === 'glowrock') && x.within);
/* The Tesla Coil's fork (2026.12.03-4): the Mesa is the only town before Radium Springs with Tesla Coils, and the
   balance bot's fork check reads only the Ridge and the Falls. Each seed judges the Mesa (tools/balance.js forkJudge, the
   active player's own guess) when its first Tesla Coil reaches level FORK_LEVEL - 1, as the fork's runs were played,
   before the Mesa's charter takes its towers. Each side must be the best pick on some pad on every seed judged, each of
   the 4 finishes somewhere, and at least FORK_SEEDS seeds must have a coil reach it (a run with none judged is red, not
   quiet). */
export const FORK_SEEDS = 4;
/* The first Convention's window in hours of play (GDD.md, Pacing targets, decided 2026-12-07): where the new things end
   (the last at 21-22 h on every seed of the late probe), not the 80-120 h written before the eras were built. */
export const CONV_AT = [22, 30];

if (arg('seed') == null) {
  const me = fileURLToPath(import.meta.url), t0 = Date.now(), pass = process.argv.slice(2);
  fs.mkdirSync('.checks', { recursive: true });
  const runs = await Promise.all(Array.from({ length: +arg('seeds', SEEDS) }, (_, i) => new Promise(done => {
    const s = i + 1, file = path.join('.checks', 'radium-road-' + (arg('tag') ? arg('tag') + '-' : '') + s + '.txt'), out = fs.openSync(file, 'w');
    const p = spawn(process.execPath, [me, '--seed', String(s), ...pass], { stdio: ['ignore', out, out] });
    p.on('exit', code => {
      fs.closeSync(out);
      const txt = fs.readFileSync(file, 'utf8'), line = txt.split(/\r?\n/).find(l => l.startsWith('result '));
      done({ seed: s, code, r: line ? JSON.parse(line.slice(7)) : null, tail: txt.trim().split(/\r?\n/).slice(-3).join(' | ') });
    });
  })));
  const misses = [], close = [];
  console.log('Radium Springs from the active player\'s road (seed | Mesa founded | Radium founded | held to save | wave 10 | breaches 1-3 | last new thing before it):');
  for (const { seed, code, r, tail } of runs) {
    if (!r) { misses.push(`seed ${seed}: no result (exit ${code}): ${tail}`); continue; }
    const h = r.found == null ? null : r.found / 3600;
    console.log(`  ${seed} | ${r.mesa == null ? '?' : (r.mesa / 3600).toFixed(2) + ' h'} | ${h == null ? 'never' : h.toFixed(2) + ' h'} | ${Math.round(r.held / 60)} min | ${r.w10 == null ? 'never' : (r.w10 / 60).toFixed(1) + ' min'} | ${r.early.join(',') || 'none'} | ${r.lastNew ? (r.lastNew[0] / 3600).toFixed(2) + ' h ' + r.lastNew[1] : 'none'}`);
    console.log(`     each hour (purse, a minute, new things): ${r.log.map(([hh, p, all, , , , , n]) => hh + 'h ' + k(p) + ' ' + k(all) + ' +' + n).join(', ')}`);
    if (process.argv.includes('--block')) continue;
    if (h == null || h < RADIUM_AT[0] || h > RADIUM_AT[1]) misses.push(`seed ${seed}: Radium Springs founded at ${h == null ? 'never' : h.toFixed(2) + ' h'} (window ${RADIUM_AT[0]}-${RADIUM_AT[1]} h)`);
    else if (h < RADIUM_AT[0] * 1.05 || h > RADIUM_AT[1] * .95) close.push(`seed ${seed}: Radium founded at ${h.toFixed(2)} h`);
    if (h == null) continue;
    for (const f of ERA_FIRSTS) if (r.firsts[f] == null || r.firsts[f] > r.found) misses.push(`seed ${seed}: Radium Springs came before ${f}`);
    if (r.price != null && r.held > (2 * r.price + SAVE_SLACK) * 60) misses.push(`seed ${seed}: held ${Math.round(r.held / 60)} min to save a price of ${Math.round(r.price)} min of its income`);
    if (r.w10 == null || r.w10 < RADIUM_W10[0] * 60 || r.w10 > RADIUM_W10[1] * 60) misses.push(`seed ${seed}: Radium wave 10 at ${r.w10 == null ? 'never' : (r.w10 / 60).toFixed(1) + ' min'} (want ${RADIUM_W10[0]}-${RADIUM_W10[1]})`);
    if (r.early.length) misses.push(`seed ${seed}: Radium Springs breached in waves ${r.early.join(',')}`);
    // Glowrock, its outpost (part 3): won within Sandy Bend's limit of getting there, as every outpost before it
    if (r.gc == null || r.gc > SB_MAX * 60) misses.push(`seed ${seed}: Glowrock won at ${r.gc == null ? 'never' : (r.gc / 60).toFixed(1) + ' min'} (want within ${SB_MAX} min)`);
    else console.log(`     Glowrock won in ${(r.gc / 60).toFixed(1)} min`);
    const flew = r.air ? r.air.fell + r.air.got : 0;
    if (!flew) misses.push(`seed ${seed}: no airships flew over Radium Springs in waves up to ${AIR_TO}`);
    else if (r.air.got / flew >= AIR_MOST) misses.push(`seed ${seed}: ${r.air.got} of ${flew} airships of Radium's waves up to ${AIR_TO} got through (want under ${AIR_MOST * 100}%)`);
    else if (r.air.got / flew >= AIR_MOST * .8) close.push(`seed ${seed}: ${r.air.got} of ${flew} Radium airships through`);
    // the shares (Market depth part 3c1): a share is the best buy while the player saves for Radium Springs, and the
    // shares never carry more than SHARE_MOST of the empire's coins
    if (r.shares) {
      const x = r.shares;
      console.log(`     shares: ${x.buys} bought while saving (${Object.entries(x.towns).map(([id, n]) => id + ' ' + n).join(', ') || 'none'}), most parked ${k(x.park)}, trades net ${k(x.net)}, added ${k(x.added)}, ${(x.part * 100).toFixed(1)}% of the empire's coins`);
      if (x.part > SHARE_MOST) misses.push(`seed ${seed}: the shares carried ${(x.part * 100).toFixed(1)}% of the empire's coins (want at most ${SHARE_MOST * 100}%)`);
      else if (x.part > SHARE_MOST * .8) close.push(`seed ${seed}: the shares carried ${(x.part * 100).toFixed(1)}% of the empire's coins`);
    }
    // the Jammers (part 2b) are seen working: from wave 12 they ride, and their pulses stop some towers in the hour
    if (r.jam) console.log(`     Jammers: ${r.jam.got} of ${r.jam.fell + r.jam.got} through, ${r.jam.pulses} pulses stopped ${r.jam.towers} towers`);
    if (!r.jam || !(r.jam.towers > 0)) misses.push(`seed ${seed}: no Jammer stopped a tower in Radium's hour`);
    for (const x of RADIUM_GOALS) if (r.goals[x.id] == null || r.goals[x.id] > x.within * 60) misses.push(`seed ${seed}: goal ${x.id} not done within ${x.within} min`);
  }
  const judged = runs.filter(x => x.r && x.r.fork), finish = {};
  console.log("the Tesla Coil's fork in the Mesa (active, when its first coil reached " + (FORK_LEVEL - 1) + '): seed | play time | Mesa wave | pads where each side is the best pick (a level-19 coil of each path)');
  for (const { seed, r } of judged) {
    const x = r.fork;
    console.log(`  ${seed} | ${(x.at / 3600).toFixed(2)} h | ${x.wave} | ${Object.entries(x.won).map(([k, n]) => FORKS.tesla[k].name + ' ' + n).join(', ')}`);
    for (const [k, n] of Object.entries(x.won)) if (!n) misses.push(`seed ${seed}: ${FORKS.tesla[k].name} is the best pick on no pad in the Mesa`);
      else if (n <= FORK_CLOSE) close.push(`seed ${seed}: ${FORKS.tesla[k].name} is the best pick on ${n} pad${n === 1 ? '' : 's'} in the Mesa`);
    for (const [f, n] of Object.entries(x.finish)) finish[f] = (finish[f] || 0) + n;
  }
  console.log('  finishes (pads won over every seed): ' + (Object.entries(finish).map(([f, n]) => f + ' ' + n).join(', ') || 'none'));
  if (judged.length < FORK_SEEDS) misses.push(`a Mesa Tesla Coil reached level ${FORK_LEVEL - 1} on ${judged.length} of ${runs.length} seeds (want ${FORK_SEEDS}, to judge its fork)`);
  else for (const p of Object.values(PATHS.tesla)) for (const k of Object.values(FORKS.tesla)) {
    const n = finish['tesla ' + p.name + ' + ' + k.name] || 0;
    if (!n) misses.push(`${p.name} with ${k.name} is the best pick on no Mesa pad on any seed`);
    // a finish best on FORK_CLOSE pads a seed or fewer is a close line, as a side is
    else if (n <= FORK_CLOSE * judged.length) close.push(`${p.name} with ${k.name} is the best pick on ${n} Mesa pads over ${judged.length} seeds`);
  }
  // the long-run bot (M7 part 2a1): the Convention offered inside CONV_AT on every seed, with the last new thing
  if (arg('conv') != null) {
    console.log('the Convention (seed | offered | deeds held | Radium wave at its charter | last new thing):');
    for (const { seed, r } of runs) {
      if (!r) continue;
      const h = r.conv ? r.conv.at / 3600 : null;
      console.log(`  ${seed} | ${h == null ? 'never' : h.toFixed(2) + ' h'} | ${r.conv ? r.conv.deeds : '-'} | ${r.conv ? r.conv.wave : '-'} | ${r.newLast ? (r.newLast[0] / 3600).toFixed(2) + ' h ' + r.newLast[1] : 'none'}`);
      if (h == null || h < CONV_AT[0] || h > CONV_AT[1]) misses.push(`seed ${seed}: the Convention offered at ${h == null ? 'never' : h.toFixed(2) + ' h'} (want ${CONV_AT[0]}-${CONV_AT[1]} h)`);
      else if (h < CONV_AT[0] * 1.05 || h > CONV_AT[1] * .95) close.push(`seed ${seed}: the Convention offered at ${h.toFixed(2)} h`);
      // what the window's floor guards: the offer never comes while the era still has a new thing to show (the run stops
      // at the offer, so this reads the research levels left in every town then, the era's last new things)
      if (h != null && r.conv.left > 0) misses.push(`seed ${seed}: the Convention offered at ${h.toFixed(2)} h with ${r.conv.left} research levels still to do`);
      // badges (M7, Juice and extras part 5): every one but Pioneer earned by the offer
      if (r.conv) console.log(`     badges not earned at the offer: ${r.conv.badgesLeft && r.conv.badgesLeft.length ? r.conv.badgesLeft.join(' ') : 'none'}`);
      if (r.conv && (!r.conv.badgesLeft || r.conv.badgesLeft.length)) misses.push(`seed ${seed}: the Convention offered with badges not earned: ${r.conv.badgesLeft ? r.conv.badgesLeft.join(' ') : 'not read'}`);
    }
  }
  for (const c of close) console.log('close ' + c);
  console.log((misses.length ? 'FAIL ' + misses.join('; ') : 'ok Radium Springs founded at ' + RADIUM_AT.join('-') + ' h on every seed, after the Airship Works, the Airfield and the Mesa charter, wave 10 at 7-9 min') + ` (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  process.exitCode = misses.length ? 1 : 0;
} else {
  // --strategy shares: the shares-first player (part 3c2a), the active player with shares first
  const SEED = +arg('seed'), STRATEGY = arg('strategy', 'active'), [STRAT, FIRST] = asStrategy(STRATEGY), t0 = Date.now();
  // --from <file>: another Mesa-hour game, such as a strategy's own (.checks/strat-snap-<who>-<seed>.json, kept by
  // tools/strategy-empire.js)
  const snapFile = arg('from') || path.join('.checks', 'radium-snap-' + SEED + '.json');
  if (!fs.existsSync(snapFile)) { console.log(`seed ${SEED}: no ${snapFile} (run node tools/mesa-road.js first)`); process.exit(1); }
  const g = loadGame(decode(fs.readFileSync(snapFile, 'utf8')).game);
  // CG_LAWS (tools/law-probe.js): the snap's own picks are cleared, so the laws it names are picked from here on (a
  // snap kept after laws shipped holds the strategy's picks, and a pick stays)
  if (process.env.CG_LAWS && g.shared.laws) { g.shared.laws.picked = {}; applyAllLaws(g); }
  const F = TOWNS.radium.found;
  for (const x of ['wave', 'coins', 'deeds']) if (arg(x) != null) F[x] = +arg(x);
  // --price rocketworks=2000000,radioworks=500000: try other building prices in this process only
  for (const kv of (arg('price') || '').split(',').filter(Boolean)) { const [id, v] = kv.split('='); BUILDINGS[id].cost = +v; }
  // --tune grounddmg=1.6: tools/balance.js tune(), in this process only (the fork gate's seen-red run)
  for (const kv of (arg('tune') || '').split(',').filter(Boolean)) { const [key, v] = kv.split('='); tune(key, +v); }
  const now = () => g.stats.steps * .25, out = { capital: now(), strategy: STRATEGY }, goals = {}, firsts = {};
  // the Tesla Coil's fork, judged once when the Mesa's first coil reaches FORK_LEVEL - 1 (FORK_SEEDS)
  let fork = null;
  const forkLook = () => {
    const mt = g.towns.mesa;
    if (fork || !mt || !(mt.towers || []).some(x => x.kind === 'tesla' && x.level >= FORK_LEVEL - 1)) return;
    const fin = {};
    fork = { at: now(), wave: mt.wave, won: forkJudge(mt, 'tesla', fin), finish: fin };
  };
  forkLook();
  const step0 = g.step.bind(g);
  g.step = dt => { step0(dt); if (!fork && g.stats.steps % 40 === 0) forkLook(); };
  // when each strip goal was done, in play time from the new game (a goal's `within` counts from there, as the Mesa's)
  g.bus.on('goal:done', e => { goals[e.id] ??= now(); });
  // Radium's airships of its first airship waves that fell and that got through (part 2a)
  const air = { fell: 0, got: 0 }, emit = g.bus.emit.bind(g.bus);
  // Radium's Jammers over its whole hour (part 2b): their pulses, the towers those stopped, and the Jammers that fell
  // and got through, so the release run shows what they did (the result's jam)
  const jam = { pulses: 0, towers: 0, fell: 0, got: 0 };
  g.bus.emit = (type, e) => {
    const rt = g.towns.radium;
    if (rt && e && e.town === 'radium') {
      if (type === 'jam') { jam.pulses++; jam.towers += e.spots.length; }
      if (type === 'kill' && e.kind === 'jammer') jam.fell++;
      if (type === 'leak') { const f = rt.waves.foes.find(x => x.id === e.foe); if (f && f.kind === 'jammer') jam.got++; }
    }
    if (rt && e && e.town === 'radium' && rt.wave <= AIR_TO) {
      if (type === 'kill' && FOES[e.kind] && FOES[e.kind].air) air.fell++;
      if (type === 'leak') { const f = rt.waves.foes.find(x => x.id === e.foe); if (f && FOES[f.kind].air) air.got++; }
    }
    return emit(type, e);
  };
  g.bus.on('build', e => { if (e.level === 1) firsts['b ' + e.town + ' ' + e.id] ??= now(); if (e.town === 'radium') (out.rsBuilt ||= []).push([Math.round(g.towns.radium.t / 60), e.id, e.level]); });
  // what the game already had counts from the start
  for (const t of Object.values(g.towns)) for (const id of Object.keys(t.buildings || {})) if (t.level(id)) firsts['b ' + t.id + ' ' + id] = now();
  if (g.shared.air && g.shared.air.built) firsts.airfield = now();
  g.bus.on('air:build', () => { firsts.airfield ??= now(); });
  g.bus.on('charter:sign', e => { firsts['charter ' + e.town] ??= now(); });
  const mesaAt = now() - g.towns.mesa.t;
  out.pick = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t));
  console.log(`founding rule: Mesa wave ${F.wave}, deeds ${F.deeds || 0}, coins ${k(F.coins)}, University ${F.nodes.university}`);
  console.log(`seed ${SEED}: from ${(now() / 3600).toFixed(2)} h of play (the Mesa founded at ${(mesaAt / 3600).toFixed(2)} h), purse ${k(g.town.coins)}, Mesa best wave ${g.towns.mesa.bestWave}`);
  const hours = +arg('hours', 0), block = process.argv.includes('--block');
  toRadium(SEED, g, STRAT, out, now, {
    block, sharesFirst: FIRST, playMinutes: +arg('play', RADIUM_PLAY),
    // --late: keep counting new things after the founding, and print a row each hour of Radium Springs (the Convention probe)
    late: process.argv.includes('--late') || arg('conv') != null,
    // --conv N: the long-run bot (M7 part 2a1) signs Radium's charter once it makes N deeds held and stops at the offer
    convDeeds: arg('conv') == null ? 0 : +arg('conv'),
    // --noshares: the player never founds the Stock Exchange or buys a share (the A/B of part 3c1)
    shares: !process.argv.includes('--noshares'),
    // --trace: what the strip shows in Radium Springs each minute, for the bot (held off) and for a player (held on)
    trace: process.argv.includes('--trace') ? (g2, t, r) => { const a = goalNow(g2, false), b = goalNow(g2, true), gb = goalBuilding(g2, t); console.log(`  radium ${Math.round((t.t - g2.towns.radium.t + t.t) / 60)}: coins ${k(t.coins)}, a minute ${k(r.all || 0)}, bot strip ${a ? a.text : '-'} | player strip ${b ? b.text : '-'} | goal building ${gb ? gb.town.id + ' ' + gb.id : '-'}, wave ${t.wave}${t.waves.hold ? ' held' : ''}`); } : null, maxMinutes: hours ? now() / 60 + hours * 60 : undefined, saveMinutes: arg('save') == null ? undefined : +arg('save'),
    log: ([h, purse, all, best, uni, deeds, pays, fresh, strip], late) => late ? console.log(`  ${h} h in Radium: purse ${k(purse)}, ${k(all)} a minute, Radium best wave ${best}, deeds held ${uni}, Radium's charter pays ${deeds}, every charter pays ${pays}, ${fresh} new, strip ${strip}`) : console.log(`  ${h} h: purse ${k(purse)}, ${k(all)} a minute, Mesa best wave ${best}, University ${uni}, deeds ${deeds}, the Mesa's charter pays ${pays}, ${fresh} new`),
  });
  const byHour = {};
  for (const [at, what] of out.rNew) (byHour[Math.floor(at / 3600)] ||= []).push(what);
  for (const [hh, list] of Object.entries(byHour)) console.log(`  new in hour ${hh}: ${list.join(', ')}`);
  const found = out.radiumFound;
  const lastNew = out.rNew.filter(([at]) => found == null || at <= found).slice(-1)[0] || null;
  if (out.rLate) console.log('late ' + JSON.stringify({ seed: SEED, rows: out.rLate, nNew: out.rNew.length }));
  console.log(`seed ${SEED} ${STRATEGY}: Radium Springs founded at ${found == null ? 'never' : (found / 3600).toFixed(2) + ' h'}, held ${Math.round((out.rHeld || 0) / 60)} min to save (the price is ${out.rPriceMin == null ? '?' : out.rPriceMin.toFixed(0)} min of the median income while it saved), Radium wave 10 at ${out.radium && out.radium.w10 != null ? (out.radium.w10 / 60).toFixed(1) + ' min' : 'never'} after ${+arg('play', RADIUM_PLAY)} min there, took ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  if (firsts['charter mesa'] != null) console.log(`  signed the Mesa's charter at ${(firsts['charter mesa'] / 3600).toFixed(2)} h${out.rSigned ? ', wave ' + out.rSigned.wave + ', ' + out.rSigned.deeds + ' deeds' : ''}`);
  if (out.radium) {
    const rt = g.towns.radium;
    console.log(`  Radium breaches ${out.radium.breaches.join(',') || 'none'}, best wave ${rt.bestWave}, towers ${rt.towers.map(t => t.kind[0] + t.level).join(' ')}, airships up to wave ${AIR_TO} ${air.got} of ${air.fell + air.got} through, Jammers ${jam.got} of ${jam.fell + jam.got} through, ${jam.pulses} pulses stopped ${jam.towers} towers`);
    console.log(`  buildings ${TOWNS.radium.buildings.filter(b => rt.level(b)).map(b => b + ' ' + rt.level(b)).join(', ')}`);
    console.log(`  Radium builds (minute, building, level): ${(out.rsBuilt || []).filter(([, id, L]) => L === 1 || L % 5 === 0 || ['radioworks', 'rocketworks'].includes(id)).map(x => x.join(' ')).join(', ')}`);
    console.log(`  Radium coins a minute every 10 min: ${Object.entries(out.radium.life).filter(([m]) => m % 10 === 0).map(([m]) => m + ' ' + k(out.radium.allAt ? out.radium.allAt[m] || 0 : 0)).join(', ')}`);
    console.log(`  Radium goals (minutes from getting there): ${Object.entries(goals).filter(([id]) => id.startsWith('rs-')).map(([id, s]) => id + ' ' + ((s - found) / 60).toFixed(0)).join(', ')}`);
  }
  if (out.gc) console.log(`  Glowrock won in ${out.gc.won == null ? 'never' : (out.gc.won / 60).toFixed(1) + ' min'}, breaches ${out.gc.breaches.join(',') || 'none'}, towers ${g.towns.glowrock.towers.map(t => t.kind[0] + t.level).join(' ')}`);
  console.log(fork ? `  the Tesla Coil's fork judged at ${(fork.at / 3600).toFixed(2)} h, Mesa wave ${fork.wave}: ${Object.entries(fork.won).map(([k, n]) => FORKS.tesla[k].name + ' ' + n).join(', ')}` : `  no Mesa Tesla Coil reached ${FORK_LEVEL - 1} before the end`);
    if (out.shareSum) { const x = out.shareSum; console.log(`  shares: Stock Exchange ${x.founded == null ? 'never founded' : 'founded at ' + (x.founded / 3600).toFixed(2) + ' h'}, ${x.buys} bought (${Object.entries(x.towns).map(([id, n]) => id + ' ' + n).join(', ') || 'none'}) from ${x.first == null ? '-' : (x.first / 3600).toFixed(2) + ' h'}, sold at ${x.sold == null ? '-' : (x.sold / 3600).toFixed(2) + ' h'}, most parked ${k(x.park)}, trades net ${k(x.net)}, the shares added ${k(x.added)} to income, ${(x.part * 100).toFixed(1)}% of the empire's ${k(x.earned)}`); }
  // the long-run bot's game at the Convention's offer, kept for the Convention's own parts (2a2, 2a3)
  if (out.convSnap) fs.writeFileSync(path.join('.checks', 'conv-snap-' + SEED + '.json'), out.convSnap);
  if (out.conv) console.log(`  the Convention offered at ${(out.conv.at / 3600).toFixed(2)} h: Radium's charter at its wave ${out.conv.wave} paid ${out.conv.paid}, ${out.conv.deeds} deeds held, purse ${k(out.conv.coins)}, ${k(out.conv.all)} a minute, badges not earned ${out.conv.badgesLeft.join(' ') || 'none'}`);
  // the last new thing other than the bot's own charter (the Convention's charter is the offer, not a new thing)
  const newLast = out.rNew.filter(([, w]) => !w.startsWith('charter ')).slice(-1)[0] || null;
  console.log('result ' + JSON.stringify({ seed: SEED, conv: out.conv || null, newLast, fork,shares: out.shareSum || null, gc: out.gc ? out.gc.won : null, mesa: mesaAt, found, held: out.rHeld || 0, price: out.rPriceMin ?? null, w10: out.radium ? out.radium.w10 : null, air, jam, early: out.radium ? out.radium.breaches.filter(w => w <= 3) : [], log: out.rLog, lastNew, goals, firsts }));
}
