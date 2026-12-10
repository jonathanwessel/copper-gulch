// node tools/climb-probe.js [--lines] [--seed N] [--seeds 6] [--minutes 420] [--from 200] [--every 10]: the newcomer's climb in
// Iron Ridge after its charter (PLAN.md M6a, "The newcomer's Ridge wall at waves 44-52"). The newcomer of
// tools/firstplay.js plays on the core, and from minute --from on the probe prints every --every minutes, per town:
// the wave and best wave, the towers (how many, their levels low / median / high, the kinds), the purse, the coins
// spent in that town on towers and on buildings since the last line, its losses (why, from which wave), where the
// newcomer was and what the strip said. A last line per seed sums the climb: when Silver Falls opened (or not), the
// longest the strip showed one step in a row from the Ridge's charter on, and the wave the Ridge stood at most.
// The gate (exit code, "ok" or FAIL lines, run by tools/bots.js): the newcomer opens Silver Falls within FALLS_BY of
// play on at least FALLS_MOST of the seeds and on the median seed, and from the Ridge's charter until the Falls opens no
// strip step stays up more than STEP_MAX in a row. A step that counts coins with the time to go (a save) is left out:
// it changes as the coins come. Before the fix the newcomer opened the Falls on 2 of 6 seeds in 10 hours, after filling
// every Ridge pad with Crossbows right after its charter. It prints only the summary lines unless --lines is given.
// Two more gates (the Gulch's loss loop box, PLAN.md M6a): the median over the seeds of the coins lost to falls between
// the Ridge's charter and Silver Falls stays under LOSS_MAX (half the 350K median of the build before the fix, where the
// strip sent the newcomer back to resume its Gulch after every loss and the Gulch fell 32-63 times), and from the
// Capital on the strip is never blank longer than BLANK_MAX (it was for 6-9 minutes once Silver Falls stood, while the
// Falls' next goals waited on a locked lot).
import { newcomer } from './firstplay.js';
import { goalNow, meterWords, capitalSaving } from '../src/core/goals.js';
import { deedsHeld } from '../src/core/charter.js';
import { isOutpost } from '../src/core/economy.js';
import { towerCost, atWall } from '../src/core/defense.js';
import { capitalOpen } from '../src/core/capital.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
const SEEDS = arg('seeds', 6), MINUTES = arg('minutes', 420), ONE = arg('seed', 0), FROM = arg('from', 200) * 60, EVERY = arg('every', 10) * 60;
const QUIET = !process.argv.includes('--lines');
export const FALLS_BY = 600 * 60, FALLS_MOST = 2 / 3, STEP_MAX = 30 * 60, LOSS_MAX = 175e3, BLANK_MAX = 120;
/* The wall-wait gate (PLAN.md M6a): no town waits at its wall over WALL_MAX in a row while the purse holds RICH times
   its cheapest tower upgrade. */
export const WALL_MAX = 60 * 60, RICH = 5;
export const cheapUpgrade = t => (t.towers || []).reduce((m, x) => Math.min(m, towerCost(t, x.kind, x.level).coins), Infinity) || 0;
/* The coins the newcomer lost to falls in every town between the Ridge's charter and Silver Falls (or the run's end). */
export const climbLoss = rec => rec.lost.filter(x => rec.signed != null && x.at >= rec.signed && (rec.falls == null || x.at <= rec.falls)).reduce((a, x) => a + (x.lost || 0), 0);
const mm = s => s == null ? 'never' : Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
/* The two seed-wide gates and the words of the verdict (Evaluation 3 fix 3e, REVIEW.md theme 6: "ok" stood under seed
   5's "Silver Falls never" and two seeds' losses past 175K, so the line read as a lie). The gate is unchanged, decided in
   the open: the newcomer makes mistakes by design, so Silver Falls in time on two seeds of three and the median, and the
   median loss under the line; the verdict now names the allowance it used and the worst seed. at: the second each seed
   opened Silver Falls (null: never), loss: the coins each lost to falls on the climb. */
export function climbVerdict(at, loss) {
  const miss = [], n = at.length, want = Math.ceil(FALLS_MOST * n);
  const inTime = at.filter(x => x != null && x <= FALLS_BY).length, med = at.map(x => x == null ? Infinity : x).sort((a, b) => a - b)[Math.floor(n / 2)];
  const lossMed = loss.slice().sort((a, b) => a - b)[Math.floor(loss.length / 2)];
  const late = at.map((x, i) => [i + 1, x]).filter(([, x]) => x == null || x > FALLS_BY).map(([s, x]) => `seed ${s} ${x == null ? 'never' : Math.round(x / 60) + ' min'}`);
  const worst = loss.reduce((b, x, i) => x > loss[b] ? i : b, 0), over = loss.filter(x => x > LOSS_MAX).length;
  if (lossMed > LOSS_MAX) miss.push(`the newcomer lost a median ${k(lossMed)} coins to falls between the Ridge's charter and Silver Falls (want under ${k(LOSS_MAX)})`);
  if (inTime < want || med > FALLS_BY) miss.push(`the newcomer opened Silver Falls on ${inTime} of ${n} seeds within ${FALLS_BY / 60} min (want ${want} and the median)`);
  const text = `Silver Falls within ${FALLS_BY / 60} min on ${inTime} of ${n} seeds (want ${want} and the median, ${med === Infinity ? 'never' : Math.round(med / 60) + ' min'})${late.length ? ', late: ' + late.join(', ') : ''}; coins lost to falls on the climb median ${k(lossMed)} (limit ${k(LOSS_MAX)}), worst ${k(loss[worst])} (seed ${worst + 1})${over ? ', ' + over + ' seed' + (over > 1 ? 's' : '') + ' over the line' : ''}`;
  return { miss, text };
}
const k = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n));

