// node tools/loco-trace.js [--seed N] [--from M] [--to M]: the newcomer's Locomotive Works box (PLAN.md M6b, found
// 2026.11.29-3). Plays the newcomer of tools/firstplay.js and prints, every minute from --from to --to, what decides
// whether the Gulch's tools reach the Ridge: the Toolsmith's level and real rate, the Gulch's tools, its own buffer and
// tower reserve (what ship() leaves at home), the Ridge's tools against its fill line and what its towers hold, and
// whether the Locomotive Works ran.
import { newcomer } from './firstplay.js';
import { demand, fillTo, output, KEEP_SECONDS } from '../src/core/economy.js';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
const SEED = arg('seed', 1), FROM = arg('from', 125), TO = arg('to', 160);
const f = x => (x == null ? '-' : Math.round(x * 10) / 10);
newcomer(SEED, TO, (g, at) => {
  if (at % 60 || at < FROM * 60) return false;
  const gu = g.towns.gulch, ri = g.towns.ridge;
  if (!gu || !ri) return false;
  const gn = demand(gu), rn = demand(ri);
  console.log(`${Math.round(at / 60)}m in ${g.active} | gulch tools ${f(gu.goods.tools)} buffer ${f((gn.tools || 0) * KEEP_SECONDS)} keep ${f((gu.keep || {}).tools)} smith L${gu.level('toolsmith')} ran ${f((gu.ran || {}).toolsmith)}/${f(output(gu, 'toolsmith'))} starved ${gu.starved.toolsmith || '-'} arms ${f(gu.arms && gu.arms.t)} sent ${f((gu.sent || {}).tools)} | ridge tools ${f(ri.goods.tools)} fill ${f(fillTo(ri, 'tools', rn))} keepUse ${f((ri.keepUse || {}).tools)} keep ${f((ri.keep || {}).tools)} loco L${ri.level('loco')} ran ${f((ri.ran || {}).loco)} starved ${ri.starved.loco || '-'} shipped ${f((ri.shipped || {}).tools)}`);
  return false;
});
