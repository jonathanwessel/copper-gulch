/* Smoke's landscape map in about a minute (2026.11.30-5: Tar Seep's label hid there on every smoke run): the same steps
   as smoke's map block up to its label read, then every label's trial spot, size, side and lift, and why a hidden one hid.
   node tools/map-label-probe.js [runs] [width] [height] */
import { start } from './serve.js';
import { chromium } from './cdp.js';

const runs = +(process.argv[2] || 1), width = +(process.argv[3] || 860), height = +(process.argv[4] || 400);
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(page, expr, ms = 15000) {
  for (let t = 0; t < ms; t += 100) { if (await page.evaluate(expr).catch(() => false)) return true; await sleep(100); }
  return false;
}
const srv = await start(0), b = await chromium.launch();
let hid = 0;
try {
  for (let n = 0; n < runs; n++) {
    const page = await b.newPage({ viewport: { width, height } });
    await page.goto(srv.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5, 10000);
    await sleep(400);
    await page.evaluate(async () => { const { foundTown } = await import('./src/core/empire.js'); const t = CG.game.town; t.bestWave = 20; t.coins = 1e6; foundTown(CG.game, 'ridge'); t.drawn = { ore: 5 }; CG.game.towns.ridge.shipped = { bricks: 5 }; });
    await waitFor(page, () => !document.getElementById('mapBtn').hidden, 3000);
    await sleep(300);
    await page.evaluate(async () => { const g = CG.game; for (let i = 0; i < 30; i++) { g.towns.gulch.earn(40 + i * 9, false, 'bounty'); g.towns.ridge.earn(25, false, 'bounty'); await new Promise(r => setTimeout(r, 100)); } document.getElementById('pauseBtn').click(); });
    await sleep(700);
    await page.evaluate(() => document.getElementById('mapBtn').click());
    await waitFor(page, () => CG.map && CG.map.frames > 10 && CG.mapui, 8000);
    await sleep(700);
    await page.evaluate(() => { const p = document.querySelector('.mapui #pauseBtn'); if (p && p.getAttribute('aria-pressed') === 'true') p.click(); });
    await sleep(6000); // smoke's toast, coin and state reads take about this long
    const r = await page.evaluate(() => {
      const L = CG.mapui.labels(), T = CG.mapui.trial() || {}, R = v => Math.round(v);
      const lab = Object.fromEntries([...document.querySelectorAll('.mapbadge')].map(b => { const q = b.getBoundingClientRect(); return [b.dataset.site, b.hidden ? 'hidden' : [q.left, q.top, q.right, q.bottom].map(R).join(',') + (b.classList.contains('small') ? ' small' : '')]; }));
      return { hidden: Object.keys(L).filter(k => L[k].hidden), lab, trial: (T.trial || []).map(t => t.id + ' ' + [t.x, t.y, t.w, t.h].map(R).join(',') + ' ' + (t.side || '')), crowd: T.crowd, avoid: (T.avoid || []).map(a => [a.l, a.t, a.r, a.b].map(R).join(',')), boxes: Object.fromEntries(Object.entries(T.boxes || {}).map(([k, q]) => [k, q && [q.l, q.t, q.r, q.b].map(R).join(',')])) };
    });
    if (r.hidden.length) hid++;
    console.log(JSON.stringify(r, null, 1));
    await page.close();
  }
} finally { await b.close(); srv.close(); }
console.log('runs ' + runs + ', a label hidden in ' + hid);