export function climb(seed, minutes = MINUTES, onLine = null) {
  const rec = { wall: {}, blank: { from: null, longest: 0, at: 0 }, falls: null, spend: {}, lost: [], step: { text: null, from: 0, longest: 0, at: 0, which: null }, peak: {} };
  let lastLine = -1e9;
  const r = newcomer(seed, minutes, (g, at) => {
    if (!rec.hooked) {
      rec.hooked = true;
      const spend = (town, what, n) => { const s = rec.spend[town] ||= { tower: 0, building: 0 }; s[what] += n; };
      g.bus.on('tower:build', e => { const t = g.towns[e.town], x = t.towers.find(y => y.spot === e.spot); spend(e.town, 'tower', x ? x.spent : 0); });
      g.bus.on('tower:upgrade', e => { const t = g.towns[e.town]; spend(e.town, 'tower', towerCost(t, t.towers.find(y => y.spot === e.spot).kind, e.level - 1).coins); });
      g.bus.on('build', e => { spend(e.town, 'building', e.cost || 0); });
      g.bus.on("breach", e => { if (!g.towns[e.town].won) rec.lost.push({ at: g.stats.steps * .25, town: e.town, why: e.why, wave: e.wave, lost: e.lost }); });
      g.bus.on('town:found', e => { if ((e.town || e.id) === 'falls') rec.falls ??= g.stats.steps * .25; });
      g.bus.on('charter:sign', e => { if (e.town === 'ridge') rec.signed ??= g.stats.steps * .25; });
    }
    if ((g.stats.steps % 4) !== 0) return false;
    // a step with a count ("Reach wave 52 in Iron Ridge", wave 44 / 52) is the same step only while its count stays: a
    // count that rises is the climb moving, as a save's coins are (the Gulch's loss loop box: the step read as one for
    // 42-73 minutes while the Ridge climbed from wave 41 to 52; before, the trips back to the Gulch had split it)
    // the count the step is done by (g.meter, the best wave), never the strip's words: those show the wave bar's own
    // number since clarity fix 8q, which drops after a loss and would split a stall at a wall into short pieces (rule 14)
    const gn = goalNow(g), text = gn ? (gn.need ? null : gn.text + (gn.meter ? ' [' + gn.meter(g).map(x => Math.floor(x)).join(' / ') + ']' : '')) : '(none)';
    // a blank strip from the Capital on (the Gulch's loss loop box: once seen inside Silver Falls)
    const bl = rec.blank;
    if (capitalOpen(g) && text === '(none)') { bl.from ??= at; if (at - bl.from > bl.longest) { bl.longest = at - bl.from; bl.at = bl.from; } } else bl.from = null;
    const st = rec.step, climbing = rec.signed != null && rec.falls == null;
    if (!climbing || text !== st.text) { st.text = climbing ? text : null; st.from = at; }
    if (st.text && at - st.from > st.longest) { st.longest = at - st.from; st.at = st.from; st.which = st.text; }
    for (const t of Object.values(g.towns)) if (!isOutpost(t)) rec.peak[t.id] = Math.max(rec.peak[t.id] || 0, t.wave);
    // how long each town waits at its wall (PLAN.md M6a, "How long a town waits at its wall"): every stretch in a row
    // with atWall, and the stretch in a row at its wall while the purse holds RICH times its cheapest upgrade and no save
    // the strip asks for holds the town (capitalSaving: the coins saved for the Capital or the next town are spoken for)
    for (const t of Object.values(g.towns)) {
      if (isOutpost(t)) continue;
      const w = rec.wall[t.id] ||= { from: null, longest: 0, at: 0, rich: null, richLong: 0, richAt: 0, purse: 0, cheap: 0 };
      const wall = atWall(t), cheap = cheapUpgrade(t), rich = wall && !capitalSaving(g, t) && cheap > 0 && g.shared.purse.coins >= RICH * cheap;
      if (wall) { w.from ??= at; if (at - w.from > w.longest) { w.longest = at - w.from; w.at = w.from; } } else w.from = null;
      if (rich) { w.rich ??= at; if (at - w.rich > w.richLong) { w.richLong = at - w.rich; w.richAt = w.rich; w.purse = g.shared.purse.coins; w.cheap = cheap; } } else w.rich = null;
    }
    if (at < FROM || at - lastLine < EVERY) return false;
    lastLine = at;
    const towns = Object.values(g.towns).filter(t => !isOutpost(t)).map(t => {
      const lv = t.towers.map(x => x.level).sort((a, b) => a - b), kinds = {};
      for (const x of t.towers) kinds[x.kind] = (kinds[x.kind] || 0) + 1;
      const s = rec.spend[t.id] || { tower: 0, building: 0 };
      const line = `${t.id} w${t.wave}/${t.bestWave}${t.waves.hold ? ' HOLD' : ''} vault ${Math.round(100 * t.vault.hp / t.vault.max)}% | ${lv.length} towers lv ${lv[0] || 0}/${lv[Math.floor(lv.length / 2)] || 0}/${lv[lv.length - 1] || 0} of ${t.def.board.spots.length} pads [${Object.entries(kinds).map(([a, b]) => a + ' ' + b).join(', ')}] | spent towers ${k(s.tower)} buildings ${k(s.building)}`;
      rec.spend[t.id] = { tower: 0, building: 0 };
      return line;
    });
    const lost = rec.lost.filter(x => x.at > at - EVERY).map(x => `${x.town} ${x.why} w${x.wave}`).join(', ');
    const out = `  ${mm(at)} in ${g.active}: "${text}"${gn && gn.meter ? ' [' + meterWords(gn, g) + ']' : ''} | purse ${k(g.shared.purse.coins)} deeds ${deedsHeld(g)} | lost: ${lost || '-'}\n    ` + towns.join('\n    ');
    if (onLine) onLine(out); else if (!QUIET) console.log(out);
    return false;
  });
  rec.r = r;
  return rec;
}

