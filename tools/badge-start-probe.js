// node tools/badge-start-probe.js [runs]: smoke's "a Badges part with no badge earned" in a probe (rule 12, rule 18).
// It plays smoke's own steps (780x360 and 360x780, ?coach=off&start=gulch, localStorage cleared, Play) several times
// and prints, each time, whether Menu has a Badges part and which badges the game holds and when they came.
import { start } from './serve.js';
import { chromium } from './cdp.js';
const runs = +(process.argv[2] || 4), srv = await start(0), b = await chromium.launch();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const waitFor = async (pg, fn) => { for (let i = 0; i < 200; i++) { if (await pg.evaluate(fn).catch(() => false)) return; await sleep(100); } };
let red = 0;
try {
  for (let i = 0; i < runs; i++) for (const [w, h] of [[780, 360], [360, 780]]) {
    const pg = await b.newPage({ viewport: { width: w, height: h } });
    await pg.goto(srv.url + '?coach=off&start=gulch'); await waitFor(pg, () => window.CG && CG.ready);
    const before = await pg.evaluate(() => JSON.stringify((CG.game && CG.game.shared.badges) || null));
    await pg.evaluate(() => { localStorage.clear(); const n = document.getElementById('newsOk'); if (n) n.click(); document.getElementById('play').click(); });
    await waitFor(pg, () => window.CG && CG.town && CG.town.frames > 3 && CG.play);
    const r = await pg.evaluate(async () => { CG.play.openMenu(); await new Promise(r => setTimeout(r, 300)); const x = !!document.getElementById('badgeList'); CG.play.sheets.close(); return { part: x, got: JSON.stringify(CG.game.shared.badges || null), town: CG.game.town.id, wave: CG.game.town.waves && CG.game.town.waves.n }; });
    if (r.part) red++;
    console.log(i, w + 'x' + h, 'badges part', r.part, 'held', r.got, 'before play', before, 'town', r.town);
    await pg.close();
  }
} finally { await b.close(); srv.close(); }
console.log(red ? 'badge-start red (' + red + ')' : 'badge-start ok');
process.exit(red ? 1 : 0);
