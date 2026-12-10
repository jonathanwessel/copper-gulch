// Coins burst out (M7, Juice and extras part 3): a boss falling on the road and a Call now tap each send coins from where
// the coins came from to the coin counter; the counter shows the purse less the coins in flight, so it counts up as
// they land and ends on the purse; its cell keeps one box all through (the live numbers rule); the coins come from one
// pool and are all hidden after; calm motion sends none and the counter shows the purse at once. smoke.js runs
// burstCheck in the town in play at every size; `node tools/burst-check.js [--shot dir]` runs it alone in Copper Gulch at
// phone size (about a minute, for seeing it red on a broken build), and --shot keeps a picture of the coins in flight.
// Returns a list of problems.
import { pathToFileURL } from 'node:url';

export async function burstCheck(page, { needCall = false, shot = null } = {}) {
  const out = [];
  const r = await page.evaluate(async () => {
    const t = CG.game.town, ws = t.waves, v = CG.town, wait = ms => new Promise(res => setTimeout(res, ms));
    const { FOES } = await import('./src/data/foes.js'), M = await import('./src/render/motion.js'), B = await import('./src/ui/coinburst.js'), { fmtLive } = await import('./src/ui/format.js');
    const kind = t.def.boss && FOES[t.def.boss] && FOES[t.def.boss].boss && !FOES[t.def.boss].air ? t.def.boss : 'wagon';
    const num = document.querySelector('#coins b'), icon = document.querySelector('#coins .coin');
    const boxOf = n => { const b = n.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(x => Math.round(x * 10) / 10).join(); };
    const purse = () => fmtLive(Math.max(0, t.coins));
    const until = async (ok, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (ok()) return true; await wait(16); } return ok(); };
    CG.play.close(); M.setMotion('full'); await wait(300);
    const keep = t.coins; t.coins = 40; await wait(400); // a small purse, so a lump shows on the counter's four characters
    const cellBox = boxOf(document.getElementById('coins')), numBox = boxOf(num);
    const coinsShown = () => [...document.querySelectorAll('.flycoin')].filter(c => !c.hidden);
    // follow one burst for 1.6 s, every frame: coins showing, the counter behind the purse, the cell's box, where the
    // first coin starts and where every coin ends
    const follow = async () => {
      const s = { shown: 0, behind: false, cells: new Set(), nums: new Set(), from: null, ends: [] };
      const t0 = performance.now();
      while (performance.now() - t0 < 1600) {
        const c = coinsShown(); s.shown = Math.max(s.shown, c.length);
        for (const x of c) for (const a of x.getAnimations()) { const k = a.effect.getKeyframes(), m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/; const p0 = m.exec(k[0].transform), p1 = m.exec(k[k.length - 1].transform);
          if (!s.from && p0) s.from = [+p0[1], +p0[2]]; if (p1) s.ends.push([+p1[1], +p1[2]]); }
        if (c.length && num.textContent !== purse()) s.behind = true;
        s.cells.add(boxOf(document.getElementById('coins'))); s.nums.add(boxOf(num));
        await new Promise(res => requestAnimationFrame(res));
      }
      await wait(200);
      // the counter meets the purse at its next paints: a town's income moves the purse between them (smoke's busy
      // towns read 88 against 89 at one instant), while a lump never landed keeps it behind for good
      const met = await until(() => num.textContent === purse(), 600);
      const ic = icon.getBoundingClientRect(), cx = ic.left + ic.width / 2, cy = ic.top + ic.height / 2;
      return { shown: s.shown, behind: s.behind, cells: s.cells.size, nums: s.nums.size, sameCell: [...s.cells][0] === cellBox && [...s.nums][0] === numBox, from: s.from,
        offEnd: Math.round(Math.max(0, ...s.ends.map(([x, y]) => Math.hypot(x - cx, y - cy)))), after: coinsShown().length, busy: B.burstState().busy, ends: met ? purse() : num.textContent, purse: purse() };
    };
    const spawn = () => { const f = { id: ws.nextId++, kind, lane: 0, hp: 1, max: 1, s: .35, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 }; ws.foes.push(f); return f; };
    // 1. Call now, a real tap where the button shows on top (a break: raiders on the road are stepped only in a wave)
    let call = null;
    if (ws.phase === 'break') {
      const btn = document.getElementById('callWave'), b = btn.getBoundingClientRect(), top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      if (b.width && (top === btn || btn.contains(top))) { btn.click(); call = await follow(); call.offStart = call.from ? Math.round(Math.hypot(call.from[0] - (b.left + b.width / 2), call.from[1] - (b.top + b.height / 2))) : 999; }
      else call = { covered: top ? top.id || top.className : 'nothing' };
    }
    // 2. a boss falls on the road, in the wave: the coins start where it fell
    if (ws.phase === 'break') { document.getElementById('callWave').click(); await wait(300); }
    t.coins = 40; await wait(300);
    const f = spawn(); await wait(700);
    // where it stands on screen in the last frame before it falls (the camera may still settle as the wave starts)
    let at = v.projectFoe(f.id); f.hp = 0;
    (async () => { for (let k = 0; k < 60; k++) { const q = v.battle.foes.has(f.id) && v.projectFoe(f.id); if (!q) break; at = q; await new Promise(res => requestAnimationFrame(res)); } })();
    const boss = await follow();
    boss.at = at ? [Math.round(at.x), Math.round(at.y)] : null;
    boss.offStart = at && boss.from ? Math.round(Math.hypot(boss.from[0] - at.x, boss.from[1] - at.y)) : 999;
    const pool = document.querySelectorAll('.flycoin').length;
    // 3. calm: no coins, the counter on the purse at once
    M.setMotion('calm'); t.coins = 40; await wait(300);
    const g = spawn(); await wait(300); g.hp = 0;
    // once it paid, the counter meets the purse within its next paints (well before a held lump's first coin lands, 0.83 s)
    const paid = await until(() => !!g.dead, 600); // the core marks a raider dead as it pays its bounty
    const c0 = performance.now(), calmMet = await until(() => num.textContent === purse(), 450), calmAt = Math.round(performance.now() - c0);
    let calmShown = 0; while (performance.now() - c0 < 700) { calmShown = Math.max(calmShown, coinsShown().length); await wait(16); }
    const calm = { shown: calmShown, ends: calmMet ? purse() : num.textContent, purse: purse(), at: calmAt, paid };
    M.setMotion(null); ws.foes = ws.foes.filter(x => x !== f && x !== g); t.coins = keep; await wait(300);
    return { boss, call, pool, want: B.BURST.pool, calm };
  });
  const flew = (name, s) => {
    if (!s || !s.shown) { out.push(name + ': no coins flew ' + JSON.stringify(s)); return; }
    if (!s.behind) out.push(name + ': the counter showed the whole purse while coins were in flight ' + JSON.stringify(s));
    if (s.ends !== s.purse) out.push(name + ': the counter did not end on the purse ' + JSON.stringify(s));
    if (s.cells !== 1 || s.nums !== 1 || !s.sameCell) out.push(name + ': the coin cell moved or changed size during the burst ' + JSON.stringify(s));
    if (s.after || s.busy) out.push(name + ': coins left on screen after the burst ' + JSON.stringify(s));
    if (s.offStart > 40) out.push(name + ': the coins did not start where they came from (' + s.offStart + ' px off) ' + JSON.stringify(s));
    if (s.offEnd > 4) out.push(name + ': the coins did not land on the counter (' + s.offEnd + ' px off) ' + JSON.stringify(s));
  };
  flew('a boss falling', r.boss);
  if (r.call && r.call.covered) out.push('Call now was not on top where it shows: ' + r.call.covered);
  else if (r.call) flew('Call now', r.call);
  else if (needCall) out.push('Call now could not be tapped (a wave on the road)');
  if (r.pool !== r.want) out.push('the coins are not one pool of ' + r.want + ': ' + r.pool + ' on the page');
  if (!r.calm.paid || r.calm.shown || r.calm.ends !== r.calm.purse) out.push('calm motion sent coins or held the counter back: ' + JSON.stringify(r.calm));
  burstCheck.last = r;
  if (shot) { // the coins in flight from a falling boss, held still for the picture (a capture lands a second or two late)
    const n = await page.evaluate(async () => {
      const t = CG.game.town, ws = t.waves, wait = ms => new Promise(res => setTimeout(res, ms)), M = await import('./src/render/motion.js');
      M.setMotion('full'); if (ws.phase === 'break') { document.getElementById('callWave').click(); await wait(300); }
      const f = { id: ws.nextId++, kind: t.def.boss || 'wagon', lane: 0, hp: 1, max: 1, s: .5, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
      ws.foes.push(f); await wait(900); f.hp = 0;
      const shown = () => [...document.querySelectorAll('.flycoin')].filter(c => !c.hidden);
      for (let k = 0; k < 100 && !shown().length; k++) await wait(10);
      await wait(260); for (const c of shown()) for (const a of c.getAnimations()) a.pause();
      M.setMotion(null); return shown().length;
    });
    const fs = await import('node:fs'), path = await import('node:path'); fs.mkdirSync(shot, { recursive: true });
    await page.screenshot({ path: path.join(shot, 'coin-burst-phone.png') });
    await page.evaluate(() => { for (const c of document.querySelectorAll('.flycoin')) for (const a of c.getAnimations()) a.play(); });
    if (!n) out.push('the picture of the coins in flight shows none');
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { start } = await import('./serve.js'), { chromium } = await import('./cdp.js');
  const i = process.argv.indexOf('--shot'), dir = i > 0 ? process.argv[i + 1] : null;
  const srv = await start(0), b = await chromium.launch();
  let bad = ['did not run'], at = null;
  try {
    const p = await b.newPage({ viewport: { width: 400, height: 860 } });
    await p.goto(srv.url + '?coach=off&start=gulch');
    for (let k = 0; k < 150 && !(await p.evaluate(() => !!(window.CG && CG.ready))); k++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    for (let k = 0; k < 150 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 5))); k++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { const n = document.getElementById('newsOk'); if (n) n.click(); });
    bad = await burstCheck(p, { needCall: true, shot: dir });
    at = JSON.stringify(burstCheck.last || null);
  } finally { await b.close(); srv.close(); }
  for (const x of bad) console.log('FAIL ' + x);
  if (at) console.log('read ' + at);
  console.log(bad.length ? 'burst-check red' : 'burst-check ok');
  process.exit(bad.length ? 1 : 0);
}