if (process.argv[1] && process.argv[1].split(String.fromCharCode(92)).join('/').endsWith('tools/climb-probe.js')) {
  const at = [], miss = [], loss = [];
  for (let seed = ONE || 1; seed <= (ONE || SEEDS); seed++) {
    if (!QUIET) console.log('seed ' + seed);
    const rec = climb(seed, Math.max(MINUTES, FALLS_BY / 60));
    const st = rec.step;
    at.push(rec.falls); loss.push(climbLoss(rec));
    console.log(`seed ${seed}: Ridge charter ${mm(rec.signed)}, Silver Falls ${mm(rec.falls)}, Ridge peak wave ${rec.peak.ridge || 0}, lost ${rec.lost.filter(x => x.town === 'ridge' && x.at >= FROM).length} times in the Ridge after ${mm(FROM)}, longest strip step ${Math.round(st.longest / 60)} min at ${mm(st.at)} "${st.which}", lost ${k(loss[loss.length - 1])} to falls on the climb, longest blank strip ${Math.round(rec.blank.longest)} s at ${mm(rec.blank.at)}`);
    console.log('  at the wall: ' + Object.entries(rec.wall).map(([id, w]) => `${id} longest ${Math.round(w.longest / 60)} min at ${mm(w.at)}, with ${RICH}x its cheapest upgrade in the purse ${Math.round(w.richLong / 60)} min at ${mm(w.richAt)} (purse ${k(w.purse)}, cheapest ${k(w.cheap)})`).join('; '));
    for (const [id, w] of Object.entries(rec.wall)) if (w.richLong > WALL_MAX) miss.push(`seed ${seed}: ${id} waited at its wall ${Math.round(w.richLong / 60)} min in a row from ${mm(w.richAt)} with ${k(w.purse)} in the purse and ${k(w.cheap)} its cheapest upgrade (want under ${WALL_MAX / 60} min)`);
    if (rec.blank.longest > BLANK_MAX) miss.push(`seed ${seed}: the strip was blank ${Math.round(rec.blank.longest)} s in a row from ${mm(rec.blank.at)} (want under ${BLANK_MAX} s from the Capital on)`);
    if (st.longest > STEP_MAX) miss.push(`seed ${seed}: "${st.which}" stayed up ${Math.round(st.longest / 60)} min in a row from ${mm(st.at)} (want under ${STEP_MAX / 60})`);
  }
  console.log('coins lost to falls on the climb ' + loss.map(k).join(' '));
  console.log('Silver Falls opened at ' + at.map(x => x == null ? 'never' : Math.round(x / 60)).join(' ') + ' min');
  const v = climbVerdict(at, loss);
  miss.push(...v.miss);
  // one verdict line that says what it counts (the seed lines' own misses, the wall and the strip, print as FAIL)
  console.log(miss.length ? miss.map(m => 'FAIL ' + m).join(String.fromCharCode(10)) + String.fromCharCode(10) + 'FAIL climb probe: ' + v.text : 'ok climb probe: ' + v.text);
  process.exitCode = miss.length ? 1 : 0;
}
