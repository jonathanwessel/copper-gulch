// node tools/rise-shot.js <dir>: builds rise in scaffolding (M7, Juice and extras part 1), seen on screen. In a new Copper
// Gulch at phone size it buys a lot through its card's Build button, then takes three shots: the building climbing inside
// its scaffold, the moment after the scaffold comes down (the dust), and the town after (nothing left behind). It prints
// the rise state at each shot. A new tier's pop is printed too (no shot: it lasts a third of a second).
import { start } from './serve.js';
import { chromium } from './cdp.js';
import path from 'node:path';
import fs from 'node:fs';

const dir = path.resolve(process.argv[2] || 'shots'); fs.mkdirSync(dir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = await start(0), b = await chromium.launch();
let bad = 0;
try {
  const page = await b.newPage({ viewport: { width: 400, height: 860 } });
  await page.goto(srv.url + '?coach=off&start=gulch');
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
  await page.evaluate(() => { const ok = document.getElementById('newsOk'); if (ok) ok.click(); localStorage.clear(); document.getElementById('play').click(); });
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(CG.town && CG.town.frames > 3))); i++) await sleep(100);
  const id = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, { unlocked, missing, build } = await import(new URL('src/core/economy.js', location.href));
    t.coins = 1e6; for (const k of Object.keys(t.goods)) t.goods[k] = Math.max(t.goods[k], 500);
    // a lot that can be built: raise the needs of the first one that has none open yet
    const lots = () => Object.keys(t.def.board.plots).filter(p => t.level(p) === 0);
    let id;
    for (let n = 0; n < 40 && !(id = lots().find(p => unlocked(t, p))); n++) for (const p of lots()) { const m = missing(t, p).find(m => unlocked(t, m.id)); if (m) { build(CG.game, t, m.id); break; } }
    await wait(1500); // the needs' own dust and pops end first
    CG.play.open(id); await wait(200);
    document.getElementById('buy').click(); CG.play.close();
    return id;
  });
  const state = () => page.evaluate(i => ({ ...CG.town.riseState(), y: +(CG.town.board.bld[i].obj.scale.y / CG.town.board.bld[i].obj.scale.x).toFixed(2), puffs: CG.town.board.puffs.length }), id);
  await sleep(380); let s = await state(); console.log('climbing', id, JSON.stringify(s)); if (!s.scaffolds) bad++;
  await page.screenshot({ path: path.join(dir, 'rise-climb-phone.png') });
  await sleep(520); s = await state(); console.log('scaffold down', JSON.stringify(s)); if (s.scaffolds) bad++;
  await page.screenshot({ path: path.join(dir, 'rise-dust-phone.png') });
  await sleep(1500); s = await state(); console.log('after', JSON.stringify(s)); if (s.active || s.scaffolds || s.y !== 1) bad++;
  await page.screenshot({ path: path.join(dir, 'rise-after-phone.png') });
  // a new tier: level the same building up to its next tier, then read the pop
  const pop = await page.evaluate(async i => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, { build } = await import(new URL('src/core/economy.js', location.href));
    const B = CG.town.board, key = B.bld[i].key, kinds = [];
    for (let n = 0; n < 60 && B.bld[i].key === key; n++) { build(CG.game, t, i); await wait(30); for (const k of CG.town.riseState().kinds) if (!kinds.includes(k)) kinds.push(k); }
    await wait(800);
    return { level: t.level(i), kinds, end: CG.town.riseState() };
  }, id);
  console.log('tier', JSON.stringify(pop)); if (!pop.kinds.includes('pop') || pop.end.active) bad++;
  console.log(bad ? 'FAIL ' + bad : 'ok');
} finally { await b.close(); srv.close(); }
process.exitCode = bad ? 1 : 0;
