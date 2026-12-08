// node tools/toast-probe.js: smoke's "a toast over the Perks sheet" in a probe (2026.12.08-4, rule 18: a red smoke line is
// reproduced before its fix). In a first-life Copper Gulch at phone size it opens the Perks sheet, shows a toast as smoke
// does, and prints the sheet's box, what the sheet holds, and where the toast went (or that it waits), five times.
import { start } from './serve.js';
import { chromium } from './cdp.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = await start(0), b = await chromium.launch();
try {
  const page = await b.newPage({ viewport: { width: 400, height: 860 } });
  await page.goto(srv.url + '?coach=off&start=gulch');
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
  await page.evaluate(() => { const ok = document.getElementById('newsOk'); if (ok) ok.click(); localStorage.clear(); document.getElementById('play').click(); });
  for (let i = 0; i < 100 && !(await page.evaluate(() => !!(CG.town && CG.town.frames > 3))); i++) await sleep(100);
  for (let k = 0; k < 5; k++) {
    const r = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), { toast } = await import(new URL('src/ui/play.js', location.href));
      for (let i = 0; i < 40 && document.querySelector('.toast'); i++) await wait(100);
      CG.play.openPerks(); await wait(300);
      const sh = document.querySelector('.sheet'), s0 = sh.getBoundingClientRect();
      toast('Smoke sheet line.', 1200);
      let t = null; for (let i = 0; i < 20 && !t; i++) { await wait(100); t = [...document.querySelectorAll('.toast')].find(n => n.textContent === 'Smoke sheet line.'); }
      const s1 = sh.getBoundingClientRect(), a = t && t.getBoundingClientRect();
      const P = await import(new URL('src/ui/play.js', location.href));
      const hud = [...document.querySelectorAll('.hud .hudleft, .hud .hudright')].map(n => Math.round(n.getBoundingClientRect().bottom));
      const others = [...document.querySelectorAll('.hud .hudleft, .hud .hudright, .card, .sheet, .goodstrip, .lostcard, #coach')].map(n => { const r = n.getBoundingClientRect(); return (n.id || n.className).slice(0, 20) + ':' + Math.round(r.top) + '-' + Math.round(r.bottom); });
      const dbg = { styleTop: t && t.style.top, free: t && P.clearOfBadges(t), hud, others };
      const out = { dbg, sheetAtOpen: [Math.round(s0.top), Math.round(s0.bottom)], sheetAtToast: [Math.round(s1.top), Math.round(s1.bottom)], toast: a ? [Math.round(a.top), Math.round(a.bottom)] : null, wait: t ? t.classList.contains('wait') : null,
        legacy: !!document.getElementById('legacySec'), charter: !!document.getElementById('signCharter'), text: sh.textContent.replace(/\s+/g, ' ').slice(0, 220) };
      document.getElementById('sheetClose').click(); await wait(600);
      return out;
    });
    console.log(JSON.stringify(r));
  }
} finally { await b.close(); srv.close(); }
