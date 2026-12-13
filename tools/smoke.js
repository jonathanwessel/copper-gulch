// node tools/smoke.js: loads the game in headless Edge or Chrome at phone, landscape and desktop sizes and checks
// that it boots without errors, draws the 3D view, has no sideways scroll and no touch target under 30 px; then taps
// Play and checks the town the same way, opens a building card and buys a level with its button.
// Then it turns the server off and reloads, to prove the installed app runs offline.
// Prints one line per size ("phone ok") and exits non-zero on any failure.
import fs from 'node:fs';
import { start } from './serve.js';
import { chromium } from './cdp.js';
import { mergeCheck, towerCheck } from './merge-check.js';
import { leanCheck } from './lean-check.js';
import { burstCheck } from './burst-check.js';
import { padCheck } from './pad-check.js';
import { toastCheck } from './toast-check.js';
import { NODE_COST } from '../src/data/institutions.js';

const SIZES = { phone: [400, 860], land: [860, 400], desk: [1366, 800] };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitFor(page, expr, ms = 15000) {
  for (let t = 0; t < ms; t += 100) { if (await page.evaluate(expr).catch(() => false)) return true; await sleep(100); }
  return false;
}

/* With a card or sheet open: it never covers Pause, Hold waves or the coins, and its Build or Upgrade button is on
   screen inside it (Evaluation 2: in landscape a side card covered the coins, cut Hold waves and pushed Upgrade off). */
export async function uncovered(page) {
  return page.evaluate(() => {
    const bad = [], vis = n => n && !n.hidden && n.getClientRects().length, R = n => n.getBoundingClientRect();
    const hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    const panes = [...document.querySelectorAll('#card, .sheet')].filter(vis);
    for (const p of panes) {
      const r = R(p);
      for (const [name, sel] of [['Pause', '#pauseBtn'], ['Hold waves', '#holdWaves'], ['the coins', '.play .coins']]) {
        const n = document.querySelector(sel); if (vis(n) && hit(R(n), r)) bad.push((p.id === 'card' ? 'the card' : 'a sheet') + ' covers ' + name);
      }
      if (r.bottom > innerHeight + 1 || r.top < -1) bad.push((p.id === 'card' ? 'the card' : 'a sheet') + ' runs off the screen');
      // a sheet never shows a side button cut in half (review of 2026.11.19-6: the Perks sheet cut Perks and hid Menu)
      if (p.id === 'sheet') for (const n of document.querySelectorAll('.side .btn')) if (vis(n) && getComputedStyle(n).visibility !== 'hidden' && hit(R(n), r)) bad.push('a sheet cuts ' + n.textContent.trim());
    }
    // a sheet's one action shows whole inside the sheet, never under its edge (clarity fix 8o: in landscape To arms'
    // button sat half under the edge of its scrolling sheet)
    for (const n of document.querySelectorAll('.sheet #callArms')) if (vis(n)) { const b = R(n), sb = R(n.closest('.sheetbody')); if (b.top < sb.top - 1 || b.bottom > sb.bottom + 1 || b.bottom > innerHeight) bad.push("the sheet's " + n.textContent.trim() + ' button is out of view'); }
    const buy = document.querySelector('#card #buy'), card = document.getElementById('card');
    // a card at the bottom opens above the goods strip, so the counts stay in view (review of 2026.11.19-4)
    const strip = document.getElementById('goodsStrip');
    if (vis(card) && vis(strip) && hit(R(card), R(strip))) { const c = R(card), g = R(strip), u = document.querySelector('.play'); bad.push('the card covers the goods strip (card ' + Math.round(c.top) + '-' + Math.round(c.bottom) + ', strip ' + Math.round(g.top) + '-' + Math.round(g.bottom) + ', --striph ' + (u ? getComputedStyle(u).getPropertyValue('--striph') : '?') + ', chips ' + strip.children.length + ', ' + document.querySelector('#card h2').textContent + ')'); }
    for (const p of panes) if (p.id !== 'card' && vis(strip) && hit(R(p), R(strip))) bad.push('a sheet covers the goods strip'); // (review of 2026.11.19-7)
    // no level tag shows cut by a card, a sheet, the strip or the top bar
    // the top bar by its pieces, never its columns' whole boxes (clarity fix 8p: in landscape the left column's box ran
    // 570 px wide over open ground)
    { const parts = [...document.querySelectorAll('.hud .hudleft > *, .hud .hudright > *')].flatMap(c => c.matches('.place, .hudrow, .side') ? [...c.children] : [c]);
      const boxes = [...panes, strip, ...parts].filter(vis).map(R);
      for (const n of document.querySelectorAll('.tags .tag')) { if (!vis(n) || getComputedStyle(n).visibility === 'hidden' || document.documentElement.classList.contains('flat')) continue; const r = R(n); if (boxes.some(b => hit(r, b))) bad.push('a level tag is cut: ' + n.textContent); } }
    // and beside it every good's name shows whole (review of 2026.11.19-6: "Copper ..." beside a side card)
    if (vis(strip)) for (const n of strip.querySelectorAll('.gname')) if (n.scrollWidth > n.clientWidth + 1) bad.push('the goods strip cuts ' + n.textContent);
    if (vis(buy) && vis(card)) { const b = R(buy), c = R(card); if (b.top < c.top - 1 || b.bottom > c.bottom + 1 || b.bottom > innerHeight) bad.push('the card\'s ' + buy.textContent.split(' ')[0] + ' button is out of view'); }
    // no button or switch of the card sits partly under its pinned price bar (review of 2026.11.23-7: in landscape the
    // building card at level 10 scrolled with its foreman switch under the bar)
    if (vis(card)) {
      const pin = card.querySelector(':scope > .buybar:not(.pathbar), :scope > .row:has(> #buy)');
      if (vis(pin) && getComputedStyle(pin).position === 'sticky') {
        const p = R(pin), c = R(card);
        for (const n of card.querySelectorAll('button, .switch, [role=switch]')) {
          if (!vis(n) || pin.contains(n) || getComputedStyle(n).visibility === 'hidden') continue;
          const r = R(n); if (r.bottom <= c.top + 1 || r.top >= c.bottom - 1) continue; // scrolled out of the card whole
          if (r.bottom > p.top + 1 && r.top < p.bottom - 1 && r.top < p.top - 1) bad.push('the card\'s ' + (n.textContent.trim().slice(0, 24) || n.id || 'button') + ' sits half under its price bar');
        }
      }
    }
    // a card with more below its edge shades its foot, or just above its pinned bar, and drops the shade at the end
    // (clarity fix 8l: the Glassworks card's last switch sat half under its foot with nothing to say there was more)
    if (vis(card)) {
      card.dispatchEvent(new Event('scroll')); // the shade is read on a scroll and four times a second
      const more = card.scrollHeight - card.scrollTop - card.clientHeight > 4;
      // the shade sits where the cut is: above a buy bar pinned at the foot, or at the foot itself when the bar sits higher
      const pin = card.querySelector(':scope > .buybar:not(.pathbar), :scope > .row:has(> #buy)');
      const atFoot = vis(pin) && R(pin).bottom >= R(card).bottom - 4;
      const shaded = atFoot ? (getComputedStyle(pin).boxShadow.match(/rgba?\(/g) || []).length >= 2 : getComputedStyle(card, '::after').content !== 'none';
      if (more && !shaded) bad.push('the card has more below its edge and no shade ' + (atFoot ? 'above its pinned bar' : 'at its foot'));
      if (!more && (card.classList.contains('more') || card.classList.contains('morepin'))) bad.push('the card is shaded with nothing more below');
    }
    return bad;
  });
}

/* Every red dot a top bar button can carry is wholly in view on its button: nothing clips it (a parent that hides
   overflow, the screen's edge) and nothing covers it (2026.11.23-10: the back button clipped its dot unseen for days).
   Each button is given its dot for the check, so every button that can ever carry one is measured. */
export async function dotsSeen(page) {
  return page.evaluate(() => {
    const bad = [];
    for (const id of ['mapBtn', 'backBtn', 'goodsBtn', 'researchBtn', 'perksBtn', 'autoBtn', 'armsBtn', 'menuBtn']) {
      const b = document.getElementById(id);
      if (!b || b.hidden || b.offsetParent === null) continue;
      const had = b.classList.contains('dot'); b.classList.add('dot');
      const r = b.getBoundingClientRect(), cs = getComputedStyle(b, '::after');
      const w = parseFloat(cs.width) + 2 * parseFloat(cs.borderTopWidth || 0), h = parseFloat(cs.height) + 2 * parseFloat(cs.borderTopWidth || 0);
      const top = r.top + parseFloat(cs.top), right = r.right - parseFloat(cs.right), d = { l: right - w, r: right, t: top, b: top + h };
      if (d.l < 0 || d.t < 0 || d.r > innerWidth || d.b > innerHeight) bad.push(id + ' dot off the screen');
      for (let p = b.parentElement; p && p !== document.body; p = p.parentElement) {
        const ps = getComputedStyle(p); if (ps.overflowX === 'visible' && ps.overflowY === 'visible') continue;
        const pr = p.getBoundingClientRect(); if (d.l < pr.left - .5 || d.r > pr.right + .5 || d.t < pr.top - .5 || d.b > pr.bottom + .5) bad.push(id + ' dot clipped by ' + (p.id || p.className));
      }
      // points inside the round dot: its middle and two points halfway out toward its edge (the corners of its box lie
      // outside the circle, where the browser finds what is under it, 2026.11.24-1)
      const cx = (d.l + d.r) / 2, cy = (d.t + d.b) / 2, q = Math.min(w, h) / 4;
      for (const [x, y] of [[cx, cy], [cx - q * .7, cy - q * .7], [cx + q * .7, cy + q * .7]]) {
        const hit = document.elementFromPoint(x, y);
        if (hit && hit !== b && !b.contains(hit)) { bad.push(id + ' dot covered by ' + (hit.id || hit.className || hit.tagName)); break; }
      }
      if (!had) b.classList.remove('dot');
    }
    return bad;
  });
}

export async function check(page) {
  return page.evaluate(() => {
    const bad = [], vw = innerWidth;
    const wide = [document.documentElement, document.body, document.getElementById('app')].some(e => e && e.scrollWidth > vw + 1);
    if (wide) bad.push('sideways scroll');
    // an element passed where text was meant shows as "[object HTMLLabelElement]" (2026.11.22-13: the Menu's Voice row)
    const junk = (document.body.innerText || '').match(/\[object \w+\]|\bundefined\b|\bNaN\b/);
    if (junk) bad.push('broken text on screen: ' + junk[0]);
    for (const b of document.querySelectorAll('button, a, [role=button]')) {
      const r = b.getBoundingClientRect();
      if (r.width && (r.width < 30 || r.height < 30)) bad.push('small target: ' + (b.id || b.textContent.trim().slice(0, 20)) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      if (r.width && (r.right > vw + 1 || r.left < -1)) bad.push('off screen: ' + (b.id || b.textContent.trim().slice(0, 20)));
    }
    // a control another one covers, not only one the screen cuts (review of 2026.11.23-6: in landscape six side buttons
    // ran over Hold waves, which read "Resu"): at three points across each top bar button, the top element is that button
    const nm = n => n.id || n.textContent.trim().slice(0, 20);
    for (const b of document.querySelectorAll('.hud button')) {
      const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).visibility === 'hidden' || getComputedStyle(b).pointerEvents === 'none') continue;
      for (const fx of [.12, .5, .88]) {
        const x = r.left + r.width * fx, y = r.top + r.height / 2; if (x < 0 || y < 0 || x > vw || y > innerHeight) continue;
        const top = document.elementFromPoint(x, y);
        if (top && !b.contains(top) && top.closest('.hud')) { bad.push('covered: ' + nm(b) + ' under ' + nm(top.closest('button') || top)); break; }
      }
    }
    const card = document.getElementById('card');
    if (card && !card.hidden) { const r = card.getBoundingClientRect(); if (r.top < -1 || r.bottom > innerHeight + 1) bad.push('card taller than the screen'); }
    // a card or sheet never scrolls sideways (review of 2026.11.23-6: the Sharpshooter's name, level, Sell and Close)
    for (const p of document.querySelectorAll('#card, .sheet .sheetbody, .sheet')) if (p.getClientRects().length && !p.closest('[hidden]') && p.scrollWidth > p.clientWidth + 1) bad.push('sideways scroll in ' + (p.id || p.className) + ' (' + p.scrollWidth + ' > ' + p.clientWidth + ')');
    if (!window.CG) return [...bad, 'no game'];
    if (CG.town) { if (CG.town.frames < 3) bad.push('town not drawing'); }
    else if (CG.map) { if (CG.map.frames < 3) bad.push('map not drawing'); }
    else if (CG.game) bad.push('no 3D town');
    else if (!document.getElementById('title')) bad.push('no title');
    else if (!CG.scene) bad.push('no 3D view');
    else if (CG.scene.frames < 3) bad.push('3D view not drawing');
    return bad;
  });
}

/* Click the middle of every tower pad and plot with real input, in three camera views; returns { tried, skipped, miss }. */
export async function tapEverything(page) {
  const out = { tried: 0, skipped: 0, miss: [] }, wait = ms => new Promise(r => setTimeout(r, ms));
  const views = [['home', () => { CG.town.rig.reset && CG.town.rig.reset(); }], ['turned', () => { const r = CG.town.rig; r.t.yaw += 1.1; r.c.yaw = r.t.yaw; }], ['zoomed', () => { const r = CG.town.rig; r.t.dist *= .6; r.c.dist = r.t.dist; }]];
  await page.evaluate(() => { const n = document.getElementById('newsOk'); if (n) n.click(); for (let i = 0; i < 9; i++) { const c = document.getElementById('coachOk'); if (c && !c.closest('[hidden]')) c.click(); } });
  for (const [name, fn] of views) {
    await page.evaluate(`(${fn})()`); await wait(900);
    // the camera eases toward its target (and refits after a turn of the screen): wait until it holds still, or a tap
    // aimed from one frame lands a few pixels off on the next (the top edge of a landscape screen moved most)
    await page.evaluate(async () => {
      const r = CG.town.rig, key = () => [r.c.x, r.c.z, r.c.dist, r.c.yaw, r.c.pitch].map(v => v.toFixed(4)).join();
      for (let i = 0, last = key(); i < 60; i++) { await new Promise(res => setTimeout(res, 50)); const k = key(); if (k === last) break; last = k; }
    });
    const list = await page.evaluate(() => {
      const B = CG.game.town.def.board, t = CG.game.town;
      // the Airfield too, in Thunder Mesa (its sheet opens on a tap)
      return [...B.spots.map((_, i) => ({ id: 'spot:' + i, spot: i, tower: t.towers.some(x => x.spot === i) })), ...Object.keys(B.plots).map(id => ({ id, plot: id })), ...(B.airfield ? [{ id: 'air', air: true }] : [])];
    });
    for (const o of list) {
      const p = await page.evaluate(async o => {
        CG.play.close(); CG.play.sheets.close();
        for (let k = 0; k < 2; k++) await new Promise(r => requestAnimationFrame(r)); // the tags a card covered show again on the next frame
        // a card that covered its object slid the camera, and closing it slides back: aim once it holds still (a tap aimed
        // mid-slide landed on the next pad at the top edge of a landscape screen with the wider card of 2026.11.20-4)
        { const r = CG.town.rig, key = () => [r.c.x, r.c.z, r.c.dist, r.c.yaw, r.c.pitch].map(v => v.toFixed(4)).join();
          for (let i = 0, last = key(); i < 40; i++) { await new Promise(res => setTimeout(res, 50)); const k = key(); if (k === last) break; last = k; } }
        const B = CG.game.town.def.board, [x, z] = o.air ? B.airfield.at : o.plot ? B.plots[o.plot] : B.spots[o.spot];
        const q = CG.town.projectPoint(x, o.plot ? .5 : o.tower ? .6 : o.air ? .3 : .1, z);
        if (!q) return { skip: 'behind' };
        const cv = document.getElementById('view').getBoundingClientRect(), X = q.x + cv.left, Y = q.y + cv.top;
        if (X < 4 || Y < 4 || X > innerWidth - 4 || Y > innerHeight - 4) return { skip: 'off screen' };
        const at = document.elementFromPoint(X, Y);
        if (at && at.id !== 'view') {
          const tag = at.closest('.tag');
          if (tag && tag.dataset.plot === o.plot) return { x: X, y: Y };
          if (at.closest('button, .card, .sheet, .coach, .news')) return { skip: 'under ' + (at.closest('button') ? 'a button' : 'a panel') };
          // a box the player can see (a panel with a background) may cover the map; an invisible one may not
          for (let n = at; n && n.id !== 'app' && n !== document.body; n = n.parentElement) { const bg = getComputedStyle(n).backgroundColor, al = bg.startsWith('rgba') ? parseFloat(bg.split(',')[3]) : bg === 'transparent' ? 0 : 1; if (al > 0) return { skip: 'under a panel' }; }
          return { box: (at.className || at.tagName) + '' };
        }
        return { x: X, y: Y };
      }, o);
      if (p.skip) { out.skipped++; continue; }
      if (p.box) { out.miss.push(name + ' view: ' + o.id + ' is under a HUD box that takes taps (' + p.box + ')'); continue; }
      for (const type of ['mousePressed', 'mouseReleased']) await page.cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
      await wait(60);
      const got = await page.evaluate(() => (CG.play.sheets.current === 'airfield' ? 'air' : CG.play.current()));
      await page.evaluate(() => CG.play.sheets.close());
      out.tried++;
      if (got !== o.id) out.miss.push(name + ' view: a tap on ' + o.id + ' at ' + Math.round(p.x) + ',' + Math.round(p.y) + ' opened ' + got);
    }
  }
  await page.evaluate(() => { CG.play.close(); CG.town.rig.reset && CG.town.rig.reset(); }); await wait(600);
  return out;
}

/* The place bar (name, Map, back button) as the test sees it. */
const placeBar = page => page.evaluate(() => {
  const bar = document.getElementById('placeBar'), r = bar.getBoundingClientRect(), bk = document.getElementById('backBtn'), mp = document.getElementById('mapBtn');
  const kids = [...bar.children].filter(n => !n.hidden).map(n => n.getBoundingClientRect());
  return { name: bar.querySelector('.townname').textContent, map: !mp.hidden, back: bk.hidden ? '' : bk.textContent, label: bk.getAttribute('aria-label'), dot: bk.classList.contains('dot'),
    oneRow: kids.every(k => Math.abs(k.top + k.height / 2 - kids[0].top - kids[0].height / 2) < 3), inside: r.left >= 0 && r.right <= innerWidth + .5, big: [bk, mp].every(b => b.hidden || b.getBoundingClientRect().height >= 30),
    whole: [bar.querySelector('.townname'), bk.querySelector('.bname')].every(n => n.hidden || n.scrollWidth <= n.clientWidth + 1), // no name cut short
    canvases: document.querySelectorAll('canvas#view').length, active: CG.game.active };
});
async function run() {
  const srv = await start(0), browser = await chromium.launch();
  let failed = 0;
  try {
    for (const [name, [width, height]] of Object.entries(SIZES)) {
      const page = await browser.newPage({ viewport: { width, height } }), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto(srv.url + '?coach=off&start=gulch');
      await waitFor(page, () => window.CG && CG.ready && (!CG.scene || CG.scene.frames > 3));
      await sleep(300);
      const bad = [...await check(page)];
      // the town: play, open the camp, buy a level
      await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5);
      await sleep(300);
      bad.push(...(await check(page)).map(b => 'town: ' + b));
      // the town's life (M5b): townsfolk or the wagon are out between waves, and none of it can be tapped
      const life = await page.evaluate(async () => {
        const L = CG.town.board.life, B = CG.town.board; await new Promise(r => setTimeout(r, 1500));
        const own = new Set(); L.group.traverse(o => own.add(o));
        let folk = 0; for (let i = 0; i < L.cloth.count; i++) if (L.cloth.instanceMatrix.array[i * 16] !== 0) folk++;
        return { picked: B.pickables.some(o => own.has(o)) || (B.hits || []).some(o => own.has(o)), folk, wagon: L.wagon.obj.visible };
      });
      if (life.picked || (!life.folk && !life.wagon)) bad.push('the town life is missing or can be tapped: ' + JSON.stringify(life));
      // the close look (Sharper part 2): pinched in close, the props and tower crews show and the walkers wear their close
      // build; back at the home view none of it draws, and none of it can be tapped. A weak phone (low tier) never shows it.
      const close = await page.evaluate(async () => {
        const tv = CG.town, B = tv.board, r = tv.rig, c = B.center, D = B.detail, L = B.life;
        const verts = o => { let n = 0; if (o) o.traverse(m => { if (m.isMesh) n += m.geometry.attributes.position.count; }); return n; };
        r.atHome = false; r.t.x = c.x; r.t.z = c.z; r.t.dist = 8;
        await new Promise(res => setTimeout(res, 1500));
        const own = new Set(); D.group.traverse(o => own.add(o));
        const near = { on: B.near, shown: D.group.visible, props: verts(D.props), farFolk: L.cloth.visible, picked: B.pickables.some(o => own.has(o)) || (B.hits || []).some(o => own.has(o)), dist: +r.c.dist.toFixed(1) };
        r.reset(); await new Promise(res => setTimeout(res, 2000));
        return { tier: tv.view.tier, near, home: { on: B.near, shown: D.group.visible, nearFolk: L.nTorso.visible, dist: +r.c.dist.toFixed(1) } };
      });
      if (close.tier === 'low' ? close.near.on : (!close.near.on || !close.near.shown || !(close.near.props > 0) || close.near.farFolk || close.near.picked)) bad.push('the close look is missing, can be tapped or draws the far walkers: ' + JSON.stringify(close));
      if (close.home.on || close.home.shown || close.home.nearFolk) bad.push('the close look draws at the home view: ' + JSON.stringify(close));
      // the buildings' still parts draw as one merged mesh, rebuilt at a level mark, and every building still taps (part 3b)
      bad.push(...(await mergeCheck(page)).map(x => 'merged buildings: ' + x));
      // buildings that grow (M5b part 3): every building at every level mark builds, stands taller from level 50, and
      // no building has its windows lit before level 25 that are dark after it; some light up at 25
      const grow = await page.evaluate(async () => {
        const { makeBuilding } = await import('./src/assets/models/gulch.js'), { BUILDINGS } = await import('./src/data/buildings.js');
        const out = [], glow = b => { let n = 0; b.obj.traverse(o => { if (o.isMesh && o.material.type === 'MeshBasicMaterial') n += o.geometry.attributes.position.count; }); return n; };
        for (const [id, def] of Object.entries(BUILDINGS)) {
          if (!def.model) continue;
          const t = [0, 1, 2, 3, 4].map(tier => makeBuilding(def.model, tier));
          if (!(t[3].top > t[2].top)) out.push(id + ' is no taller at level 50');
          if (glow(t[1]) > glow(t[2])) out.push(id + ' has more lit windows at level 10 than at 25');
          for (const b of t) b.obj.traverse(o => { if (o.isMesh) o.geometry.dispose(); });
        }
        let lit = 0; for (const def of Object.values(BUILDINGS)) if (def.model) { const a = makeBuilding(def.model, 1), b = makeBuilding(def.model, 2); if (glow(b) - glow(a) > 72) lit++; } // more than the two lanterns (36 corners each)
        if (!lit) out.push('no windows light up at level 25');
        return out;
      });
      if (grow.length) bad.push('buildings that grow: ' + grow.slice(0, 4).join(', '));
      const buy = await page.evaluate(async () => {
        const t = CG.game.town; t.coins = 100; CG.play.open('camp'); await new Promise(r => setTimeout(r, 100));
        const b = document.getElementById('buy'), before = t.level('camp'); b.click();
        await new Promise(r => setTimeout(r, 100));
        const own = document.querySelector('.tag[data-plot="camp"]'); // the open card names it, so its own tag is gone
        return { ok: t.level('camp') === before + 1, card: !document.getElementById('card').hidden, ownTag: !!own && !own.hidden };
      });
      if (!buy.ok || !buy.card) bad.push('the card did not buy a level');
      if (buy.ownTag) bad.push('the building whose card is open still shows its tag over the card');
      // Juice part 1: a first build bought through its card's Build button goes up in a scaffold, the scaffold comes
      // down, and nothing is left behind (no scaffold, no effect running, the model at its own size, the still parts
      // merged again); a foreman's buy shows nothing
      const rise = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, v = CG.town, B = v.board;
        const { unlocked, missing, build: buy } = await import('./src/core/economy.js');
        t.coins = 1e6; for (const k of Object.keys(t.goods)) t.goods[k] = Math.max(t.goods[k], 500);
        // a lot that can be built: raise the needs of the first one that has none open yet, and let their effects end
        const lots = () => Object.keys(t.def.board.plots).filter(p => t.level(p) === 0);
        let id;
        for (let n = 0; n < 40 && !(id = lots().find(p => unlocked(t, p))); n++) for (const p of lots()) { const m = missing(t, p).find(m => unlocked(t, m.id)); if (m) { buy(CG.game, t, m.id); break; } }
        if (!id) return { err: 'no lot to build' };
        await wait(1500);
        // a player closes the What's new card first, where it is still up (land: it covered the lot's card)
        const ok = document.getElementById('newsOk'); if (ok && ok.getClientRects().length) { ok.click(); await wait(300); }
        CG.play.close(); CG.play.open(id);
        // the button is on screen and on top where the tap lands (a check taps only what a player can tap), once the
        // card has settled (up to a second); else it names what is there
        let b = null, at = null;
        for (let i = 0; i < 10; i++) { await wait(100); b = document.getElementById('buy'); const r = b && b.getBoundingClientRect(); at = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (at === b) break; }
        if (!b || at !== b) return { err: 'the Build button of ' + id + ' is not on top (' + (at ? (at.id || at.className || at.tagName) + ' ' + (at.textContent || '').replace(/\s+/g, ' ').slice(0, 60) : 'nothing') + ')' };
        b.click();
        const seen = { scaf: 0, kinds: [], lowest: 9 }, t0 = performance.now();
        while (performance.now() - t0 < 2500) {
          const s = v.riseState(), m = B.bld[id];
          seen.scaf = Math.max(seen.scaf, s.scaffolds);
          for (const k of s.kinds) if (!seen.kinds.includes(k)) seen.kinds.push(k);
          if (m && s.active) seen.lowest = Math.min(seen.lowest, m.obj.scale.y / m.obj.scale.x);
          await wait(40);
        }
        const end = v.riseState(), m = B.bld[id];
        // merged again: its still parts stop drawing on their own (a rising building draws every one of them)
        const merged = !B.mergeDirty && (!B.mergeOn || m.still.some(o => !o.visible));
        // a foreman's buy of the same building: nothing starts
        const { build } = await import('./src/core/economy.js');
        const before = t.level(id); build(CG.game, t, id, 'foreman'); await wait(300);
        const q = v.riseState();
        CG.play.close();
        return { id, level: t.level(id), seen, end, size: +(m.obj.scale.y / m.obj.scale.x).toFixed(3), merged, foreman: { bought: t.level(id) === before + 1, ...q } };
      });
      if (rise.err) bad.push('rise: ' + rise.err);
      else {
        if (!rise.seen.scaf || !rise.seen.kinds.includes('new') || !(rise.seen.lowest < .5)) bad.push('a first build did not go up in a scaffold (' + JSON.stringify(rise) + ')');
        if (rise.end.active || rise.end.scaffolds || rise.end.marks || rise.size !== 1 || !rise.merged) bad.push('a build left something behind (' + JSON.stringify(rise) + ')');
        if (!rise.foreman.bought || rise.foreman.active || rise.foreman.scaffolds || rise.foreman.marks) bad.push("a foreman's buy was not quiet (" + JSON.stringify(rise.foreman) + ')');
      }
      // a tower: build a crossbow on a spot through its card, then call the wave
      const tower = await page.evaluate(async () => {
        const t = CG.game.town; t.coins = 500; t.goods.timber = 50; CG.play.openSpot(3); await new Promise(r => setTimeout(r, 100));
        document.querySelector('#card .build[data-kind="crossbow"]').click();
        const built = t.towers.some(x => x.spot === 3 && x.kind === 'crossbow');
        document.getElementById('callWave').click();
        return { built, wave: t.waves.phase === 'wave' };
      });
      if (!tower.built || !tower.wave) bad.push('the tower card or the call button failed');
      // shadows (2026.11.21-4): raiders cast no sun shadow and have a soft one under them; the shadow map is drawn when
      // a building levels up, not every frame
      const shade = await page.evaluate(async () => {
        const v = CG.town, wait = ms => new Promise(r => setTimeout(r, ms)), sm = v.view.renderer.shadowMap;
        for (let i = 0; i < 40 && ![...v.battle.foes.values()].some(u => u.obj.visible); i++) await wait(100);
        const seen = [...v.battle.foes.values()].filter(u => u.obj.visible).length;
        let cast = 0; for (const u of v.battle.foes.values()) u.obj.traverse(o => { if (o.isMesh && o.castShadow) cast++; });
        // raiders are drawn in batches (src/render/foe-batch.js): no batch casts a sun shadow either
        for (const e of v.battle.foeBatches.kinds.values()) for (const m of e.parts) if (m.castShadow) cast++;
        // and every visible part of every visible raider is in its batch, where the raider's own node stands
        const fb = v.battle.foeBatches; fb.draw([...v.battle.foes.values()].map(u => u.obj));
        let want = 0, placed = 0; const at = new v.view.cam.position.constructor(), q = new v.view.cam.position.constructor(), mm = v.view.cam.matrixWorld.clone();
        for (const u of v.battle.foes.values()) {
          if (!u.obj.visible) continue; const e = fb.kinds.get(u.obj.userData.kind);
          const walk = o => { if (!o.visible) return; const p = o.userData.part; if (p !== undefined) { want++; at.setFromMatrixPosition(o.matrixWorld); const m = e.parts[p];
            for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, mm); if (q.setFromMatrixPosition(mm).distanceTo(at) < 1e-3) { placed++; break; } } } for (const c of o.children) walk(c); };
          walk(u.obj);
        }
        const batched = { want, placed, ...fb.stats() };
        const d0 = v.shadowDraws, f0 = v.frames; await wait(1000); const rate = (v.shadowDraws - d0) / Math.max(1, v.frames - f0);
        const t = CG.game.town, d1 = v.shadowDraws; t.buildings.camp = (t.buildings.camp || 0) + 1; await wait(700);
        return { seen, batched, blobs: v.battle.blobs.count + v.battle.skyBlobs.count, cast, auto: sm.autoUpdate, rate: +rate.toFixed(2), redrawn: v.shadowDraws > d1 };
      });
      if (shade.seen && shade.blobs < shade.seen) bad.push('a raider has no soft shadow under it: ' + JSON.stringify(shade));
      // perf headroom box (2026.11.27-5): raiders drawn in batches must all be drawn, each part where its raider is
      if (shade.seen && (!shade.batched.want || shade.batched.placed < shade.batched.want || shade.batched.parts < shade.batched.want)) bad.push('a raider part is not drawn where its raider is: ' + JSON.stringify(shade.batched));
      // tapping a raider (owner, 2026-11-22): a real tap on a moving raider opens its card with its name and health, the
      // ring follows it, and the game keeps running
      const foeTap = await page.evaluate(async () => {
        const v = CG.town, wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view'), t = CG.game.town, { FOES } = await import('./src/data/foes.js');
        CG.play.close();
        if (t.waves.phase === 'break') document.getElementById('callWave').click(); // the first wave may be over already
        let id = null, p = null;
        for (let i = 0; i < 80 && !p; i++) {
          for (const k of v.battle.foes.keys()) { const q = v.projectFoe(k); if (q && q.x > 20 && q.x < cv.clientWidth - 20 && q.y > 20 && q.y < cv.clientHeight - 20) { id = k; p = q; break; } }
          if (!p) await wait(100);
          // in landscape the first raiders of wave 1 walk a stretch of road under the screen's foot, and on a busy machine
          // none came up in time (seen in four runs, 2026.11.26-27): after 3 seconds the map slides to one, as a player's
          // finger would
          if (!p && i === 30) { const k = [...v.battle.foes.keys()].find(z => v.battle.foes.get(z).obj.visible); if (k !== undefined) v.bring({ foe: k }, cv.clientWidth / 2, cv.clientHeight / 2); }
        }
        if (!p) return { none: true, phase: t.waves.phase, wave: t.wave, foes: t.waves.foes.length, q: t.waves.queue.length, at: [...v.battle.foes.keys()].slice(0, 4).map(k => { const q = v.projectFoe(k); return q ? Math.round(q.x) + ',' + Math.round(q.y) : 'x'; }), cam: [v.rig.t.x, v.rig.t.z, v.rig.t.dist].map(x => +(+x).toFixed(1)) };
        const rc = cv.getBoundingClientRect(), x = rc.left + p.x + 4, y = rc.top + p.y + 3; // a little off its middle, as a finger is
        for (const type of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' }));
        await wait(250);
        const card = document.getElementById('card'), sel = v.selection.target, f = sel && t.waves.foes.find(z => z.id === sel.foe);
        const name = (card.querySelector('h2') || {}).textContent, hp = (card.querySelector('.foestat.hp b') || {}).textContent || '';
        const want = f ? FOES[f.kind].name : null, steps = CG.game.stats.steps, wide = card.scrollWidth > card.clientWidth + 1; // never a sideways scroll (2026.11.22-9: "6.20K / 10.0K" ran out of its cell on a desktop)
        await wait(800);
        const u = sel && v.battle.foes.get(sel.foe), ring = v.selection.group.position, alive = !!(f && f.hp > 0 && u);
        const follows = !alive || Math.hypot(ring.x - u.obj.position.x, ring.z - u.obj.position.z) < .3;
        const out = { wide, open: !card.hidden && card.classList.contains('foecard'), name, want, hp, foe: sel && sel.foe, follows, runs: CG.game.stats.steps > steps, current: CG.play.current() };
        CG.play.close();
        return out;
      });
      if (!foeTap.none && (foeTap.wide || !foeTap.open || !foeTap.want || foeTap.name !== foeTap.want || !/^\S{1,4} \/ \S{1,4}$/.test(foeTap.hp) || !foeTap.follows || !foeTap.runs)) bad.push('tapping a raider: ' + JSON.stringify(foeTap));
      if (foeTap.none) bad.push('tapping a raider: no raider came into view to tap ' + JSON.stringify(foeTap));
      // the boss bar (owner, 2026-11-22): a boss on the road shows a bar with its name, health and stage; it keeps one
      // width as its health falls and its stage starts, nothing else on the top bar moves, a tap opens the boss's
      // card, and once the boss falls it says so for a moment and goes
      const bossBar = await page.evaluate(async () => {
        const t = CG.game.town, ws = t.waves, wait = ms => new Promise(r => setTimeout(r, ms)), { FOES, STAGE_WORDS } = await import('./src/data/foes.js');
        const kind = (t.waves.foes.find(f => FOES[f.kind] && FOES[f.kind].boss) || { kind: t.def.boss || 'wagon' }).kind, F = FOES[kind], bar = document.getElementById('bossBar');
        CG.play.close();
        const box = n => { if (!n || n.hidden) return null; const r = n.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(','); };
        // laid-out places (offsets, not screen boxes), so a goal sliding in on its own never reads as the bar moving it
        const lay = n => (!n || n.hidden ? null : [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight].join(','));
        const others = () => ['#placeBar', '#wave', '.hudleft > .hudrow', '#goal', '.hudright'].map(s => lay(document.querySelector(s))).join('|');
        const before = others(), hiddenFirst = bar.hidden;
        if (ws.phase === 'break') document.getElementById('callWave').click();
        const lane = 0, s = Math.min(6, (ws.foes[0] && ws.foes[0].s) || 4), max = 1e9;
        const f = { id: ws.nextId++, kind, lane, hp: max, max, s, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
        ws.foes.push(f); await wait(400);
        // its slide in (Juice part 2, a transform over 0.3 s) ends before the first box: a late first frame left the bar's
        // last pixel of slide in that box, read as "9,183" against "10,183" on a phone (smoke of 2026.12.11-4 and -6)
        await Promise.all(bar.getAnimations().map(a => a.finished.catch(() => null)));
        const shown = !bar.hidden, name = (bar.querySelector('.bname') || {}).textContent, w0 = box(bar), mid = others();
        const widths = new Set([w0]);
        for (const k of [.9, .7, .55]) { f.hp = max * k; await wait(250); widths.add(box(bar)); }
        // clarity fix 8y: the stage line keeps off the boss. The map slides the boss to just under the top bar, where a toast
        // goes first, so the check can go red
        const hudLow = Math.max(0, ...[...document.querySelectorAll('.hud .hudleft, .hud .hudright')].map(n => n.getBoundingClientRect().bottom));
        CG.town.bring({ foe: f.id }, innerWidth / 2, Math.min(innerHeight * .5, hudLow + 50)); await wait(700);
        f.hp = max * (F.stages[0].at - .05); await wait(500); widths.add(box(bar));
        // the stage is a picture now, with its words as the label (review of 2026.11.23-9); the picture must be drawn
        const sn = bar.querySelector('.bstage'), stage = sn && sn.children.length === 1 ? sn.getAttribute('aria-label') : 'no picture', after = others();
        // clarity fix 8n: the bar keeps the boss's name through its stage, the stage says itself in a toast (the raider
        // card's words), no pace arrow, and an armored boss shows its armor as a fill
        const { STAGE_LINES } = await import('./src/data/foes.js'), ui = await import(new URL('src/ui/play.js', location.href).href);
        const said = (bar.querySelector('.bname') || {}).textContent, toasted = ui.toastsNow().includes(STAGE_LINES[F.stages[0].key]), arrow = !!bar.querySelector('.sarrow');
        const af = bar.querySelector('.abar i'), armorFill = F.armor > 0 ? !!af && af.getBoundingClientRect().width > 0 : true;
        let tn = null;
        for (let i = 0; i < 30 && !(tn = [...document.querySelectorAll('.toast')].find(n => n.textContent === STAGE_LINES[F.stages[0].key] && !n.classList.contains('wait'))); i++) await wait(200);
        const fb = ui.foeBox(CG.town, f.id), tr = tn && tn.getBoundingClientRect(), m = 12;
        const offBoss = !tn ? 'no toast' : !fb ? 'boss off screen' : !(tr.left < fb.right - m && tr.right > fb.left + m && tr.top < fb.bottom - m && tr.bottom > fb.top + m) ? 'ok' : 'over the boss ' + JSON.stringify({ toast: [tr.left, tr.top, tr.right, tr.bottom].map(Math.round), boss: [fb.left, fb.top, fb.right, fb.bottom].map(Math.round) });
        bar.click(); await wait(250);
        const card = document.getElementById('card'), cardName = (card.querySelector('h2') || {}).textContent, opened = !card.hidden && card.classList.contains('foecard');
        CG.play.close();
        f.hp = -1; await wait(400);
        const down = (bar.querySelector('.bname') || {}).textContent; widths.add(box(bar));
        await wait(2200);
        const gone = bar.hidden;
        if (CG.town.rig.reset) CG.town.rig.reset(); // the map back home after the slide to the boss, for the checks after it
        ws.foes = ws.foes.filter(x => x.kind === F.stages[0].drop ? false : true);
        // clarity fix 8ar: a boss taken off the road alive (the road cleared) takes its bar with it at once
        const g2 = { ...f, id: ws.nextId++, hp: max }; ws.foes.push(g2); await wait(400);
        const shownAgain = !bar.hidden; ws.foes = ws.foes.filter(x => x !== g2); await wait(400);
        const cleared = shownAgain && bar.hidden;
        return { cleared, hiddenFirst, shown, name, want: F.name, widths: [...widths], stage, wantStage: STAGE_WORDS[F.stages[0].key], same: before === mid && mid === after, before, after, cardName, opened, down, gone, said, toasted, arrow, armorFill, offBoss };
      });
      if (!bossBar.cleared) bad.push('the boss bar stays up after its boss is taken off the road (8ar)');
      if (bossBar.offBoss !== 'ok' && bossBar.offBoss !== 'boss off screen') bad.push('the boss stage line keeps off the boss (8y): ' + bossBar.offBoss);
      if (bossBar.said !== bossBar.want || !bossBar.toasted || bossBar.arrow || !bossBar.armorFill) bad.push('the boss bar name, stage toast, arrow or armor fill (8n): ' + JSON.stringify({ said: bossBar.said, toasted: bossBar.toasted, arrow: bossBar.arrow, armorFill: bossBar.armorFill }));
      // the boss's entrance (Juice part 2): a boss coming out of its entrance leans the camera toward it and its bar
      // slides in; left alone the view comes back where it was; a drag mid-lean takes the camera at once with no jump and
      // the ground stays under the finger; calm motion keeps the camera still and the bar's slide off
      bad.push(...(await leanCheck(page)));
      // coins burst out (Juice part 3): a falling boss and a Call now tap send coins from where they came to the counter,
      // which counts up as they land and ends on the purse, its cell's box fixed; one pool, nothing left after; calm none
      bad.push(...(await burstCheck(page)));
      // a controller (Juice part 4): a stubbed pad's push shows the white box on a thing's place, moves it the way pushed,
      // A opens that thing's card, a push rings a card button, B closes it, the right stick pans, the trigger zooms in,
      // Start pauses and starts again, and a finger takes the box away
      bad.push(...(await padCheck(page)));
      // a line that comes while a toast with a tap shows is said before it, so a tap never brings up an older line (fix 3j)
      bad.push(...(await toastCheck(page)));
      // the workers called to arms can be tapped too (roadmap review 2026.11.22-9): a real tap on a pair by the road
      // opens their card with their building's name and the seconds left, the ring sits on them, and it says Back to work!
      // once the call ends
      const workers = await page.evaluate(async () => {
        const t = CG.game.town, v = CG.town, wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view');
        CG.play.close();
        t.arms = { t: 30, cd: 300, clock: 0 }; await wait(700);
        const ids = Object.keys(t.def.board.plots || {}).filter(id => t.level(id) > 0);
        let id = null, p = null;
        for (const k of ids) { const q = v.projectWorker(k); if (q && q.x > 20 && q.x < cv.clientWidth - 20 && q.y > 200 && q.y < cv.clientHeight - 120) { id = k; p = q; break; } }
        if (!p) { t.arms.t = 0; return { none: true, ids: ids.length }; }
        const rc = cv.getBoundingClientRect(), x = rc.left + p.x + 3, y = rc.top + p.y + 2;
        for (const type of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' }));
        await wait(300);
        const card = document.getElementById('card'), sel = v.selection.target, name = (card.querySelector('h2') || {}).textContent || '';
        const back = (card.querySelector('.foestat b') || {}).textContent || '', open = !card.hidden && card.classList.contains('workercard');
        const wide = card.scrollWidth > card.clientWidth + 1;
        t.arms.t = 0; await wait(500);
        const said = (card.querySelector('.foestat.gone .flabel') || {}).textContent || null;
        await wait(1900);
        const closed = card.hidden;
        return { id, open, name, back, sel: sel && sel.worker, said, closed, wide };
      });
      if (workers.none) bad.push('the workers card: no workers came into view to tap ' + JSON.stringify(workers));
      else if (!workers.open || !/ workers$/.test(workers.name) || !/^\d{1,2}s$/.test(workers.back) || workers.sel !== workers.id || workers.said !== 'Back to work!' || !workers.closed || workers.wide) bad.push('the workers card: ' + JSON.stringify(workers));
      if (!bossBar.hiddenFirst || !bossBar.shown || bossBar.name !== bossBar.want || bossBar.widths.length !== 1 || bossBar.stage !== bossBar.wantStage || !bossBar.same || !bossBar.opened || bossBar.cardName !== bossBar.want || bossBar.down !== bossBar.want + ' down!' || !bossBar.gone) bad.push('the boss bar: ' + JSON.stringify(bossBar));
      if (shade.cast || shade.auto || shade.rate > .5 || !shade.redrawn) bad.push('raiders cast a sun shadow, the shadow map is drawn every frame, or not after a level up: ' + JSON.stringify(shade));
      // the sun's shadow box (Sharper part 3d): closer than home it shrinks round what the camera sees and holds every
      // corner of the screen's ground, it stays put while the camera stands still, and it is the full box at home again.
      // Read off the sun's own shadow camera, the box three draws with, every frame of a second
      const fit = await page.evaluate(async () => {
        const v = CG.town, wait = ms => new Promise(r => setTimeout(r, ms)), r = v.rig, cam = v.view.cam, sc = v.view.sun.shadow.camera, V = cam.position.constructor;
        const box = () => +(sc.right - sc.left).toFixed(3) + ',' + +(sc.top - sc.bottom).toFixed(3) + ',' + +sc.left.toFixed(3) + ',' + +sc.bottom.toFixed(3);
        CG.play.close(); r.reset(); await wait(1800); const home = box();
        r.settle(); r.t.dist = r.min; r.atHome = false; await wait(2200);
        const near = box(), seen = new Set();
        await new Promise(res => { const t0 = performance.now(), f = () => { seen.add(box()); if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        let out = 0; cam.updateMatrixWorld();
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const d = new V(x, y, .5).unproject(cam).sub(cam.position).normalize(), t = d.y < -1e-3 ? Math.min(40, -cam.position.y / d.y) : 40;
          const p = cam.position.clone().addScaledVector(d, t); p.y = 0; p.applyMatrix4(sc.matrixWorldInverse);
          if (p.x < sc.left || p.x > sc.right || p.y < sc.bottom || p.y > sc.top) out++;
        }
        r.reset(); await wait(2200);
        return { home, near, still: seen.size, out, back: box() };
      });
      // closest in, a phone's box is 14 to 17 units across, landscape's 20 (its view is wider: the first run of this check
      // asked every size for under 19.2 and read landscape's 20, which holds its view at about a pixel and a half a texel)
      if (!fit.home.startsWith('24,24,') || !fit.back.startsWith('24,24,') || !(+fit.near.split(',')[0] < 24 * (name === 'land' ? .9 : .8)) || fit.out || fit.still !== 1) bad.push('the shadow box: ' + JSON.stringify(fit));
      // a tower card with its damage opened up keeps Upgrade in view and clears Pause, Hold waves and the coins
      await page.evaluate(async () => { const t = CG.game.town, tw = t.towers.find(x => x.spot === 3); tw.level = 3; for (const g of ['timber', 'ore', 'copper', 'bricks', 'tools', 'planks', 'clay']) t.goods[g] = Math.max(t.goods[g] || 0, 4321); CG.play.close(); CG.play.openSpot(3); await new Promise(r => setTimeout(r, 150)); const b = document.querySelector('#card [data-why="dmg"]'); if (b) b.click(); await new Promise(r => setTimeout(r, 400)); });
      bad.push(...(await uncovered(page)).map(b => 'tower card: ' + b));
      await page.evaluate(async () => { CG.play.close(); CG.play.open('camp'); await new Promise(r => setTimeout(r, 150)); const b = document.querySelector('#card .stat'); if (b) b.click(); await new Promise(r => setTimeout(r, 400)); });
      bad.push(...(await uncovered(page)).map(b => 'building card: ' + b));
      await page.evaluate(() => CG.play.close());
      // the second fork at level 20 (M6a): a level-19 Still and a level-19 Cannon show both sides, and two taps on one takes it
      for (const [kind, want, took] of [['still', 'Slow Rot,Last Call', 'Slow Rot'], ['cannon', 'Rocket Battery,Big Shell', 'Rocket Battery'], ['crossbow', 'Piercing Bolts,Sharpshooter', 'Piercing Bolts'], ['frost', 'Blizzard,Cold Snap', 'Blizzard'], ['mortar', 'Barrage,Shockwave', 'Barrage'], ['tesla', 'Sky Hunter,Ground Strike', 'Sky Hunter']]) {
      const fork = await page.evaluate(async kind => {
        const t = CG.game.town, keep = JSON.stringify(t.towers), goods = JSON.stringify(t.goods), coins = t.coins, wait = ms => new Promise(r => setTimeout(r, ms));
        // until the card stops moving: 150 ms after it opened it was still sizing on about a third of the reads, on this
        // build and the last release alike, with the second Choose under its foot; read at 700 ms, 18 of 18 were whole (8ap)
        const settle = async () => { await wait(150); let a = -1e9; for (let i = 0; i < 15; i++) { const c = document.querySelector('#card'), y = c ? c.getBoundingClientRect().top : 0; if (Math.abs(y - a) < 1) break; a = y; await wait(100); } };
        t.towers = t.towers.filter(x => x.spot !== 2).concat([{ spot: 2, kind, level: 19, path: 'a', fork: null, cd: 0, spent: 0, pulses: 0 }]);
        CG.town.pause('smoke', true); t.coins = 1e15; for (const g of ['ore', 'planks', 'timber', 'copper', 'bricks', 'clay', 'tools']) t.goods[g] = Math.max(t.goods[g] || 0, 1e9); // paused, so the yard's cap does not trim them before the tap
        CG.play.close(); CG.play.openSpot(2); await wait(200);
        const opts = [...document.querySelectorAll('#card .option')].map(o => o.querySelector('b').textContent);
        const go = document.querySelector('#card [data-path="a"]'); if (go) { go.click(); await wait(100); const again = document.querySelector('#card [data-path="a"]'); if (again) again.click(); await wait(200); }
        const tw = t.towers.find(x => x.spot === 2), took = tw && tw.fork, name = (document.querySelector('#card .namecol .lv') || {}).textContent; // the finish under the tower's own name (clarity fix 8ac)
        // on a short landscape screen both Choose buttons show without scrolling (review of 2026.11.21-8, fork-land)
        CG.play.close(); t.towers = t.towers.filter(x => x.spot !== 2).concat([{ spot: 2, kind, level: 19, path: 'a', fork: null, cd: 0, spent: 0, pulses: 0 }]); CG.play.openSpot(2); await settle();
        const c2 = document.querySelector('#card'), r2 = c2 && c2.getBoundingClientRect(), hidden = [...document.querySelectorAll('#card .option .btn')].filter(b => { const r = b.getBoundingClientRect(); return r.bottom > r2.bottom + 1 || r.top < r2.top - 1 || r.bottom > innerHeight; }).length;
        // each side's name on one line, clear of its Choose button (clarity fix 8b: "Rocket / Battery" wrapped in landscape)
        const wraps = [...document.querySelectorAll('#card .option')].filter(o => { const b = o.querySelector('b'), go = o.querySelector('.btn'), rg = document.createRange(); rg.selectNodeContents(b); const lines = new Set([...rg.getClientRects()].filter(r => r.width > 0).map(r => Math.round(r.top))).size, br = rg.getBoundingClientRect(), gr = go.getBoundingClientRect(); return lines > 1 || br.right > o.getBoundingClientRect().right - 2 || (br.right > gr.left && br.bottom > gr.top && br.top < gr.bottom); }).map(o => o.querySelector('b').textContent);
        // short of every good: one line for the buy under the Choose buttons, in view, and the buttons stay in view too
        // (review of 2026.11.24-2: gray buttons with no reason in view; one line, not one a good, since clarity fix 8be item 2:
        // the red have in the price names each good)
        const D = await import(new URL('src/core/defense.js', location.href).href), needs = Object.keys(D.towerCost(t, kind, 19).goods).filter(g => D.towerCost(t, kind, 19).goods[g] > 0);
        for (const g of Object.keys(t.goods)) t.goods[g] = 0;
        CG.play.close(); t.towers = t.towers.filter(x => x.spot !== 2).concat([{ spot: 2, kind, level: 19, path: 'a', fork: null, cd: 0, spent: 0, pulses: 0 }]); CG.play.openSpot(2); await settle();
        const c3 = document.querySelector('#card'), r3 = c3.getBoundingClientRect(), inView = el => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top >= r3.top - 1 && r.bottom <= Math.min(r3.bottom, innerHeight) + 1; };
        // a kind with no goods price in this town (the Tesla Coil here in the Gulch, 2026.12.03-2) has no good to be short of,
        // so this step has nothing to judge and the coins keep its buttons on
        const notes = [...c3.querySelectorAll('.pathnotes > p')].filter(inView).length, gray = [...c3.querySelectorAll('.option .btn')], shortOk = !needs.length || (notes === 1 && gray.every(b => b.disabled && inView(b)));
        // the short line sits under the price, above both sides, at every size (Words theme 2 part 1b, 8bi item 4: on a phone
        // it was the card's last line, half under its scroll edge)
        const pn = c3.querySelector('.pathnotes > p'), op = c3.querySelector('.pathbar > .option'), noteFirst = !pn || !op || pn.getBoundingClientRect().bottom <= op.getBoundingClientRect().top + 1;
        CG.play.close(); t.towers = JSON.parse(keep); const was = JSON.parse(goods); for (const g of Object.keys(t.goods)) t.goods[g] = was[g] || 0; t.coins = coins; CG.town.pause('smoke', false);
        return { opts, took, name, hidden, wraps, notes, needs: needs.length, shortOk, noteFirst };
      }, kind);
      if (fork.opts.join() !== want || fork.took !== 'a' || !String(fork.name).endsWith(' ' + took) || fork.hidden || fork.wraps.length || !fork.shortOk || !fork.noteFirst) bad.push('the level-20 fork card (' + kind + '): ' + JSON.stringify(fork));
      }
      // nothing half under a tower card's price bar (reviews of 2026.11.21-7 to -9): Sell is in the head and whole, and
      // every stat row sits above the pinned bar, on level-20 cards short of goods (the tallest) and a plain one
      const under = await page.evaluate(async () => {
        const t = CG.game.town, keep = JSON.stringify(t.towers), goods = JSON.stringify(t.goods), wait = ms => new Promise(r => setTimeout(r, ms)), out = [];
        CG.town.pause('smoke', true);
        for (const [kind, level, fork] of [['cannon', 20, 'b'], ['cannon', 20, 'a'], ['still', 20, 'a'], ['crossbow', 20, 'b'], ['frost', 20, 'b'], ['mortar', 20, 'a'], ['mortar', 20, 'b'], ['crossbow', 3, null]]) {
          t.towers = t.towers.filter(x => x.spot !== 2).concat([{ spot: 2, kind, level, path: level >= 5 ? 'a' : null, fork, cd: 0, spent: 5000, pulses: 0 }]);
          for (const g of Object.keys(t.goods)) t.goods[g] = 0;
          CG.play.close(); CG.play.openSpot(2); await wait(250);
          const card = document.getElementById('card'), bar = card.querySelector(':scope > .buybar:not(.pathbar)'); card.scrollTop = 0; await wait(50);
          if (!bar) { out.push(kind + level + ': no price bar'); continue; }
          const b = bar.getBoundingClientRect(), sell = document.getElementById('sellTowerHead'), sr = sell && sell.getBoundingClientRect();
          if (!sr || !sr.width || sr.bottom > b.top || sr.top < card.getBoundingClientRect().top - 1) out.push(kind + level + ': Sell not whole in the head');
          for (const e of card.querySelectorAll('.statrow, .statline')) { const r = e.getBoundingClientRect(); if (r.height && r.bottom > b.top + 1) out.push(kind + level + ': "' + e.textContent.slice(0, 24) + '" under the price bar'); }
          for (const e of card.querySelectorAll(':scope > p')) { const r = e.getBoundingClientRect(); if (r.height && r.top < b.top - 1 && r.bottom > b.top + 1) out.push(kind + level + ': "' + e.textContent.slice(0, 24) + '" half under the price bar'); }
        }
        CG.play.close(); t.towers = JSON.parse(keep); const was = JSON.parse(goods); for (const g of Object.keys(t.goods)) t.goods[g] = was[g] || 0; CG.town.pause('smoke', false);
        return out;
      });
      bad.push(...under);
      // beside a side or low card the selected tower stays in view with at least half its ring on screen and clear of the
      // card: a Mortar's level-5 path card and a level-19 Still's choice card, opened from the home view (clarity fix 8g:
      // in landscape the refit as the card opened undid the step back, and the Mortar's ring showed 4% of its circle)
      if (name !== 'phone') {
        const beside = await page.evaluate(async () => {
          const t = CG.game.town, B = t.def.board, keep = JSON.stringify(t.towers), flag = t.flags['open:mortar'], wait = ms => new Promise(r => setTimeout(r, ms)), out = [];
          CG.town.pause('smoke', true); t.flags['open:mortar'] = true;
          // a full goods strip, as a player has it by then: in landscape it takes the room beside the card (fresh-eyes read
          // of 2026.11.25-8: with seven goods the Still stayed under its card, and smoke had checked with two)
          const gk = JSON.stringify(t.goods); for (const g of ['timber', 'ore', 'copper', 'bricks', 'tools', 'planks', 'clay']) t.goods[g] = Math.max(t.goods[g] || 0, 30); await wait(300);
          t.towers = t.towers.filter(x => x.spot !== B.far && x.spot !== 2).concat([{ spot: B.far, kind: 'mortar', level: 4, path: null, fork: null, cd: 0, spent: 900, pulses: 0 }, { spot: 2, kind: 'still', level: 19, path: 'a', fork: null, cd: 0, spent: 5000, pulses: 0 }]);
          for (const s of [B.far, 2]) {
            CG.play.close(); CG.town.rig.reset(); await wait(500); CG.play.openSpot(s); await wait(1600);
            const c = document.getElementById('card').getBoundingClientRect(), p = CG.town.projectSpot(s), cv = document.getElementById('view'), W = cv.clientWidth, H = cv.clientHeight;
            const top = Math.max(...[...document.querySelectorAll('.hud .hudleft, .hud .hudright')].map(n => n.getBoundingClientRect().bottom));
            const free = q => q.x > 0 && q.x < W && q.y > top && q.y < H && !(q.x > c.left && q.x < c.right && q.y > c.top && q.y < c.bottom);
            const v = CG.town.view, V = v.cam.position.constructor, [x, z] = B.spots[s], rad = CG.town.selection.reach || 0;
            let ring = 0; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, q = new V(x + Math.cos(a) * rad, .05, z + Math.sin(a) * rad).project(v.cam); if (free({ x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H })) ring++; }
            // the Still keeps half its ring in view; a Mortar's ring (twice a tower's reach) cannot fit the 107 px a full goods strip
            // leaves beside a landscape card, so its bar is its point in view and a sixth of the ring (2 of 24 before 8g)
            if (!p || !free(p) || ring < (s === 2 ? 12 : 4)) out.push((s === 2 ? 'the Still' : 'the Mortar') + ' beside its card: ' + (p && free(p) ? 'in view' : 'under the card or off the screen') + ', ' + ring + ' of 24 ring points in view');
          }
          CG.play.close(); t.towers = JSON.parse(keep); t.goods = Object.assign(t.goods, JSON.parse(gk)); if (flag === undefined) delete t.flags['open:mortar']; else t.flags['open:mortar'] = flag; CG.town.pause('smoke', false); CG.town.rig.reset();
          return out;
        });
        bad.push(...beside);
      }
      // Call now is never locked (owner rule): with the whole wait still ahead it is lit and starts the wave, paying for the wait
      const callGate = await page.evaluate(async () => {
        const t = CG.game.town, ws = t.waves, keep = JSON.stringify(ws), bw = t.bestWave, b = document.getElementById('callWave');
        CG.town.pause('smoke', true); t.bestWave = Math.max(1, bw); Object.assign(ws, { phase: 'break', timer: 50, queue: [], foes: [] });
        await new Promise(r => setTimeout(r, 400));
        const open = !b.hidden && !b.disabled, c0 = t.coins; b.click();
        const went = ws.phase === 'wave', paid = t.coins > c0;
        Object.assign(t.waves, JSON.parse(keep)); t.bestWave = bw; CG.town.pause('smoke', false);
        return { open, went, paid };
      });
      if (!callGate.open || !callGate.went || !callGate.paid) bad.push('Call now was not open from the start of the wait: ' + JSON.stringify(callGate));
      // boss waves are gates (owner rule): a boss that gets through in the town in play shows the lost card, drops the
      // town back and holds its waves; Got it closes the card
      const gate = await page.evaluate(async () => {
        const m = await import(new URL('src/core/defense.js', location.href).href);
        const t = CG.game.town, keep = JSON.stringify(t.waves), w = t.wave, bw = t.bestWave, coins = t.coins, br = t.breaches;
        CG.town.pause('smoke', true); t.wave = 10; t.bestWave = 9; t.coins = 400; t.recent = 400;
        // the boss toast of the wave goes with the loss (clarity fix 8i: it stayed under the lost card)
        CG.game.bus.emit('wave:start', { town: t.id, wave: 10, boss: true }); await new Promise(r => setTimeout(r, 100));
        // showing or waiting its turn behind another toast (the first run read only the page and failed on a queued one)
        const ui = await import(new URL('src/ui/play.js', location.href).href);
        const coming = () => ui.toastsNow().some(s => /is coming/.test(s));
        const before = coming();
        m.fall(CG.game, t, 'boss'); await new Promise(r => setTimeout(r, 300));
        const c = document.getElementById('lostCard'), out = {
          card: !!c && c.getBoundingClientRect().width > 0, text: c ? c.textContent : '', back: t.wave === 8, held: !!t.waves.autoHold,
          resume: document.getElementById('holdWaves').textContent === 'Resume waves',
          toast: before && !coming(),
        };
        if (c) document.getElementById('lostOk').click();
        await new Promise(r => setTimeout(r, 100));
        out.closed = !document.getElementById('lostCard');
        Object.assign(t.waves, JSON.parse(keep), { hold: false, autoHold: false }); delete t.lost;
        Object.assign(t, { wave: w, bestWave: bw, coins, breaches: br }); CG.town.pause('smoke', false);
        return out;
      });
      if (!gate.card || !/got through\. That loses the wave, even with hits left\. You dropped back/.test(gate.text) || !gate.back || !gate.held || !gate.resume || !gate.closed || !gate.toast) bad.push('a boss that got through did not lose the wave with its card: ' + JSON.stringify(gate));
      // the tower reserve: the camp card says what it keeps and its switch turns it off and on; a short tower card
      // names the good, the amount and the building that makes it
      const reserve = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, out = {};
        CG.play.open('camp'); await wait(100);
        out.says = /Save timber for towers · On/.test(document.getElementById('card').textContent);
        document.getElementById('keepTowers').click(); await wait(50);
        out.off = !!t.reserveOff.timber && !t.keep.timber && /Off/.test(document.getElementById('keepTowers').textContent);
        document.getElementById('keepTowers').click(); await wait(50);
        out.on = !t.reserveOff.timber && t.keep.timber > 0;
        CG.town.pause('smoke', true); t.goods.timber = 0; CG.play.openSpot(3); await wait(400); // paused, so the camp makes none meanwhile
        const sh = document.querySelector('#card .short, #card .soon'), low = [...document.querySelectorAll('#card .costrow .need.low')].map(n => n.textContent);
        // a wait under 20 s has no line at all (clarity fix 8x), so the check reads the wait the card is built from
        const D = await import(new URL('src/core/defense.js', location.href).href), tw = D.towerAt(t, 3);
        const wt = D.shortfall(t, tw ? D.towerCost(t, tw.kind, tw.level) : D.towerCost(t, 'crossbow', 0)).find(s => s.good === 'timber');
        out.wait = 'wait ' + (wt ? wt.seconds : 'none');
        out.short = wt && wt.seconds !== null && wt.seconds < 20 ? !sh : !!sh && /Lumber Camp|Enough timber in about/.test(sh.textContent);
        // "Enough timber in about ..." is good news: plain ink, not red (#f07067)
        out.calm = !sh ? out.short : (/^Enough /.test(sh.textContent) === sh.classList.contains('soon')) && (!sh.classList.contains('soon') || !/240, 112, 103/.test(getComputedStyle(sh).color));
        out.haveNeed = low.some(x => /^\d+ timberhave 0$/.test(x)); // the price, then have under it, red when short (review of 2026.11.20-14)
        // coins too, kept up with the purse in place (review 2026-11-18): short shows red, enough shows plain
        // (the card is rebuilt when the coins cross the price, so the cell is looked up again each time)
        const cell = () => document.querySelector('#card .costrow .coinneed'), c0 = cell(), need = c0 ? +c0.dataset.need : 0, had = CG.game.shared.purse.coins;
        CG.game.shared.purse.coins = Math.max(0, need - 1); await wait(450);
        let cn = cell(); out.coinShort = !!cn && cn.classList.contains('low') && /^[\d.KM]+ coinshave [\d.KM]+$/.test(cn.textContent);
        CG.game.shared.purse.coins = need + 5; await wait(450);
        cn = cell(); out.coinOk = !!cn && !cn.classList.contains('low') && /^[\d.KM]+ coinshave [\d.KM]+$/.test(cn.textContent);
        CG.game.shared.purse.coins = had;
        CG.town.pause('smoke', false); CG.play.close();
        return out;
      });
      for (const [k, v] of Object.entries(reserve)) if (!v) bad.push('tower reserve: not ' + k);
      // the goods strip (owner rule): on screen with a count for each good, following the stock, and a tap opens Goods there
      const strip = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, s = document.getElementById('goodsStrip'), out = {};
        const selling = t.sell.timber; t.sell.timber = false; t.goods.timber = Math.ceil((t.keep || {}).timber || 0) + 37; await wait(450); // more than the towers keep, so its price rows show // held, so the count stays put while it is read
        const b = s && s.getBoundingClientRect(), chip = s && s.querySelector('[data-good="timber"]');
        out.shown = !!s && !s.hidden && b.width > 0 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
        out.counts = !!chip && Math.abs(+chip.querySelector('b').textContent - t.goods.timber) <= 4 && [...s.querySelectorAll('.goodchip b')].every(n => /^\d/.test(n.textContent));
        out.texts = s ? [...s.querySelectorAll('.goodchip')].map(n => n.dataset.good + '=' + n.querySelector('b').textContent).join(' ') + ' have ' + t.goods.timber : 'none';
        out.size = !!chip && chip.getBoundingClientRect().height >= 30;
        out.noScroll = document.documentElement.scrollWidth <= innerWidth;
        chip.click(); await wait(400);
        const f = document.querySelector('.sheet .goods .focus');
        out.opens = !!f && f.dataset.why === 'timber' && f.getAttribute('aria-expanded') === 'true' && !!f.querySelector('.explain, p.uses'); // opened with its price explained
        CG.play.sheets.close(); if (selling === undefined) delete t.sell.timber; else t.sell.timber = selling;
        return out;
      });
      // live numbers never change the size or place of anything (owner rule): grow every good, the coins, the coin rate,
      // the wave number and the countdown from one digit to millions, and every HUD cell must keep its box
      const still = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, ws = t.waves, out = { moved: [] }, { fmtLive } = await import('./src/ui/format.js');
        const keep = { goods: { ...t.goods }, sell: { ...t.sell }, coins: t.coins, wave: t.wave, ws: JSON.stringify(ws) };
        CG.town.pause('smoke', true);
        const cells = () => [...document.querySelectorAll('#goodsStrip .goodchip, .hud .coins, #wave, #waveBtn, #vaultBtn, #callWave, #pauseBtn, #holdWaves')];
        const boxes = () => cells().map(n => { const r = n.getBoundingClientRect(); return [n.id || n.dataset.good || n.className, Math.round(r.left * 2) / 2, Math.round(r.width * 2) / 2, Math.round(r.top * 2) / 2]; });
        const inc = document.querySelector('.hud .coins .inc'), winfo = document.querySelector('#wave .winfo');
        Object.assign(ws, { phase: 'break', timer: 30, queue: [], foes: [] });
        let first = null, painted = true;
        const steps = [[1, 1, 'in 0:09'], [9, 9, 'in 0:44'], [37, 10, 'On hold'], [99, 12, 'Fighting'], [999, 40, 'in 0:58'], [1000, 99, 'Fighting'],
          [4840, 99, 'in 0:01'], [9999, 9, 'in 0:30'], [56789, 10, 'On hold'], [99999, 100, 'in 9:59'], [100000, 1, 'in 0:44'], [999999, 50, 'in 1:07'], [1.25e6, 99, 'in 2:00'], [9.99e8, 10, 'in 0:03'],
          // past the Convention's offer (Evaluation 3 part 2): a skipper's purse at 38 h, the steam giant's health at wave
          // 230, and the widest suffixes, with waves in the hundreds
          [3.75e13, 215, 'Fighting'], [2.21e21, 230, 'in 0:58'], [9.99e26, 588, 'On hold'], [9.99e45, 777, 'in 0:30'], [9.99e57, 999, 'Fighting'], [4e70, 999, 'in 0:03']];
        for (const [n, w, info] of steps) {
          for (const g of Object.keys(t.goods)) { t.goods[g] = n; t.sell[g] = false; }
          t.coins = n * 10; t.wave = w;
          await wait(450); // the HUD repaints 5 times a second
          painted = painted && document.querySelector('#goodsStrip .goodchip b').textContent === fmtLive(n);
          for (const r of ['+0/s', '+8.1/s', '+999/s', '+99.9K/s', '+1.00M/s', '+9.9Qa/s', '+999Qd/s', '+999Od/s', '+999Vg/s', '+8e70/s']) {
            inc.textContent = r; winfo.textContent = info;
            // the cell holds its longest form whole (clarity fix 8y: "+4.86K/s" lost its s on a 400 px phone)
            const cb = document.querySelector('.hud .coins b');
            // the text's own width against the cell's, since scrollWidth rounds a cut of a pixel or two away
            const textW = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().width; };
            for (const n of [inc, cb]) if (textW(n) > n.getBoundingClientRect().width + .25) (out.cut ??= []).push(n.textContent);
            const b = boxes(); first ??= b;
            b.forEach((x, i) => { const f0 = first[i]; if (!f0 || f0[0] !== x[0] || f0[1] !== x[1] || f0[2] !== x[2] || f0[3] !== x[3]) out.moved.push(x[0] + ' at ' + n + '/' + w + '/' + r + ': ' + JSON.stringify(f0) + ' -> ' + JSON.stringify(x)); });
          }
        }
        out.painted = painted;
        // a wave on the road hides Call now in its place: the wave bar keeps its width (owner, 2026-11-19)
        const chip = () => Math.round(document.getElementById('wave').getBoundingClientRect().width);
        const w0 = chip(); Object.assign(ws, { phase: 'wave', queue: ['raider', 'raider'], foes: [], type: 'mixed', timer: 99, age: 0 }); await wait(450);
        out.chip = getComputedStyle(document.getElementById('callWave')).visibility === 'hidden' && document.querySelector('#wave .winfo').textContent === 'Fighting' && Math.abs(chip() - w0) <= 1 ? true : 'break ' + w0 + ' wave ' + chip();
        // the wave number opens the raiders card
        document.getElementById('waveBtn').click(); await wait(300);
        out.waveCard = !document.getElementById('sheet').hidden && document.getElementById('sheet').dataset.id === 'wave' && /^\d+ /.test(document.querySelector('#sheet .option.foe b')?.textContent || ''); // one kind on the road: its row carries the count (clarity fix 8e)
        // the card's title and the bar name one wave, also when the next wave starts with the card open (clarity fix 8i)
        t.wave += 1; await wait(400);
        out.waveSame = document.querySelector('#sheet h2').textContent === document.querySelector('#waveBtn b').textContent ? true : document.querySelector('#sheet h2').textContent + ' beside ' + document.querySelector('#waveBtn b').textContent;
        CG.play.sheets.close();
        Object.assign(t.goods, keep.goods); t.sell = keep.sell; t.coins = keep.coins; t.wave = keep.wave; Object.assign(t.waves, JSON.parse(keep.ws));
        CG.town.pause('smoke', false); await wait(300);
        out.moved = out.moved.slice(0, 4);
        return out;
      });
      if (!still.painted) bad.push('live numbers: the HUD did not repaint the goods strip');
      if (still.chip !== true) bad.push('the wave chip changed width when a wave started: ' + still.chip);
      if (!still.waveCard) bad.push('the wave number did not open the raiders card');
      if (still.waveSame !== true) bad.push('the raiders card and the wave bar name different waves: ' + still.waveSame);
      for (const m of still.moved) bad.push('live numbers: a HUD cell moved or changed size: ' + m);
      if (still.cut) bad.push('live numbers: the coins cell cuts ' + [...new Set(still.cut)].join(', '));
      // every object opens with one tap (owner rule): a real click (browser hit testing, so a HUD box over the map counts)
      // on the middle of every pad and plot, in the home view, turned and zoomed in, must open that object's card. A
      // middle under a real button or off screen is skipped (the player moves the map), and the skips are counted.
      const taps = await tapEverything(page);
      for (const m of taps.miss.slice(0, 5)) bad.push('tap: ' + m);
      if (taps.tried < 20) bad.push('tap: only ' + taps.tried + ' objects could be tapped (' + taps.skipped + ' covered)');
      // time away counts when the app was only in the background (owner rule), unless the player pressed Pause
      const away = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), g = CG.game, t = g.town, out = {};
        const snap = () => ({ coins: t.lifetime, timber: t.made.timber || 0, sold: Object.values(g.shared.market.sold).reduce((a, b) => a + b, 0), steps: g.stats.steps, price: JSON.stringify(g.shared.market.rate) });
        CG.town.pause('player', true); CG.away.hide(); CG.away.since(Date.now() - 600e3);
        let a = snap(); CG.away.show(); let b = snap();
        out.pauseKept = b.steps === a.steps && b.coins === a.coins;
        CG.town.pause('player', false); await wait(100);
        CG.away.hide(); CG.away.since(Date.now() - 600e3);
        a = snap(); const r = CG.away.show(); b = snap();
        out.caughtUp = !!r && r.seconds >= 599 && b.steps - a.steps >= 600 * 4 * .9;
        out.coins = b.coins > a.coins;
        out.goods = b.timber > a.timber;
        out.market = b.sold > a.sold && b.price !== a.price;
        // it goes to the front of the toast line: look for it for up to 6 s
        const re = /^Welcome back\. While you were away, your towns earned [\d.,KM]+ coins and sold [\d.,KM]+ goods\.$/; let seen = [];
        for (let i = 0; i < 30 && !seen.some(x => re.test(x)); i++) { await wait(200); seen = [...document.querySelectorAll('.toast')].map(n => n.textContent); }
        out.toast = seen.some(x => re.test(x));
        return out;
      });
      for (const [k, v] of Object.entries(away)) if (!v) bad.push('time in the background: not ' + k);
      for (const [k, v] of Object.entries(strip)) if (!v) bad.push('goods strip: not ' + k + (k === 'counts' ? ' (' + strip.texts + ')' : ''));
      // a foreman: the camp card offers one at level 10, hiring it makes the camp buy levels by itself, and its switch stops that
      const boss = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, out = {};
        t.buildings.camp = 9; CG.play.open('camp'); await wait(100);
        out.notYet = !document.getElementById('hireForeman');
        t.buildings.camp = 10; t.coins = 1e5; CG.play.open('camp'); await wait(100);
        const h = document.getElementById('hireForeman'); out.offered = !!h && !h.disabled; h.click(); await wait(400);
        out.hired = t.foremen.camp === true && t.level('camp') > 10;
        document.getElementById('foremanSwitch').click(); await wait(50);
        const L = t.level('camp'); await wait(500);
        out.off = t.foremen.camp === false && t.level('camp') === L && /Off/.test(document.getElementById('foremanSwitch').textContent);
        // working again on a flooded good nobody is short of: the card says it waits
        document.getElementById('foremanSwitch').click(); CG.game.shared.market.rate.timber = 1e5; t.goods.timber = 1e6; const L2 = t.level('camp'); await wait(500);
        out.waits = /Foreman paused while the timber price is down/.test(document.getElementById('card').textContent) && t.level('camp') === L2;
        t.goods.timber = 50;
        CG.play.close();
        return out;
      });
      for (const [k, v] of Object.entries(boss)) if (!v) bad.push('Foreman: not ' + k);
      // Pause stops the whole game and Resume starts it again; Hold waves keeps the next wave back until released
      const ctl = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, out = {};
        document.getElementById('pauseBtn').click(); const t0 = t.t; await wait(900);
        out.paused = t.t === t0 && !document.getElementById('pausedBanner').hidden;
        document.getElementById('pauseBtn').click(); await wait(900);
        out.resumed = t.t > t0 && document.getElementById('pausedBanner').hidden;
        Object.assign(t.waves, { phase: 'break', timer: .5, queue: [], foes: [], hold: false, autoHold: false }); // time away above may have held them
        document.getElementById('holdWaves').click(); await wait(1500);
        out.held = t.waves.phase === 'break' && document.getElementById('holdWaves').textContent === 'Resume waves';
        document.getElementById('holdWaves').click(); await wait(900);
        out.released = t.waves.phase === 'wave';
        return out;
      });
      for (const [k, v] of Object.entries(ctl)) if (!v) bad.push('Pause and Hold waves: not ' + k);
      await page.evaluate(() => CG.play.openSpot(4)); await sleep(350);
      bad.push(...(await check(page)).map(b => 'spot card: ' + b));
      // on a desktop a tower's card does not scroll while it fits under the top bar: a level 19 Frost Lens (its upgrade
      // choice is the longest tower card), and the tower stays in view beside it (clarity fix 8c: it scrolled under 130 px
      // of empty map; seen red there)
      if (name === 'desk') {
        const tc = await page.evaluate(async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, D = await import('./src/core/defense.js');
          t.coins = Math.max(t.coins, 1e7); for (const g of ['timber', 'ore', 'copper', 'bricks', 'tools', 'planks', 'clay']) t.goods[g] = Math.max(t.goods[g] || 0, 5000);
          const sp = t.def.board.spots.findIndex((_, i) => D.buildTower(CG.game, t, i, 'frost'));
          const tw = t.towers.find(x => x.spot === sp); if (tw) tw.level = 19;
          CG.play.openSpot(sp); await wait(900);
          const c = document.getElementById('card'), top = document.querySelector('.hud .hudleft').getBoundingClientRect().bottom, room = innerHeight - top - 10 - document.getElementById('goodsStrip').getBoundingClientRect().height;
          const [sx, sz] = t.def.board.spots[Math.max(0, sp)], p = CG.town.projectPoint(sx, .3, sz), r = c.getBoundingClientRect();
          const under = !!p && p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
          const out = { tower: !!tw, scroll: c.scrollHeight - c.clientHeight, fits: c.scrollHeight < room, under };
          CG.play.close(); if (tw) t.towers.splice(t.towers.indexOf(tw), 1); return out;
        });
        if (!tc.tower || (tc.fits && tc.scroll > 1) || tc.under) bad.push('desktop tower card: ' + JSON.stringify(tc));
      }
      // effects: cannon blasts and poison clouds fade and go back to the pool (none are left lying on the road).
      // Effect meshes are the only meshes placed straight in the battle group; once quiet, none may still show.
      const fx = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, b = CG.town.battle;
        const effects = () => b.group.children.filter(o => o.isMesh);
        t.coins = 1e6; Object.assign(t.goods, { ore: 200, copper: 200, bricks: 200, tools: 200, planks: 200, clay: 200 }); t.sell = { ore: false, copper: false, bricks: false, tools: false, planks: false, clay: false };
        for (const [s, k] of [[0, 'cannon'], [1, 'still'], [8, 'cannon']]) { CG.play.openSpot(s); document.querySelector('#card .build[data-kind="' + k + '"]').click(); }
        CG.play.close();
        Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] }); await wait(9000); // a wave rides past them
        const made = effects().length;
        Object.assign(t.waves, { phase: 'break', timer: 99, hold: true, queue: [], foes: [] }); await wait(2000); // quiet for 2 s
        const showing = effects().filter(o => o.visible).length;
        t.waves.hold = false;
        return { made, showing };
      });
      if (!fx.made) bad.push('no cannon or still shots to check');
      if (fx.showing) bad.push(fx.showing + ' blasts or clouds still showing 2 s after the shooting stopped');
      // the towers just built: their bases draw as one merged mesh, the open tower's on its own (part 3b)
      bad.push(...(await towerCheck(page)).map(x => 'merged tower bases: ' + x));
      // the selected thing is highlighted on the board while its card is open, and only then
      const sel = await page.evaluate(async () => {
        const g = CG.town.selection.group; CG.play.openSpot(4); await new Promise(r => setTimeout(r, 100));
        const open = g.visible; CG.play.close(); await new Promise(r => setTimeout(r, 100));
        const closed = !g.visible; CG.play.open('camp'); await new Promise(r => setTimeout(r, 100));
        const plot = g.visible && CG.town.selection.square.visible; CG.play.close();
        return open && closed && plot;
      });
      if (!sel) bad.push('the selection highlight did not follow the card');
      // framing: at home every stone pad is at least 30 px across; with its card open, a selected tower (and a far
      // mortar pit) sits on screen, below the top bar and clear of the card; closing the card slides the camera back
      const frame = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), rig = CG.town.rig, t = CG.game.town, B = t.def.board, out = { pad: 0, bad: [] };
        rig.reset(); await wait(1500); out.pad = Math.round(rig.padPx());
        const coins = t.coins, timber = t.goods.timber; t.coins = 1e5; t.goods.timber = 500;
        const spot = 11; if (!t.towers.some(x => x.spot === spot)) { CG.play.openSpot(spot); const b = document.querySelector('#card .build[data-kind="crossbow"]'); if (b) b.click(); }
        CG.play.close(); t.coins = coins; t.goods.timber = timber; rig.reset(); await wait(1200);
        const home = { x: rig.c.x, z: rig.c.z };
        for (const s of [spot, B.far + 3]) {
          CG.play.openSpot(s); await wait(1600);
          const [x, z] = B.spots[s], p = CG.town.projectPoint(x, .3, z), c = document.getElementById('card').getBoundingClientRect();
          const under = p && p.x > c.left && p.x < c.right && p.y > c.top && p.y < c.bottom;
          const off = !p || p.x < 0 || p.x > innerWidth || p.y < rig.view.top || p.y > innerHeight;
          if (under || off) out.bad.push('spot ' + s + (under ? ' under its card' : ' off screen') + ' at ' + (p ? Math.round(p.x) + ',' + Math.round(p.y) : '-'));
          CG.play.close(); await wait(1600);
          const back = Math.hypot(rig.c.x - home.x, rig.c.z - home.z);
          if (back > .15) out.bad.push('the camera did not slide back after spot ' + s + ' (' + back.toFixed(2) + ' away)');
        }
        return out;
      });
      if (!(frame.pad >= 30)) bad.push('a stone pad is ' + frame.pad + ' px across at home (needs 30)');
      bad.push(...frame.bad);
      // the camera moves the map under the fingers: after a pan, a twist-and-pinch, a wheel zoom and a Shift-drag turn,
      // the ground that was grabbed is back under the fingers (within 4 px)
      const cam = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view'), rig = CG.town.rig, W = innerWidth, H = innerHeight;
        const ev = (type, id, x, y, o = {}) => cv.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: x, clientY: y, bubbles: true, isPrimary: id === 1, pointerType: 'touch', ...o }));
        const off = (g, x, y) => { const p = CG.town.projectPoint(g.x, 0, g.z); return p ? Math.hypot(p.x - x, p.y - y) : 999; };
        const out = {}; rig.reset(); await wait(1500);
        // pan
        let a = [W * .45, H * .55], A = rig.ground(...a);
        ev('pointerdown', 1, ...a); for (let i = 1; i <= 6; i++) { ev('pointermove', 1, a[0] + i * 10, a[1] + i * 8); await wait(16); }
        await wait(50); out.pan = off(A, a[0] + 60, a[1] + 48); ev('pointerup', 1, a[0] + 60, a[1] + 48); await wait(400);
        // twist and pinch: two fingers turn a quarter of the way round and spread apart
        a = [W * .38, H * .5]; let b = [W * .62, H * .5]; A = rig.ground(...a); const B = rig.ground(...b);
        ev('pointerdown', 1, ...a); ev('pointerdown', 2, ...b);
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], r0 = (b[0] - a[0]) / 2; let ea, eb;
        for (let i = 1; i <= 8; i++) {
          const ang = i / 8 * .7, r = r0 * (1 + i / 8 * .35);
          ea = [m[0] - Math.cos(ang) * r, m[1] - Math.sin(ang) * r]; eb = [m[0] + Math.cos(ang) * r, m[1] + Math.sin(ang) * r];
          ev('pointermove', 1, ...ea); ev('pointermove', 2, ...eb); await wait(16);
        }
        await wait(50); out.twistA = off(A, ...ea); out.twistB = off(B, ...eb); out.turned = Math.abs(rig.c.yaw - rig.home.yaw) > .3;
        ev('pointerup', 2, ...eb); ev('pointerup', 1, ...ea); await wait(400);
        // wheel zoom toward the pointer
        a = [W * .3, H * .4]; A = rig.ground(...a); const d0 = rig.c.dist;
        cv.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: a[0], clientY: a[1], bubbles: true, cancelable: true }));
        await wait(50); out.wheel = off(A, ...a); out.zoomed = rig.c.dist < d0;
        // Shift-drag turns the map around the point under the pointer, and dragging right moves what is above it right
        a = [W * .5, H * .55]; A = rig.ground(...a); const N = rig.ground(a[0], a[1] - H * .12), n0 = CG.town.projectPoint(N.x, 0, N.z);
        ev('pointerdown', 1, ...a, { shiftKey: true, pointerType: 'mouse' });
        for (let i = 1; i <= 6; i++) { ev('pointermove', 1, a[0] + i * 12, a[1], { shiftKey: true, pointerType: 'mouse' }); await wait(16); }
        await wait(50); out.turnPivot = off(A, ...a); const n1 = CG.town.projectPoint(N.x, 0, N.z); out.turnRight = n1.x > n0.x + 5;
        ev('pointerup', 1, a[0] + 72, a[1], { pointerType: 'mouse' });
        rig.reset(); await wait(1200);
        return out;
      });
      for (const k of ['pan', 'twistA', 'twistB', 'wheel', 'turnPivot']) if (!(cam[k] <= 4)) bad.push('camera: ' + k + ' off by ' + Math.round(cam[k]) + ' px');
      for (const k of ['turned', 'zoomed', 'turnRight']) if (!cam[k]) bad.push('camera: not ' + k);
      // mortar pits: a closed pit's card says what it is for; once open, a Mortar is built there through the card,
      // fires a shell, and its selection shows the dead zone
      const mortar = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, pit = t.def.board.far, out = {};
        delete t.flags['open:mortar']; CG.play.openSpot(pit); await wait(100);
        out.closedText = /build a Mortar here at wave|build it at wave/.test(document.getElementById('card').textContent) && !document.querySelector('#card .build');
        t.flags['open:mortar'] = true; t.coins = 1e6; Object.assign(t.goods, { copper: 500, bricks: 500 }); CG.play.close(); CG.play.openSpot(pit); await wait(100);
        const kinds = [...document.querySelectorAll('#card .build')].map(b => b.dataset.kind);
        out.onlyMortar = kinds.length === 1 && kinds[0] === 'mortar';
        document.querySelector('#card .build[data-kind="mortar"]').click();
        out.built = t.towers.some(x => x.spot === pit && x.kind === 'mortar');
        await wait(150); const S = CG.town.selection; out.deadZone = S.dead.visible && S.inner.visible && S.range.visible;
        CG.play.close();
        Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] });
        const ev = []; const off = CG.game.bus.on('land', e => ev.push(e));
        for (let i = 0; i < 100 && !ev.length; i++) await wait(200);
        off(); out.landed = ev.length > 0;
        return out;
      });
      for (const [k, v] of Object.entries(mortar)) if (!v) bad.push('Mortar: not ' + k);
      // buttons that come out when useful (src/core/reveal.js): Pause, Hold waves and Menu always; Goods with a second
      // good, carrying a dot until the list is opened; toasts one at a time, never the same line twice
      const reveal = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), g = CG.game, t = g.town, btn = document.getElementById('goodsBtn'), out = {};
        const seen = g.shared.seen || (g.shared.seen = {}), was = seen.goods, kept = { ...t.buildings };
        delete seen.goods; t.buildings = { camp: Math.max(1, kept.camp || 0) }; await wait(500);
        out.always = ['pauseBtn', 'holdWaves', 'menuBtn'].every(id => document.getElementById(id).offsetParent !== null);
        out.hiddenFirst = btn.hidden;
        for (const k of Object.keys(t.flags)) if (k.startsWith('listed:')) delete t.flags[k];
        t.buildings.saw = 1; await wait(500);
        out.shows = !btn.hidden && btn.offsetParent !== null && btn.classList.contains('dot');
        btn.click(); await wait(300); out.dotGone = !btn.classList.contains('dot');
        document.getElementById('sheetClose').click();
        t.buildings = kept; if (was) seen.goods = was;
        const { toast } = await import(new URL('src/ui/play.js', location.href));
        for (const n of [1, 2, 3]) toast('Smoke line', 800);
        toast('Smoke line two', 800); await wait(100);
        out.oneAtATime = document.querySelectorAll('.toast').length === 1;
        await wait(1800); out.queued = /Smoke line two/.test(document.querySelector('.toast')?.textContent || '');
        return out;
      });
      for (const [k, v] of Object.entries(reveal)) if (!v) bad.push('buttons and toasts: not ' + k);
      // a toast never covers the top bar (Pause, the wave row, the coins) or an open sheet: with no room it waits until the
      // sheet closes (review of 2026.11.19-5: a toast over Pause on the Perks sheet)
      for (const open of ['openPerks', 'openMenu', 'openGoods']) { // every side button shows whole or not at all under a sheet
        await page.evaluate(o => { CG.play[o](); }, open); await sleep(700);
        bad.push(...(await uncovered(page)).map(b => open + ': ' + b));
        bad.push(...(await check(page)).filter(b => b.startsWith('broken text')).map(b => open + ': ' + b));
        await page.evaluate(() => document.getElementById('sheetClose').click()); await sleep(200);
      }
      const overSheet = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), { toast } = await import(new URL('src/ui/play.js', location.href));
        for (let i = 0; i < 40 && document.querySelector('.toast'); i++) await wait(100); // the lines before it go first
        CG.play.openPerks(); await wait(300);
        toast('Smoke sheet line.', 1200);
        let t = null; for (let i = 0; i < 20 && !t; i++) { await wait(100); t = [...document.querySelectorAll('.toast')].find(n => n.textContent === 'Smoke sheet line.'); }
        if (!t) return 'no toast';
        const hit = (a, r) => a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top;
        const covers = t.classList.contains('wait') ? [] : [...document.querySelectorAll('.hud .hudleft, .hud .hudright, .sheet, #pauseBtn, #holdWaves, #goodsStrip')].filter(n => { const r = n.getBoundingClientRect(); return r.width && hit(t.getBoundingClientRect(), r); }).map(n => n.id || n.className);
        const waited = t.classList.contains('wait');
        document.getElementById('sheetClose').click(); await wait(600);
        if (covers.length) return 'covers ' + covers.join(', ');
        if (waited && (!t.isConnected || t.classList.contains('wait'))) return 'did not show once the sheet closed';
        return '';
      });
      if (overSheet) bad.push('a toast over the Perks sheet: ' + overSheet);
      // a toast in the town covers no building's level tag: the tags under it hide until it goes (review of 2026.11.19-6)
      const onTag = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), { toast } = await import(new URL('src/ui/play.js', location.href));
        for (let i = 0; i < 40 && document.querySelector('.toast'); i++) await wait(100);
        toast('Smoke tag line.', 1500); await wait(500);
        const t = [...document.querySelectorAll('.toast')].find(n => n.textContent === 'Smoke tag line.'); if (!t) return 'no toast';
        if (t.classList.contains('wait')) return '';
        const a = t.getBoundingClientRect();
        const under = [...document.querySelectorAll('.tags .tag')].filter(n => { const r = n.getBoundingClientRect(); return r.width && !n.hidden && getComputedStyle(n).visibility !== 'hidden' && a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top; }).map(n => n.textContent);
        await wait(2400);
        const left = document.querySelectorAll('.tag.undertoast').length;
        return (under.length ? 'covers ' + under.join(', ') : '') + (left ? ' tags stay hidden after it' : '');
      });
      if (onTag) bad.push('a toast over level tags: ' + onTag);
      // the side buttons: Goods and Menu open their sheets, Graphics changes the drawing tier and is kept
      await page.evaluate(() => document.getElementById('goodsBtn').click()); await sleep(350);
      bad.push(...(await check(page)).map(b => 'goods sheet: ' + b));
      // Sell spare opens the four sell modes under its row; each pick sets the mode and closes them (Market depth, part 1)
      const goods = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, out = {};
        const b = document.querySelector('#sheet .option button[data-good="timber"]'), pick = document.querySelector('#sheet .sellpick[data-good="timber"]');
        if (!b || !pick || document.getElementById('sheet').hidden) return { found: false };
        const was = t.sell.timber;
        // its price rows open first, as when a good is opened from the strip: the modes are picked with its price in view
        // (Words theme 2 part 1b, 8ax item 2: the price was only in the open rows, which a landscape picker hides)
        { const tw = document.querySelector('#sheet [data-why="timber"]'); if (tw) { tw.click(); await wait(150); } }
        for (const [mode, want] of [['skip', 'skip'], ['boom', 'boom'], ['off', false], ['always', undefined]]) {
          b.click(); await wait(80);
          const btns = [...pick.querySelectorAll('[data-mode]')], sheet = document.getElementById('sheet').getBoundingClientRect();
          out.opens = (out.opens ?? true) && !pick.hidden && btns.length === 4;
          // the picker ends above the sheet's 30 px foot fade wherever the sheet has room for it (clarity fix 8aa: Off sat
          // under the fade with the list snapped back to its good's row)
          // (the fade shows only while more lies below: a picker at the list's end needs only to sit inside the sheet)
          if (mode === 'skip') { await wait(200); { const dr = document.querySelector('#sheet .good.picked .depthrow'); const gw = document.querySelector('#sheet .good.picked .gwhy'); out.priceInPicker = !!dr && dr.getClientRects().length > 0 && dr.getBoundingClientRect().height > 0 && /[a-z0-9]/i.test(dr.textContent); out.priceOnce = !!gw && gw.children.length === 0; } const sbe = document.querySelector('#sheet .sheetbody'), body = sbe.getBoundingClientRect(), pr = pick.getBoundingClientRect(); out.pickWhole = pr.height + 40 > body.height || pr.bottom <= body.bottom - (sbe.classList.contains('more') ? 28 : 0); if (!out.pickWhole) { delete out.pickWhole; out['pickWhole (picker ' + Math.round(pr.top) + '-' + Math.round(pr.bottom) + ', sheet ' + Math.round(body.top) + '-' + Math.round(body.bottom) + ', scroll ' + Math.round(document.querySelector('#sheet .sheetbody').scrollTop) + ')'] = false; } }
          out.fits = (out.fits ?? true) && btns.every(x => { const r = x.getBoundingClientRect(); return r.height >= 30 && r.left >= sheet.left - 1 && r.right <= sheet.right + 1 && x.scrollWidth <= x.clientWidth + 1; });
          btns.find(x => x.dataset.mode === mode).click(); await wait(80);
          // every mode by its picture, and every row of the picker is one line beside its picture (clarity fix 8h: Always
          // and Off had a name and a line while the other two had one line)
          const pic = b.querySelector('.modepic');
          out[mode] = t.sell.timber === want && pick.hidden && !!pic && pic.dataset.key === mode && /\S/.test(pic.getAttribute('aria-label') || '');
          out.offWord = (out.offWord ?? true) && (mode !== 'off' || / Off$/.test(b.textContent)); // Off says so beside its picture (read of 2026.11.25-8)
          // and since 8o every row also leads with the word its switch shows, so a row matches its switch
          out.oneLine = (out.oneLine ?? true) && btns.every(x => x.querySelectorAll('.modeline').length === 1 && x.querySelectorAll('.modeword').length === 1);
          out.sameWord = (out.sameWord ?? true) && b.textContent.trim().endsWith(btns.find(x => x.dataset.mode === mode).querySelector('.modeword').textContent);
          out.noNames = (out.noNames ?? true) && !/Skip busts|Booms only/.test(pick.textContent + b.textContent);
        }
        if (was === undefined) delete t.sell.timber; else t.sell.timber = was;
        // a boom on timber: the strip chip gets its arrow and keeps its box
        const m = CG.game.shared.market, keep = { boom: m.boom, event: m.event, wait: m.wait, rate: m.rate.timber };
        m.rate.timber = 0; // an unsold good, so the boom moves the price up (clarity fix 8k: the line follows the price now)
        // some spare to sell, so the open row shows its price rows and not the none-to-sell note (clarity fix 8r)
        const tWas = t.goods.timber, sWas = t.sell.timber; t.goods.timber = Math.ceil((t.keep || {}).timber || 0) + 60; t.sell.timber = false; // Sell spare off (false), so none of it sells meanwhile
        const chip = document.querySelector('#goodsStrip .goodchip[data-good="timber"]'), box = c => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width), Math.round(r.top), Math.round(r.height)].join(); };
        const b0 = chip && box(chip);
        m.boom = { good: 'timber', f: 1.6, left: 75 }; m.event = { timber: 1.6 }; m.wait = 200; await wait(450);
        // no arrow beside the good's name since clarity fix 8ap: the price row says which way, once
        const named = () => [...document.querySelectorAll('#sheet [data-why="timber"] .gnamerow > :not(b)')].some(n => n.getClientRects().length > 0);
        out.chip = !!chip && chip.classList.contains('boom') && box(chip) === b0 && getComputedStyle(chip, '::after').borderBottomWidth === '7px' && getComputedStyle(chip).outlineStyle === 'solid';
        // the row: an arrow up and the time left, a picture, not the word Boom (review of 2026.11.23-6)
        // since clarity fix 8r no line of words sits under the price: the arrow (its label says it) and, open, the demand
        // row with its own time left
        const rowEl = document.querySelector('#sheet [data-why="timber"]');
        const openedRow = !!rowEl && rowEl.getAttribute('aria-expanded') !== 'true';
        if (openedRow) { rowEl.click(); await wait(300); }
        // and its causes, folded behind Pays now since clarity fix 8x
        const pr = rowEl && rowEl.querySelector('.paysrow');
        if (pr && pr.getAttribute('aria-expanded') !== 'true') { pr.click(); await wait(300); }
        const rowsText = () => (rowEl && rowEl.textContent) || '';
        out.row = !named() && !!rowEl.querySelector('.paysrow .arrows.up') && /Demand high \d:\d\d\sleft/.test(rowsText()) && !/Boom/.test(rowsText());
        m.boom = { good: 'timber', f: .6, left: 30 }; m.event = { timber: .6 }; await wait(450);
        out.bust = !!chip && chip.classList.contains('bust') && box(chip) === b0 && !named() && !!rowEl.querySelector('.paysrow .arrows.down') && /Demand low 0:\d\d\sleft/.test(rowsText());
        // a boom over a good sold low: the line says the price is still down, and the arrow points down (clarity fix 8k)
        m.boom = { good: 'timber', f: 1.6, left: 70 }; m.event = { timber: 1.6 }; m.rate.timber = 1e6; await wait(450);
        out.stillDown = !!chip && chip.classList.contains('bust') && !chip.classList.contains('boom') && !named() && /Demand high \d:\d\d\sleft/.test(rowsText()) && !!rowEl.querySelector('.paysrow .arrows.down') && !/%/.test(rowsText()); // arrows, not percents (clarity fix 8aa)
        m.rate.timber = keep.rate || 0; delete keep.rate;
        Object.assign(m, keep); await wait(450);
        if (openedRow) { rowEl.click(); await wait(200); } // closed again, as the checks after this one find it
        t.goods.timber = tWas; if (sWas === undefined) delete t.sell.timber; else t.sell.timber = sWas;
        out.cleared = !!chip && !chip.classList.contains('boom') && !chip.classList.contains('bust') && !named();
        return out;
      });
      for (const [k, v] of Object.entries(goods)) if (!v) bad.push('the Goods sheet sell modes: not ' + k);
      // town orders (Market depth, part 2): the board on the Goods sheet, Take with one tap, Switch with two, each
      // row inside the sheet with no sideways scroll, and the time left in a fixed cell
      const ord = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, o = CG.game.shared.orders, out = {};
        const keep = { wait: o.wait, st: o.towns[t.id], seen: (CG.game.shared.seen || {}).orders };
        CG.game.shared.seen.orders = true; o.wait = 0;
        const offer = (id, rush) => ({ id, good: 'timber', need: 330, got: 0, coins: 396, minutes: 5.5, time: 660, left: 660, rush, age: 0 });
        const st = o.towns[t.id] = { rep: 24, offers: [offer(1, false), offer(2, true)], active: null, n: 3, wait: 999, filled: 0, missed: 0 };
        document.getElementById('sheetClose').click(); await wait(80); document.getElementById('goodsBtn').click(); await wait(400);
        const sheet = document.getElementById('sheet'), body = sheet.querySelector('.sheetbody'), sr = sheet.getBoundingClientRect();
        const inside = n => { const r = n.getBoundingClientRect(); return r.height >= 30 && r.left >= sr.left - 1 && r.right <= sr.right + 1; };
        out.board = !!document.getElementById('orders') && /^Reputation 24 of 100$/.test(document.querySelector('#orderRep b').textContent);
        // the sheet opens on the Orders heading and the reputation, not scrolled past them (2026.11.22-4 shots)
        const h = document.querySelector('#orders h3').getBoundingClientRect(), br = body.getBoundingClientRect(), pin = sheet.querySelector('.stockrow');
        out.headingShows = h.top >= (pin ? pin.getBoundingClientRect().bottom : br.top) - 1 && document.querySelector('#orderRep').getBoundingClientRect().bottom <= br.bottom + 1;
        const takes = [...sheet.querySelectorAll('button[data-order]')];
        out.offers = takes.length === 2 && takes.every(inside) && !!sheet.querySelector('#orders .lbl');
        out.noSideways = body.scrollWidth <= body.clientWidth + 1;
        takes[0].click(); await wait(400);
        out.took = !!st.active && st.active.id === 1 && !!document.getElementById('orderRun');
        const left = document.getElementById('orderLeft');
        out.left = !!left && /^\d+:\d\d left$/.test(left.textContent);
        const w0 = left && left.getBoundingClientRect().width; st.active.left = 9; await wait(400);
        out.fixed = !!left && left.isConnected && Math.abs(left.getBoundingClientRect().width - w0) < .5;
        const sw = sheet.querySelector('button[data-order="2"]');
        sw.click(); await wait(80); out.armed = st.active.id === 1 && /reputation/.test(sw.textContent);
        sw.click(); await wait(400); out.switched = !!st.active && st.active.id === 2 && st.rep === 9;
        document.getElementById('orderDrop').click(); await wait(60); document.getElementById('orderDrop').click(); await wait(400);
        out.gaveUp = !st.active && !document.getElementById('orderRun');
        o.wait = keep.wait; if (keep.st) o.towns[t.id] = keep.st; else delete o.towns[t.id];
        if (keep.seen) CG.game.shared.seen.orders = keep.seen; else delete CG.game.shared.seen.orders;
        document.getElementById('sheetClose').click(); await wait(80); document.getElementById('goodsBtn').click(); await wait(300);
        out.gone = !document.getElementById('orders');
        return out;
      });
      for (const [k, v] of Object.entries(ord)) if (!v) bad.push('the Goods sheet orders: not ' + k);
      // the sheet's counts read as the strip's in every frame (review of 2026.11.19-7: 46 copper ore beside the strip's 45)
      const goodsDiff = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), out = [];
        for (let k = 0; k < 12; k++) {
          await new Promise(r => requestAnimationFrame(r));
          for (const row of document.querySelectorAll('#sheet [data-why]')) {
            const g = row.dataset.why, chip = document.querySelector('#goodsStrip .goodchip[data-good="' + g + '"] b'), line = row.querySelector('span');
            if (!chip || !line) continue;
            const a = line.textContent.split(' in stock')[0], b = chip.textContent;
            if (a !== b) out.push(g + ' ' + a + ' / ' + b);
          }
          await wait(170);
        }
        return [...new Set(out)].slice(0, 4).join(', ');
      });
      if (goodsDiff) bad.push('the Goods sheet and the strip disagree: ' + goodsDiff);
      await page.evaluate(() => document.getElementById('menuBtn').click()); await sleep(350);
      bad.push(...(await check(page)).map(b => 'menu sheet: ' + b));
      const gfx = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), out = {};
        // the drawing buffer follows the view's pixel ratio (sharper models, 2026-11-22: med draws at 1.5 with FXAA)
        const V = CG.town.view, cv = V.canvas, want = Math.round(cv.clientWidth * Math.min(V.ratio, devicePixelRatio || 1) * (V.tier === 'low' ? .85 : 1));
        out.sharp = Math.abs(cv.width - want) <= 1 && (V.tier !== 'med' || V.ratio >= 1.5);
        document.querySelector('#sheet [data-q="low"]').click(); await wait(300);
        out.low = CG.town.view.tier === 'low' && JSON.parse(localStorage.getItem('cg-gfx')).auto === false;
        out.drawing = CG.town.frames > 0;
        document.querySelector('#sheet [data-q="auto"]').click(); await wait(100);
        out.auto = JSON.parse(localStorage.getItem('cg-gfx')).auto === true && CG.town.quality === 'auto';
        const r = document.getElementById('sheet').getBoundingClientRect();
        out.fits = r.top >= -1 && r.bottom <= innerHeight + 1;
        document.getElementById('sheetClose').click(); await wait(100);
        out.closed = document.getElementById('sheet').hidden;
        return out;
      });
      for (const [k, v] of Object.entries(gfx)) if (!v) bad.push('Menu and Graphics: not ' + k);
      // Sound: a tap starts the music, the Menu's Music and Sound sliders are kept under cg-audio, and the app in the
      // background suspends it all (src/audio/audio.js)
      await page.evaluate(() => document.getElementById('menuBtn').click()); await sleep(350);
      const snd = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, A = CG.audio;
        document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await wait(700);
        const st = A.state();
        out.started = st.ctx === 'running' && st.bars > 0 && ['town', 'wave', 'boss'].includes(st.mood);
        const m = document.getElementById('musicVol'), so = document.getElementById('soundVol');
        out.sliders = !!(m && so) && m.closest('.sec').querySelector('h3').textContent === 'Volume';
        const row = m && m.closest('.slider'), r = row && row.getBoundingClientRect();
        out.fits = !!r && r.left >= 0 && r.right <= innerWidth + .5 && r.height >= 30;
        const set = (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
        set(m, 0); set(so, 35);
        const kept = JSON.parse(localStorage.getItem('cg-audio') || '{}');
        out.kept = kept.music === 0 && Math.abs(kept.sound - .35) < 1e-9 && A.get('music') === 0;
        out.offLabel = m.parentElement.querySelector('.val').textContent === 'Off' && so.parentElement.querySelector('.val').textContent === '35%';
        const b0 = A.state().bars; await wait(900); out.musicOff = A.state().bars === b0;
        set(m, 50); set(so, 60); await wait(700);
        out.back = A.state().bars > b0;
        // the app goes to the background and comes back
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange')); await wait(300);
        out.hiddenQuiet = A.state().ctx === 'suspended';
        const b1 = A.state().bars; await wait(800); out.hiddenNoBars = A.state().bars === b1;
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange')); await wait(500);
        out.wakes = A.state().ctx === 'running' && A.state().bars > b1;
        document.getElementById('sheetClose').click(); await wait(100);
        return out;
      });
      for (const [k, v] of Object.entries(snd)) if (!v) bad.push('Music and sound: not ' + k);
      // research: the button shows once research opens; its sheet starts an item, the others wait, and it finishes
      // the Perks button: hidden until the charter would pay a deed, then its sheet says what signing pays
      const perks = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, btn = document.getElementById('perksBtn'), out = {};
        out.hiddenFirst = btn.hidden;
        const life = t.lifetime; t.lifetime = 9e4; await wait(600);
        // its dot, never the gold of a switch that is on (Words theme 8)
        out.offered = CG.game.shared.charter.offered && !btn.hidden && btn.classList.contains('dot') && !btn.classList.contains('on');
        btn.click(); await wait(300);
        const sheet = document.getElementById('sheet');
        out.sheet = !sheet.hidden && sheet.dataset.id === 'perks' && /Signing\sgives\syou\s\d+\sdeeds?/.test(document.getElementById('signHead').textContent) && !document.getElementById('signCharter').disabled;
        // clarity fix 9: the two plain lines show, and with no deeds held After signing stays hidden (it would only say the deed line again)
        out.lines = ['charterKeep', 'charterDeed'].every(id => { const e = document.getElementById(id); return e && e.offsetHeight > 0 && e.textContent.length > 20; }) && document.getElementById('deedsAfter').hidden === !CG.game.shared.charter.deeds;
        // Sign the charter whole in view without a scroll, above the scroll fade (clarity fix 8b: below the fold in landscape)
        { const bd = sheet.querySelector('.sheetbody'), sg = document.getElementById('signCharter'); bd.scrollTop = 0; await wait(80); const a = bd.getBoundingClientRect(), b = sg.getBoundingClientRect(); out.signInView = b.height > 20 && b.top >= a.top - 1 && b.bottom <= a.bottom - 6 && b.bottom <= innerHeight; if (!out.signInView) out.signAt = [Math.round(b.top), Math.round(b.bottom), Math.round(a.top), Math.round(a.bottom)].join(); }
        out.pairs = [...document.querySelectorAll('#sheet .pair .pairhead')].filter(h => /Needs\s/.test(h.textContent)).length === 1 && /Needs 1 deed/.test(sheet.textContent); // one locked pair at a time (review of 2026.11.20-10)
        t.lifetime = life;
        return out;
      });
      for (const [k, v] of Object.entries(perks)) if (!v) bad.push('Perks: not ' + k);
      bad.push(...(await check(page)).map(b => 'perks sheet: ' + b));
      await page.evaluate(() => document.getElementById('sheetClose').click());
      const lab = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, btn = document.getElementById('researchBtn'), out = {};
        delete t.flags['open:research']; t.buildings.saw = 0; await wait(400); out.hiddenFirst = btn.hidden;
        t.buildings.saw = 1; await wait(600); out.opens = !!t.flags['open:research'] && !btn.hidden;
        btn.click(); await wait(200);
        const sheet = document.getElementById('sheet'); out.sheet = !sheet.hidden && sheet.dataset.id === 'research';
        t.coins = 1e6; t.lab = null; const before = t.research.saws || 0;
        document.querySelector('#sheet [data-research="saws"]').click(); await wait(400);
        out.started = !!t.lab && t.lab.id === 'saws' && /Researching level/.test(sheet.textContent) && /[0-9]+:[0-5][0-9] left/.test(document.querySelector('#sheet [data-research="saws"]').textContent);
        // one runs at a time, and another lines up next with a tap (review of 2026.11.20-6: no grayed Busy), off with a second tap
        const w = document.querySelector('#sheet [data-research="walls"]');
        out.lineUp = !w.disabled && w.textContent === 'Research';
        w.click(); await wait(400); out.linedUp = t.labNext === 'walls' && w.textContent === 'Up next' && t.lab.id === 'saws';
        w.click(); await wait(400); out.offLine = t.labNext === null && w.textContent === 'Research';
        out.label = /^Research[0-9]+:[0-5][0-9]$/.test(btn.textContent); // the time on its own line, so the column keeps its width
        out.tradeoff = /1 more timber for each copper or brick/.test(sheet.textContent);
        return out;
      });
      for (const [k, v] of Object.entries(lab)) if (!v) bad.push('Research: not ' + k);
      bad.push(...(await check(page)).map(b => 'research sheet: ' + b));
      const labDone = await page.evaluate(async () => {
        const t = CG.game.town, before = t.research.saws || 0; t.lab.left = .1; await new Promise(r => setTimeout(r, 900));
        const ok = (t.research.saws || 0) === before + 1 && !t.lab; document.getElementById('sheetClose').click(); return ok;
      });
      if (!labDone) bad.push('Research: the item did not finish');
      // tap a number, see where it comes from: the coins open Income, the wave and vault bar open the Vault sheet, and
      // a tower's Damage and Range, a building's output and a good's price each open their breakdown
      const why = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, out = {}, sheet = document.getElementById('sheet'), card = document.getElementById('card');
        const box = () => card.querySelector('.explain.why');
        document.getElementById('coins').click(); await wait(700);
        out.income = !sheet.hidden && sheet.dataset.id === 'income' && /selling timber/i.test(sheet.textContent) && / a second$/.test(sheet.querySelector('.explain .total b')?.textContent || '') && !/a minute/.test(sheet.textContent); // a small source is named on the line under the total (clarity fix 8m)
        document.getElementById('sheetClose').click(); await wait(100);
        document.getElementById('vaultBtn').click(); await wait(300);
        out.vault = !sheet.hidden && sheet.dataset.id === 'vault' && /Hits left/.test(sheet.textContent) && /War wagon/.test(sheet.textContent);
        document.getElementById('sheetClose').click(); await wait(100);
        const tw = t.towers[0]; CG.play.openSpot(tw.spot); await wait(200);
        out.best = !['crossbow', 'still', 'mortar'].includes(tw.kind) || /Best against/.test(card.textContent); // what the tower is best against
        card.querySelector('[data-why="dmg"]').click(); await wait(150);
        out.damage = !!box() && box().children.length >= 1 && card.querySelector('[data-why="dmg"]').getAttribute('aria-expanded') === 'true';
        card.querySelector('[data-why="range"]').click(); await wait(150);
        out.range = !!box() && /Short|Medium|Long/.test(box().textContent);
        out.oneAtATime = card.querySelectorAll('.explain.why').length === 1;
        // clarity fix 8m (4): a breakdown taller than the room shows its Total above the pinned cost (on a phone the
        // Total sat half under it); an old-waves row makes the Damage box as tall as in the release shots
        const rec = t.record; t.record = Math.max(t.record || 0, t.wave + 20); CG.play.close(); CG.play.openSpot(tw.spot); await wait(200);
        card.querySelector('[data-why="dmg"]').click(); await wait(250);
        const pinOf = () => card.querySelector(':scope > .buybar:not(.pathbar), :scope > .row:has(> #buy)');
        // the card squeezed so the box is taller than the room between the title and the pinned cost (in this state it
        // fits at every size, so the check could not fail; seen red so on the old scroll: the Total 28-49 px under it)
        { const hb = card.querySelector(':scope > .cardhead').getBoundingClientRect().bottom, pn = pinOf(), fl = pn ? pn.getBoundingClientRect().top : card.getBoundingClientRect().bottom, bh = box() ? box().getBoundingClientRect().height : 0;
          card.style.maxHeight = Math.round(card.getBoundingClientRect().height - (fl - hb) + bh * .6) + 'px'; card.scrollTop = 0; await wait(100);
          card.querySelector('[data-why="dmg"]').click(); await wait(200); card.querySelector('[data-why="dmg"]').click(); await wait(300); }
        const tot = box() && box().querySelector('.total'), pin = pinOf();
        const floor = Math.min(card.getBoundingClientRect().bottom, pin ? pin.getBoundingClientRect().top : Infinity);
        out.totalAbovePin = !!tot && tot.getBoundingClientRect().bottom <= floor + 1;
        card.style.maxHeight = '';
        if (rec === undefined) delete t.record; else t.record = rec;
        return out;
      });
      bad.push(...(await check(page)).map(b => 'tower why: ' + b));
      const why2 = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), out = {}, sheet = document.getElementById('sheet'), card = document.getElementById('card');
        CG.play.close(); CG.play.open('camp'); await wait(150);
        card.querySelector('.stat').click(); await wait(150);
        out.output = /Level [0-9]+/.test(card.querySelector('.explain.why')?.textContent || '');
        CG.play.close();
        // timber to sell, so its price rows show; then none, so one plain line says what it would pay (review of 2026.11.19-9)
        // (and a fresh market, since a price of almost 0 also reads as one line)
        const T = CG.game.town, was = T.goods.timber, mk = CG.game.shared.market, rate = mk.rate.timber; mk.rate.timber = 0; T.goods.timber = Math.ceil((T.keep || {}).timber || 0) + 60;
        document.getElementById('goodsBtn').click(); await wait(300);
        sheet.querySelector('[data-why="timber"]').click(); await wait(400);
        // the price sits at the rows' foot as their sum, "Pays now", and the line above steps aside (clarity fix 8t; until then
        // the price bar's front said it, review of 2026.11.20-7)
        // clarity fix 8x: folded, one Pays now row and no causes; a tap on it unfolds them over it
        const pr = sheet.querySelector('[data-why="timber"] .paysrow');
        // one form with the closed rows, "Pays 2 coins each" (clarity fix 8aa)
        out.folded = !!pr && /^Pays (under )?\d+ coins? each/.test(pr.textContent) && !/Usual price/.test(sheet.textContent) && pr.getAttribute('aria-expanded') === 'false';
        if (pr) pr.click(); await wait(400);
        out.unfolds = sheet.querySelector('[data-why="timber"] .paysrow')?.getAttribute('aria-expanded') === 'true' && /Usual price/.test(sheet.textContent);
        // the open rows never make the sheet scroll sideways (clarity fix 8aa: three arrows and the price ran past its edge)
        { const ev0 = mk.event; mk.event = { timber: .35 }; await wait(450); const sb = sheet.querySelector('.sheetbody'); out.arrowed = !!sheet.querySelector('[data-why="timber"] .paysrow .arrows.down'); out.noSideways = !!sb && sb.scrollWidth <= sb.clientWidth + 1; if (!out.noSideways) out.sideways = [sb.scrollWidth, sb.clientWidth]; mk.event = ev0; await wait(450); } // a drop puts its arrow on the row, the widest it gets
        const tot = sheet.querySelector('.explain.why .total');
        out.price = /Usual price/.test(sheet.textContent) && !!tot && /^Pays /.test(tot.textContent) && /coins? (each|per)/.test(tot.textContent) && !/%/.test(sheet.querySelector('[data-why="timber"]')?.textContent || '') && !(sheet.querySelector('[data-why="timber"] .plabel')?.textContent || '');
        T.goods.timber = 0; await wait(600);
        out.noneToSell = /once you have some to sell/.test(sheet.textContent) && !/Usual price/.test(sheet.textContent);
        if (!out.price || !out.noneToSell) out.priceText = sheet.textContent.slice(0, 400);
        T.goods.timber = was; mk.rate.timber = rate;
        return out;
      });
      bad.push(...(await check(page)).map(b => 'price why: ' + b));
      await page.evaluate(() => document.getElementById('sheetClose').click());
      for (const [k, v] of Object.entries({ ...why, ...why2 })) if (k === 'priceText') bad.push('the Goods sheet read ' + JSON.stringify(v)); else if (!v) bad.push('Tap to explain: not ' + k);
      await sleep(400);
      bad.push(...(await check(page)).map(b => 'card: ' + b), ...errs);
      console.log(name, bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
      failed += bad.length ? 1 : 0;
      await page.close();
    }
  } finally { await browser.close(); srv.close(); }

  // the outpost: a new game starts in Dry Creek, its Stone Camp and a Crossbow are bought through their cards, the win
  // card's button opens Copper Gulch, and the town chip switches both ways, at every size
  const srv7 = await start(0), b7 = await chromium.launch();
  try {
    for (const [name, [width, height]] of Object.entries(SIZES)) {
      const page = await b7.newPage({ viewport: { width, height } }), errs = [], bad = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto(srv7.url); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5 && CG.coach && CG.coach.current === 'dc-welcome', 10000);
      const begin = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), g = CG.game, out = {};
        out.drycreek = g.active === 'drycreek' && !g.towns.gulch && CG.town.board.group.name === 'board:drycreek';
        out.welcome = CG.coach.current === 'dc-welcome';
        // the card never covers the goods strip, so the stone the goal asks for stays in view (clarity fix 8b: the welcome
        // card lay over the strip while the goal asked for 4 more stone)
        { const st = document.getElementById('goodsStrip'), cc = document.querySelector('#coach .coachcard'); await wait(300); const a = st.getBoundingClientRect(), c = cc.getBoundingClientRect(); out.stripClear = st.hidden || !(a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1); }
        CG.coach.skipAll(); await wait(100);
        // the goal strip starts on the first Crossbow, with the spotlight on a stone pad
        const gl = document.getElementById('goal'), gt = () => gl.hidden ? '' : gl.querySelector('.gtext').textContent.replace(/\s/g, ' '), mk = document.getElementById('goalMark');
        out.goalFirst = /^(Tap a stone pad and build a Crossbow|Wait for \d+ more (coins|timber|stone)( and \d+ more (timber|stone))?, then tap a stone pad)$/.test(gt()); // or what to wait for, until a Crossbow can be paid
        for (let i = 0; i < 10 && mk.hidden; i++) await wait(100); // the frame is placed five times a second
        out.goalMark = !mk.hidden;
        const t = g.town; t.coins = 500; t.goods.stone = 50;
        await wait(400); out.goalPaid = gt() === 'Tap a stone pad and build a Crossbow';
        CG.play.open('quarry'); await wait(100); const L = t.level('quarry'); document.getElementById('buy').click();
        out.camp = t.level('quarry') === L + 1;
        CG.play.openSpot(0); await wait(100);
        out.onlyCrossbow = [...document.querySelectorAll('#card .build')].map(b => b.dataset.kind).join() === 'crossbow';
        document.querySelector('#card .build[data-kind="crossbow"]').click(); CG.play.close();
        out.tower = t.towers.some(x => x.spot === 0);
        out.noPlaces = document.getElementById('backBtn').hidden && document.getElementById('mapBtn').hidden; // one town: no Map, no back
        // two goals done (the Stone Camp to level 2, the Crossbow): Done shows, then the Copper Camp, its tag spotlit
        await wait(300); out.goalDone = gl.classList.contains('done');
        await wait(1800);
        // before wave 1 the next step costs nothing: Call now, with the spotlight on it (clarity fix 4)
        if (t.wave === 1 && t.waves.phase === 'break') {
          const cb = document.getElementById('callWave'), mr0 = mk.getBoundingClientRect(), cr = cb.getBoundingClientRect();
          out.goalCall = gt() === 'Tap Call now to start wave 1 and get bonus coins' && !mk.hidden && mr0.left <= cr.left + 1 && mr0.right >= cr.right - 1 && mr0.top <= cr.top + 1 && mr0.bottom >= cr.bottom - 1;
          cb.click(); await wait(300); await wait(1800);
        } else out.goalCall = true; // wave 1 came on its own first: the step is done
        // with the lot's price as have / need (clarity pass)
        out.goalNext = /^Tap the Copper Camp lot, then tap Build(\. \d+ \/ \d+ coins.*)?$/.test(gt()) && !!g.shared.goals.done['dc-tower'] && !!g.shared.goals.done['dc-stone2'];
        const mr = mk.getBoundingClientRect(), tr = document.querySelector('.tag[data-plot="dmine"]').getBoundingClientRect();
        out.goalMarkOnTag = !mk.hidden && mr.left <= tr.left && mr.right >= tr.right && mr.top <= tr.top && mr.bottom >= tr.bottom;
        const r = gl.getBoundingClientRect(); out.goalOnScreen = r.left >= 0 && r.right <= innerWidth + .5 && r.bottom < innerHeight / 2;
        // a tap on the strip opens the card of the lot it names, with its Build button (clarity fix 3b part 2)
        gl.click(); await wait(150);
        out.goalOpensCard = CG.play.current() === 'dmine' && !!document.querySelector('#card #buy');
        CG.play.close(); await wait(100);
        return out;
      });
      for (const [k, v] of Object.entries(begin)) if (!v) bad.push('outpost start: not ' + k);
      bad.push(...(await check(page)).map(b => 'outpost: ' + b));
      // win it: the win card shows, with a button that goes to Copper Gulch
      await page.evaluate(() => { delete CG.game.shared.seen['dc-won']; CG.game.town.bestWave = 10; });
      if (!await waitFor(page, () => CG.coach.current === 'dc-won', 8000)) bad.push('the win card did not show');
      bad.push(...(await check(page)).map(b => 'win card: ' + b));
      // the countdown to the next raid is never cut off (the raid type may be, the number never)
      await sleep(400);
      const cut = await page.evaluate(() => { const w = document.querySelector('#wave .winfo'); return w.scrollWidth > w.clientWidth + 1 ? w.textContent : ''; });
      if (cut) bad.push('the wave countdown is cut off (' + cut + ')');
      await page.evaluate(() => document.getElementById('coachGo').click());
      await sleep(300);
      if (!await waitFor(page, () => CG.game.active === 'gulch' && CG.town && CG.town.frames > 5 && CG.town.board.group.name === 'board:gulch', 10000)) bad.push('the win card did not open Copper Gulch');
      await page.evaluate(() => CG.coach.skipAll());
      // the first boom: its explainer shows once, with the spotlight on the good's chip (Market depth, part 1)
      const boomCard = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), m = CG.game.shared.market, chip = document.querySelector('#goodsStrip .goodchip');
        if (!chip) return 'no chip';
        const g = chip.dataset.good, keep = { boom: m.boom, event: m.event, wait: m.wait };
        delete CG.game.shared.seen.boom; m.boom = { good: g, f: 1.6, left: 80 }; m.event = { [g]: 1.6 }; m.wait = 300;
        for (let i = 0; i < 40 && CG.coach.current !== 'boom'; i++) await wait(100);
        if (CG.coach.current !== 'boom') return 'no card';
        const hole = document.querySelector('#coach .hole').getBoundingClientRect(), c = chip.getBoundingClientRect(), text = document.querySelector('#coach .coachcard p').textContent;
        const lit = !document.querySelector('#coach .hole').hidden && hole.left <= c.left && hole.right >= c.right && hole.top <= c.top && hole.bottom >= c.bottom;
        // a spotlight at the foot of the screen: the card covers neither it nor the place's name in the top bar
        // (review of 2026.11.24-2: on a short landscape screen the tip card covered "Dry" of Dry Creek)
        const cr = document.querySelector('#coach .coachcard').getBoundingClientRect(), pb = document.getElementById('placeBar').getBoundingClientRect();
        const meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        // (on a phone held upright the card has no side to go to, so it takes the top there)
        const over = [meet(cr, hole) && 'the spotlight', innerWidth > innerHeight && pb.height && meet(cr, pb) && 'the place name'].filter(Boolean);
        CG.coach.dismiss(); Object.assign(m, keep);
        return lit && text.includes(chip.title.split(',')[0]) && !over.length ? '' : 'spotlight ' + lit + ' text ' + text + (over.length ? ' card covers ' + over.join(' and ') : '');
      });
      if (boomCard) bad.push('the boom explainer: ' + boomCard);
      // the workers' card: its spotlight lies on the workers by the road, not on their building (clarity fix 8b)
      const workCard = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, keep = t.arms;
        delete CG.game.shared.seen['worker-tap']; t.arms = { t: 30, cd: 300, clock: 0 };
        for (let i = 0; i < 60 && CG.coach.current !== 'worker-tap'; i++) await wait(100);
        if (CG.coach.current !== 'worker-tap') { t.arms = keep; return 'no card'; }
        await wait(600);
        const tg = CG.coach.target(), id = tg && tg.worker, w = id && CG.town.projectWorker(id), home = id && CG.town.project(id), hb = document.querySelector('#coach .hole'), h = hb.getBoundingClientRect();
        const inside = p => !!p && p.x >= h.left && p.x <= h.right && p.y >= h.top && p.y <= h.bottom;
        const out = !hb.hidden && inside(w) && !inside(home) ? '' : 'box ' + [h.left, h.top, h.width, h.height].map(Math.round).join() + ' workers ' + (w ? Math.round(w.x) + ',' + Math.round(w.y) : '-') + ' building ' + (home ? Math.round(home.x) + ',' + Math.round(home.y) : '-');
        CG.coach.dismiss(); t.arms = { t: 0, cd: 0, clock: 0 }; await wait(200);
        return out;
      });
      if (workCard) bad.push('the workers card: ' + workCard);
      // town orders: their explainer shows once, with the spotlight on Goods (Market depth, part 2)
      const ordCard = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, o = CG.game.shared.orders, keep = { wait: o.wait, st: o.towns[t.id] };
        const btn = document.getElementById('goodsBtn');
        if (!btn || btn.hidden) return 'no Goods button';
        delete CG.game.shared.seen.orders; o.wait = 0; o.towns[t.id] = { rep: 0, offers: [], active: null, n: 1, wait: 999, filled: 0, missed: 0 };
        for (let i = 0; i < 40 && CG.coach.current !== 'orders'; i++) await wait(100);
        const cur = CG.coach.current, hole = document.querySelector('#coach .hole').getBoundingClientRect(), c = btn.getBoundingClientRect();
        const lit = hole.left <= c.left && hole.right >= c.right && hole.top <= c.top && hole.bottom >= c.bottom;
        if (cur === 'orders') CG.coach.dismiss();
        o.wait = keep.wait; if (keep.st) o.towns[t.id] = keep.st; else delete o.towns[t.id];
        return cur !== 'orders' ? 'no card (' + cur + ')' : lit ? '' : 'no spotlight on Goods';
      });
      if (ordCard) bad.push('the orders explainer: ' + ordCard);
      // the Mortar's card spotlights a pit that the map first leaves under the top bar: the map slides the pit into
      // the free part, and the box lies on the pit, never on Hold waves (clarity fix 10, review 10). Seen red with the
      // slide taken out: the box lay on the top bar.
      const pitCard = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, B = t.def.board;
        const pit = B.spots.findIndex((_, k) => (B.pits ? B.pits.includes(k) : k >= (B.far ?? B.spots.length)));
        if (pit < 0) return 'no pit';
        const hb = document.getElementById('holdWaves').getBoundingClientRect();
        CG.town.bring({ spot: pit }, hb.left + hb.width / 2, hb.top + hb.height / 2); await wait(900); // the pit now lies under Hold waves
        const keep = !!t.flags['open:mortar'];
        delete CG.game.shared.seen.mortar; t.flags['open:mortar'] = true;
        for (let i = 0; i < 40 && CG.coach.current !== 'mortar'; i++) await wait(100);
        if (CG.coach.current !== 'mortar') { if (!keep) delete t.flags['open:mortar']; return 'no card (' + CG.coach.current + ')'; }
        await wait(1200); // the map slides
        const tg = CG.coach.target(), p = CG.town.projectSpot(tg.spot), hn = document.querySelector('#coach .hole'), h = hn.getBoundingClientRect(), hw = document.getElementById('holdWaves').getBoundingClientRect();
        const on = !hn.hidden && p && p.x >= h.left && p.x <= h.right && p.y >= h.top && p.y <= h.bottom;
        const meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const onHold = !hn.hidden && meet(h, hw);
        CG.coach.dismiss(); if (!keep) delete t.flags['open:mortar'];
        return on && !onHold ? '' : 'box on the pit ' + on + ', on Hold waves ' + onHold;
      });
      if (pitCard) bad.push('the Mortar card spotlight: ' + pitCard);
      // the vault's card spotlights the vault it names, slid out from under the card first (clarity fix 8l: the box lay
      // on the heart in the top bar while the vault sat under the card)
      const vaultCard = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town, B = t.def.board, hp = t.vault.hp, seen = CG.game.shared.seen.vault;
        CG.coach.dismiss(); await wait(1300);
        const sb = document.getElementById('goodsStrip').getBoundingClientRect();
        CG.town.bring({ vault: true }, innerWidth / 2, Math.max(innerHeight / 2, sb.top - 40)); await wait(900); // the vault where the card will lie
        delete CG.game.shared.seen.vault; t.vault.hp = Math.max(1, t.vault.max - 3);
        for (let i = 0; i < 40 && CG.coach.current !== 'vault'; i++) await wait(100);
        if (CG.coach.current !== 'vault') { t.vault.hp = hp; return 'no card (' + CG.coach.current + ')'; }
        await wait(1200);
        const p = CG.town.projectPoint(B.vault[0], .6, B.vault[1]), hn = document.querySelector('#coach .hole'), h = hn.getBoundingClientRect(), c = document.querySelector('#coach .coachcard').getBoundingClientRect();
        const on = !hn.hidden && p && p.x >= h.left && p.x <= h.right && p.y >= h.top && p.y <= h.bottom;
        const under = p && p.x >= c.left && p.x <= c.right && p.y >= c.top && p.y <= c.bottom;
        // nor does the card lie on Call now (the landscape shot of the first try: the card went over the top bar)
        const cb = document.getElementById('callWave').getBoundingClientRect(), onCall = cb.width > 0 && c.left < cb.right - 1 && cb.left < c.right - 1 && c.top < cb.bottom - 1 && cb.top < c.bottom - 1;
        CG.coach.dismiss(); t.vault.hp = hp; if (seen) CG.game.shared.seen.vault = seen;
        return on && !under && !onCall ? '' : 'box on the vault ' + on + ', vault under the card ' + under + ', card on Call now ' + onCall;
      });
      if (vaultCard) bad.push('the vault card spotlight: ' + vaultCard);
      // the place bar: the name, Map, and the back button to Dry Creek, all on one row that fits the screen
      const chip = await page.evaluate(() => ({ goal: document.querySelector('#goal .gtext').textContent, dcGo: !!CG.game.shared.goals.done['dc-go'] }));
      if (!/^(Tap a stone pad and build a Crossbow|Wait for \d+ more (coins|timber|stone)( and \d+ more (timber|stone))?, then tap a stone pad)$/.test(chip.goal) || !chip.dcGo) bad.push('the Gulch goals did not start (' + chip.goal + ')');
      // after a charter the strip asks for an old tower back (the newcomer's Ridge wall): a low Crossbow stands where a
      // Frost Lens stood. The spotlight lies on the Crossbow, then on Sell in its card, then on the Frost Lens's Build
      const swap = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), g = CG.game, t = g.town, B = t.def.board;
        const D = await import(new URL('src/core/defense.js', location.href).href);
        const keep = { flag: t.flags['open:frost'], plan: t.plan, coins: g.shared.purse.coins, goods: { ...t.goods }, done: { ...g.shared.goals.done } };
        t.flags['open:frost'] = true; g.shared.purse.coins = Math.max(g.shared.purse.coins, 1e5);
        for (const k of ['timber', 'planks', 'clay']) t.goods[k] = Math.max(t.goods[k] || 0, 200);
        const spot = B.spots.findIndex((_, i) => !D.towerAt(t, i) && D.fitsSpot(t, i, 'crossbow'));
        if (spot < 0 || !D.buildTower(g, t, spot, 'crossbow')) return 'no free pad';
        t.plan = [{ spot, kind: 'frost' }];
        CG.play.close(); CG.town.bring({ spot }, innerWidth / 2, innerHeight * .6);
        const gl = document.getElementById('goal'), mk = document.getElementById('goalMark'), gt = () => gl.hidden ? '' : gl.querySelector('.gtext').textContent;
        const covers = (b) => { const m = mk.getBoundingClientRect(); return !mk.hidden && m.left <= b.left + 1 && m.right >= b.right - 1 && m.top <= b.top + 1 && m.bottom >= b.bottom - 1; };
        const holds = p => { const m = mk.getBoundingClientRect(); return !mk.hidden && p && p.x >= m.left && p.x <= m.right && p.y >= m.top && p.y <= m.bottom; };
        const out = [];
        for (let i = 0; i < 30 && !/Sell/.test(gt()); i++) await wait(100);
        await wait(900);
        if (!/^Tap the Crossbow, tap Sell, then build a Frost Lens there/.test(gt())) out.push('strip "' + gt() + '"');
        // the spotlight on a tower is a ring lying on its pad (clarity fix 8aq), so it holds the pad's middle on the ground
        { const [sx, sz] = t.def.board.spots[spot]; if (!holds(CG.town.projectPoint(sx, .1, sz)) || !mk.classList.contains('onpad')) out.push('no ring on the pad of the Crossbow'); }
        CG.play.openSpot(spot); await wait(500);
        const sell = document.getElementById('sellTowerHead');
        if (!sell || !covers(sell.getBoundingClientRect())) out.push('no spotlight on Sell');
        if (sell) sell.click(); await wait(500);
        const build = document.querySelector('#card .build[data-kind="frost"]');
        if (!build || !covers(build.getBoundingClientRect())) out.push('no spotlight on the Frost Lens Build');
        if (build) build.click(); await wait(200);
        if (!D.towerAt(t, spot) || D.towerAt(t, spot).kind !== 'frost') out.push('no Frost Lens built');
        CG.play.close();
        t.towers = t.towers.filter(x => x.spot !== spot);
        if (keep.flag) t.flags['open:frost'] = keep.flag; else delete t.flags['open:frost'];
        t.plan = keep.plan; g.shared.purse.coins = keep.coins; t.goods = keep.goods; g.shared.goals.done = keep.done;
        return out.join(', ');
      });
      if (swap) bad.push('the rebuild swap: ' + swap);
      const pg = await placeBar(page);
      if (pg.name !== 'Copper Gulch' || !pg.map || pg.back !== 'Dry Creek' || pg.label !== 'Back to Dry Creek' || !pg.oneRow || !pg.whole || !pg.inside || !pg.big) bad.push('the place bar is wrong in the Gulch (' + JSON.stringify(pg) + ')');
      if (pg.canvases !== 1) bad.push(pg.canvases + ' canvases after switching');
      bad.push(...(await check(page)).map(b => 'gulch: ' + b));
      // the back button goes to Dry Creek, which kept its tower, and then back to the Gulch
      await page.evaluate(() => document.getElementById('backBtn').click());
      if (!await waitFor(page, () => CG.game.active === 'drycreek' && CG.town && CG.town.frames > 5 && CG.town.board.group.name === 'board:drycreek', 10000)) bad.push('the back button did not go to Dry Creek');
      await sleep(300);
      const back = await page.evaluate(() => ({ tower: CG.game.town.towers.length > 0, won: CG.game.town.won }));
      const pd = await placeBar(page);
      if (!back.tower || !back.won) bad.push('Dry Creek is not as it was left (' + JSON.stringify(back) + ')');
      if (!/^Dry Creek/.test(pd.name) || pd.back !== 'Copper Gulch' || !pd.oneRow || !pd.whole || !pd.inside) bad.push('the place bar is wrong in Dry Creek (' + JSON.stringify(pd) + ')');
      await page.evaluate(() => document.getElementById('backBtn').click());
      if (!await waitFor(page, () => CG.game.active === 'gulch' && CG.town && CG.town.frames > 5, 10000)) bad.push('the back button did not go back to the Gulch');
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cg-save')).game.active);
      if (saved !== 'gulch') bad.push('the switch was not saved');
      bad.push(...errs);
      console.log('outpost ' + name, bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
      failed += bad.length ? 1 : 0;
      await page.close();
    }
  } finally { await b7.close(); srv7.close(); }

  // Iron Ridge: at Gulch wave 20 with the coins, the locked Iron Ridge button carries a dot and its card shows; its
  // sheet starts it; the Ridge opens with its welcome card, Pine Hollow comes with it, and the chip reaches both
  const srv8 = await start(0), b8 = await chromium.launch();
  try {
    for (const [name, [width, height]] of Object.entries(SIZES)) {
      const page = await b8.newPage({ viewport: { width, height } }), errs = [], bad = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto(srv8.url + '?start=gulch'); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5 && CG.coach, 10000);
      await page.evaluate(() => { CG.coach.skipAll(); for (const id of ['found', 'ridge-welcome', 'ridge-route', 'ridge-boss', 'ph-welcome']) delete CG.game.shared.seen[id]; const t = CG.game.town; t.bestWave = 20; t.wave = 21; t.coins = 2e5; });
      if (!await waitFor(page, () => CG.coach.current === 'found', 8000)) bad.push('the new town card did not show');
      // Iron Ridge is ready: Map carries a dot. Places (the map for a device with no 3D) lists it with its Start sheet
      const lock = await page.evaluate(() => { const b = document.getElementById('mapBtn'); return { shown: !b.hidden, dot: b.classList.contains('dot') }; });
      if (!lock.shown || !lock.dot) bad.push('no Map button with a dot for Iron Ridge (' + JSON.stringify(lock) + ')');
      bad.push(...(await check(page)).map(b => 'found card: ' + b));
      await page.evaluate(() => { CG.coach.dismiss(); CG.play.openPlaces(); });
      await sleep(300);
      const places = await page.evaluate(() => { const r = document.getElementById('place-ridge'), h = document.getElementById('place-gulch'); return { id: document.getElementById('sheet').dataset.id, ridge: !!r && r.classList.contains('dot'), here: !!h && h.disabled, dc: !!document.getElementById('place-drycreek') }; });
      if (places.id !== 'places' || !places.ridge || !places.here || places.dc) bad.push('the places list is wrong (' + JSON.stringify(places) + ')');
      await page.evaluate(() => document.getElementById('place-ridge').click());
      await sleep(300);
      const sheet = await page.evaluate(() => ({ id: document.getElementById('sheet').dataset.id, ready: !document.getElementById('foundTown').disabled, text: document.getElementById('sheet').textContent }));
      if (sheet.id !== 'found' || !sheet.ready || !/Beat wave 20 in Copper Gulch · Done/.test(sheet.text)) bad.push('the Iron Ridge sheet is wrong (' + JSON.stringify(sheet) + ')');
      bad.push(...(await check(page)).map(b => 'found sheet: ' + b));
      // the map itself: Map opens it, Iron Ridge's card has Start, and Start flies into the new town
      await page.evaluate(() => { CG.play.sheets.close(); document.getElementById('mapBtn').click(); });
      if (!await waitFor(page, () => CG.map && CG.map.frames > 5 && CG.mapui, 8000)) { bad.push('Map did not open the map'); await page.evaluate(() => CG.play.openPlaces()); }
      else await page.evaluate(() => CG.mapui.openSite('ridge'));
      await sleep(400);
      const mc = await page.evaluate(() => ({ start: !!document.getElementById('mapFound') && !document.getElementById('mapFoundLater'), dot: !!document.querySelector('.mapbadge[data-site="ridge"].dot') }));
      if (!mc.start || !mc.dot) bad.push('the Iron Ridge map card is wrong (' + JSON.stringify(mc) + ')');
      await page.evaluate(() => (document.getElementById('mapFound') || document.getElementById('place-ridge')).click());
      if (!await waitFor(page, () => CG.game.active === 'ridge' && CG.town && CG.town.frames > 5 && CG.town.board.group.name === 'board:ridge', 10000)) bad.push('Start did not open Iron Ridge');
      if (!await waitFor(page, () => CG.coach && CG.coach.current === 'ridge-welcome', 6000)) bad.push('no Iron Ridge welcome card');
      await sleep(300);
      const ridge = await page.evaluate(() => ({ paid: CG.game.towns.gulch.coins <= 2e5 - CG.game.towns.ridge.def.found.coins + CG.game.towns.ridge.def.start.coins + CG.game.towns.pinehollow.def.start.coins + 200, canvases: document.querySelectorAll('canvas#view').length, towns: Object.keys(CG.game.towns).sort().join() }));
      const pr = await placeBar(page);
      if (!ridge.paid || ridge.canvases !== 1 || ridge.towns !== 'gulch,pinehollow,ridge' || pr.back !== 'Copper Gulch' || !pr.map || !pr.oneRow || !pr.whole || !pr.inside) bad.push('Iron Ridge opened wrong (' + JSON.stringify({ ...ridge, ...pr }) + ')');
      await page.evaluate(() => { CG.coach.dismiss(); CG.coach.skipAll(); delete CG.game.shared.seen['ph-welcome']; });
      await sleep(400);
      const cut = await page.evaluate(() => { const w = document.querySelector('#wave .winfo'); return w.scrollWidth > w.clientWidth + 1 ? w.textContent : ''; });
      if (cut) bad.push('the wave countdown is cut off in the Ridge (' + cut + ')');
      // the two longest place names side by side, here and on a narrower phone: neither is cut short (clarity fix 8p:
      // "Thunder M..." beside "Copper Gul..."). The Ridge stands in for the longest name, its back button for the other
      if (name === 'phone') {
        const longPair = await page.evaluate(async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms)), { TOWNS } = await import('./src/data/towns/index.js');
          const names = Object.values(TOWNS).map(d => d.short || d.name).sort((a, b) => b.length - a.length), me = CG.game.town.def, bk = TOWNS[CG.game.back], keep = [me.short, bk.short];
          me.short = names[0]; bk.short = names[1]; await wait(700);
          const n = document.querySelector('#placeBar .townname'), b = document.querySelector('#backBtn .bname');
          const out = [n, b].filter(x => !x.hidden && x.scrollWidth > x.clientWidth + 1).map(x => x.textContent).join(' and ');
          me.short = keep[0]; bk.short = keep[1]; return out ? out + ' (' + names[0] + ', ' + names[1] + ')' : '';
        });
        if (longPair) bad.push('the place bar cuts ' + longPair + ' at 400 px');
        await page.setViewportSize({ width: 375, height: 667 }); await sleep(300);
        const narrow = await page.evaluate(async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms)), { TOWNS } = await import('./src/data/towns/index.js');
          const names = Object.values(TOWNS).map(d => d.short || d.name).sort((a, b) => b.length - a.length), me = CG.game.town.def, bk = TOWNS[CG.game.back], keep = [me.short, bk.short];
          me.short = names[0]; bk.short = names[1]; await wait(700);
          const n = document.querySelector('#placeBar .townname'), b = document.querySelector('#backBtn .bname');
          const out = [n, b].filter(x => !x.hidden && x.scrollWidth > x.clientWidth + 1).map(x => x.textContent).join(' and ');
          me.short = keep[0]; bk.short = keep[1]; return out;
        });
        if (narrow) bad.push('the place bar cuts ' + narrow + ' at 375 px');
        // and on a 360 px phone (clarity fix 8s), with the back button's dot
        await page.setViewportSize({ width: 360, height: 640 }); await sleep(300);
        const n360 = await page.evaluate(async () => {
          const wait = ms => new Promise(r => setTimeout(r, ms)), { TOWNS } = await import('./src/data/towns/index.js');
          const names = Object.values(TOWNS).map(d => d.short || d.name).sort((a, b) => b.length - a.length), me = CG.game.town.def, bk = TOWNS[CG.game.back], keep = [me.short, bk.short];
          me.short = names[0]; bk.short = names[1]; document.getElementById('backBtn').classList.add('dot'); await wait(700);
          const n = document.querySelector('#placeBar .townname'), b = document.getElementById('backBtn'), c = document.querySelector('.hudright .coins');
          const out = [n, b.querySelector('.bname')].filter(x => !x.hidden && x.scrollWidth > x.clientWidth + 1).map(x => x.textContent);
          if (c && b && !b.hidden && b.getBoundingClientRect().right > c.getBoundingClientRect().left - 2) out.push('the back button runs into the coins');
          me.short = keep[0]; bk.short = keep[1]; return out.join(' and ');
        });
        if (n360) bad.push('the place bar cuts ' + n360 + ' at 360 px');
        await page.setViewportSize({ width: 400, height: 860 }); await sleep(400);
      }
      bad.push(...(await check(page)).map(b => 'ridge: ' + b));
      // with a card open in landscape and on a desktop, every good on the strip shows its count, none behind a more box,
      // and none under the card (clarity fix 8c: "3 more" beside the Boiler Shop's card in landscape; seen red there)
      if (name !== 'phone') {
        const hidden = await page.evaluate(async () => {
          const t = CG.game.town, wait = ms => new Promise(r => setTimeout(r, ms));
          // with goods from the other towns in stock too, as a player at Silver Falls has them, so the strip needs more
          // than two rows (the row check was green on the old strip with the Ridge's eleven)
          for (const g of ['stone', 'iron', 'coal', 'pigiron', 'steel', 'rails', 'boilers', 'locos', 'bricks', 'tools', 'timber', ...(innerHeight <= 500 ? ['ore', 'clay', 'planks', 'copper', 'sand', 'quartz', 'glass', 'wire'] : [])]) t.goods[g] = Math.max(t.goods[g] || 0, 5);
          await wait(500); CG.play.open(Object.keys(t.def.board.plots)[0]); await wait(900);
          const card = document.getElementById('card').getBoundingClientRect(), out = [];
          // a phone turned sideways keeps two rows and the more box (clarity fixes 8j and 8l: a third and fourth row
          // covered a third of the map and the Mortar's ring), a desktop shows every good
          const short = innerHeight <= 500, more = document.getElementById('stripMore'); if (!short && more && more.getBoundingClientRect().width) out.push(more.textContent);
          const tops = new Set([...document.querySelectorAll('#goodsStrip .goodchip, #stripMore')].map(c => Math.round(c.getBoundingClientRect().top)).filter(y => y > 0));
          if (short && tops.size > 2) out.push(tops.size + ' rows');
          for (const c of document.querySelectorAll('#goodsStrip .goodchip')) { const r = c.getBoundingClientRect(); if (r.right > innerWidth || r.bottom > innerHeight || (card.width && r.left < card.right && r.right > card.left && r.top < card.bottom && r.bottom > card.top)) out.push(c.dataset.good + ' hidden'); }
          CG.play.close(); return out.join(', ');
        });
        if (hidden) bad.push('ridge strip with a card open: ' + hidden);
      }
      await page.evaluate(() => { CG.play.openPlaces(); document.getElementById('place-pinehollow').click(); });
      if (!await waitFor(page, () => CG.game.active === 'pinehollow' && CG.town && CG.town.frames > 5 && CG.town.board.group.name === 'board:pinehollow', 10000)) bad.push('Places did not go to Pine Hollow');
      await sleep(300);
      const pp = await placeBar(page);
      if (pp.back !== 'Iron Ridge' || !pp.oneRow || !pp.whole || !pp.inside) bad.push('the place bar is wrong in Pine Hollow (' + JSON.stringify(pp) + ')');
      if (!await waitFor(page, () => CG.coach && CG.coach.current === 'ph-welcome', 6000)) bad.push('no Pine Hollow welcome card');
      bad.push(...(await check(page)).map(b => 'pine hollow: ' + b));
      bad.push(...errs);
      console.log('ridge ' + name, bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
      failed += bad.length ? 1 : 0;
      await page.close();
    }
  } finally { await b8.close(); srv8.close(); }

  // the empire map: Map shows once a second town is open; it draws every town with a badge, moves under the finger,
  // a tap on a town opens its card with its ring, Pause carries into the town, Play flies in, zooming a town all the way
  // out opens the map again, and Back returns to the town in play
  const srv9 = await start(0), b9 = await chromium.launch();
  try {
    for (const [name, [width, height]] of Object.entries(SIZES)) {
      const page = await b9.newPage({ viewport: { width, height } }), errs = [], bad = [];
      page.on('pageerror', e => errs.push(e.message));
      page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
      await page.goto(srv9.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
      // a missing Play button says what the page was (1.0's first smoke stopped here on a null, the second such stop after 2026.12.12-6's)
      const noPlay = await page.evaluate(() => { localStorage.clear(); const p = document.getElementById('play'); if (p) { p.click(); return ''; } return location.href + ' title ' + !!document.getElementById('title') + ' game ' + !!CG.game + ' town ' + !!CG.town + ' body ' + document.body.className + ' sw ' + !!(navigator.serviceWorker && navigator.serviceWorker.controller) + ' state ' + document.readyState; });
      if (noPlay) { bad.push(name + ': no Play button on the title (' + noPlay + ')'); console.log('map ' + name, 'FAIL ' + bad.join('; ')); failed += 1; await page.close(); continue; }
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5, 10000);
      await sleep(400);
      if (await page.evaluate(() => !document.getElementById('mapBtn').hidden)) bad.push('Map shows with one town');
      const waveTop = () => page.evaluate(() => Math.round(document.getElementById('wave').getBoundingClientRect().top)); // the wave bar never drops when Map appears (review of 2026.11.19-14)
      const wt0 = await waveTop();
      await page.evaluate(async () => { const { foundTown } = await import('./src/core/empire.js'); const t = CG.game.town; t.bestWave = 20; t.coins = 1e6; foundTown(CG.game, 'ridge'); t.drawn = { ore: 5 }; CG.game.towns.ridge.shipped = { bricks: 5 }; });
      if (!await waitFor(page, () => !document.getElementById('mapBtn').hidden, 3000)) bad.push('no Map button with three towns');
      { await sleep(300); const wt1 = await waveTop(); if (wt1 !== wt0) bad.push('the wave bar moved from ' + wt0 + ' to ' + wt1 + ' px when Map appeared'); }
      // a lost toast from the town goes when the map opens (review of 2026.11.19-3: it covered the town labels)
      await page.evaluate(async () => { const { toast } = await import('./src/ui/play.js'); toast('Smoke lost line.', 6000, { kind: 'lost' }); });
      // one coin rate (clarity fix 8c): the town's top bar and the map's read one meter. Coins come in bursts in two towns
      // for a few seconds (a meter over a few seconds and one over a minute part there), then Pause holds the number, and
      // the map's top bar must say the same. Seen red with the map on FlowMeter: +45/s in the town, +118/s on the map.
      await page.evaluate(async () => { const g = CG.game; for (let i = 0; i < 30; i++) { g.towns.gulch.earn(40 + i * 9, false, 'bounty'); g.towns.ridge.earn(25, false, 'bounty'); await new Promise(r => setTimeout(r, 100)); } document.getElementById('pauseBtn').click(); });
      await sleep(700);
      const townRate = await page.evaluate(() => document.querySelector('#coins .inc').textContent);
      await page.evaluate(() => document.getElementById('mapBtn').click());
      if (!await waitFor(page, () => CG.map && CG.map.frames > 10 && CG.mapui, 8000)) bad.push('Map did not open the map');
      { await sleep(700); const mapRate = await page.evaluate(() => document.querySelector('.mapui .inc').textContent); if (mapRate !== townRate || townRate === '+0/s') bad.push('coins a second: ' + townRate + ' in the town, ' + mapRate + ' on the map'); }
      await page.evaluate(() => { const p = document.querySelector('.mapui #pauseBtn'); if (p && p.getAttribute('aria-pressed') === 'true') p.click(); });
      if (await page.evaluate(() => [...document.querySelectorAll('.toast')].some(t => t.textContent === 'Smoke lost line.'))) bad.push('the lost toast stayed over the map');
      await sleep(900);
      // a toast on the map moves off the town labels (review of 2026.11.19-4: toasts over the labels on the Capital screens)
      const onBadge = await page.evaluate(async () => {
        const { toast } = await import('./src/ui/play.js'); toast('Smoke map line.', 2000); await new Promise(r => setTimeout(r, 500));
        const t = [...document.querySelectorAll('.toast')].find(n => n.textContent === 'Smoke map line.'); if (!t) return 'no toast';
        if (t.classList.contains('wait')) return ''; // no free place: it waits, covering nothing
        const a = t.getBoundingClientRect();
        return [...document.querySelectorAll('.mapbadge:not(.undertoast)')].filter(n => { const r = n.getBoundingClientRect(); return r.width && a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top; }).map(n => n.textContent.slice(0, 20)).join(' | ');
      });
      if (onBadge) bad.push('a toast on the map covers ' + onBadge);
      // the labels' rates add up to the top bar's +N/s (review of 2026.11.19-6), read in the same paint
      const sums = await page.evaluate(async () => {
        const num = t => { const m = /\+?([\d.]+)(K|M|B)?\/s/.exec(t); return m ? +m[1] * ({ K: 1e3, M: 1e6, B: 1e9 }[m[2]] || 1) : 0; };
        for (let i = 0; i < 30; i++) { await new Promise(r => setTimeout(r, 100)); if (num(document.querySelector('.mapui .inc').textContent) > 0) break; }
        const total = num(document.querySelector('.mapui .inc').textContent), rows = [...document.querySelectorAll('.mapbadge .minc')].map(n => n.textContent);
        const sum = rows.filter(t => t !== 'a little').reduce((a, t) => a + num(t), 0);
        return Math.abs(sum - total) <= Math.max(.051, total * .002) ? '' : rows.join(' + ') + ' is not ' + document.querySelector('.mapui .inc').textContent;
      });
      if (sums) bad.push('map labels: ' + sums);
      // in landscape, with no card open, every open town's label shows its wave and coins (clarity fix 8c: Iron Ridge and
      // Pine Hollow showed their names alone with room around them; seen red on the release before)
      if (name === 'land') {
        const small = await page.evaluate(() => [...document.querySelectorAll('.mapbadge.small')].filter(b => !b.hidden && CG.game.towns[b.dataset.site]).map(b => b.dataset.site).join(', '));
        if (small) bad.push('map labels in landscape show their names alone: ' + small);
      }
      // every open place's label shows what its waves do (owner, 2026-11-20: "In map view it's hard to see the status of
      // the waves in each city"), a won outpost says Raids, and no label changes its size as the timers run
      const states = await page.evaluate(async () => {
        const read = () => Object.fromEntries([...document.querySelectorAll('.mapbadge')].filter(b => !b.hidden && CG.game.towns[b.dataset.site]).map(b => [b.dataset.site, { w: b.offsetWidth, h: b.offsetHeight, word: b.querySelector('.sword').textContent, mark: b.querySelector('.smark').dataset.mark, shown: !b.querySelector('.mstate').hidden }]));
        const a = read(); await new Promise(r => setTimeout(r, 2100)); const b = read(), out = [];
        for (const [id, x] of Object.entries(b)) {
          if (!x.shown || !x.mark || !/^(Fighting|On hold|Waiting|Retry soon|(Wave|Raid) in \d:\d\d)$/.test(x.word)) out.push(id + ' shows "' + x.word + '"');
          if (CG.game.towns[id].won && !x.word.startsWith('Raid in') && x.word !== 'Fighting') out.push(id + ' is won but shows "' + x.word + '"');
          if (a[id] && (a[id].w !== x.w || a[id].h !== x.h) && a[id].word.split(' ')[0] === x.word.split(' ')[0]) out.push(id + ' changed size ' + a[id].w + 'x' + a[id].h + ' to ' + x.w + 'x' + x.h);
        }
        return out.join(', ');
      });
      if (states) bad.push('map states: ' + states);
      const m = await page.evaluate(() => ({
        canvases: document.querySelectorAll('canvas#view').length, town: !!CG.town, dio: CG.map.dioramas.join(), routes: CG.map.routes.join(), land: CG.map.land, kind: CG.map.routeKind,
        badges: [...document.querySelectorAll('.mapbadge')].filter(b => !b.hidden).map(b => b.dataset.site + (b.classList.contains('on') ? '*' : '')).join(),
        pause: !!document.getElementById('pauseBtn'), coins: document.getElementById('coins').textContent, back: document.getElementById('mapBack').getAttribute('aria-label'),
      }));
      // the look pass (M5b): no plate under any town, a surveyors' camp on land not open yet, dirt roads before the Rail Office
      if (m.land.plates || !m.land.camps.includes('falls') || !m.land.camps.includes('sandybend') || m.kind !== 'road') bad.push('the map land is wrong (' + JSON.stringify(m.land) + ', ' + m.kind + ')');
      if (m.canvases !== 1 || m.town || m.dio !== 'gulch,pinehollow,ridge' || m.routes !== 'gulch>ridge' || m.badges !== 'capital,drycreek,gulch,pinehollow,ridge,sandybend,falls,tarseep,mesa,glowrock,radium' || !m.pause || !/\d/.test(m.coins) || m.back !== 'Back to Copper Gulch') bad.push('the map is wrong (' + JSON.stringify(m) + ')' + (m.badges.split(',').length < 11 ? ' labels ' + JSON.stringify(await page.evaluate(() => ({ W: innerWidth, H: innerHeight, l: Object.fromEntries(Object.entries(CG.mapui.labels()).filter(([, v]) => v.hidden)), boxes: Object.fromEntries(Object.entries((CG.mapui.trial() || {}).boxes || {}).map(([k, b]) => [k, b && [b.l, b.t, b.r, b.b].map(Math.round)])) }))) : '')); // a hidden label prints why (2026.11.30-5: Tar Seep hid in landscape on every run)
      bad.push(...(await check(page)).map(b => 'map: ' + b));
      // no label covers more than a third of its own town, or any town's middle (two reviews of 2026.11.21-5: on a phone
      // the labels covered the Capital, the falls and most of Iron Ridge)
      { const cv = await page.evaluate(() => CG.mapui.cover()), big = Object.entries(cv.share).filter(([, v]) => v > 1 / 3);
        if (big.length || cv.mids.length) bad.push('map labels cover their towns (' + JSON.stringify(cv) + ')'); }
      // the ring, part 1c: at home no label sits nearer another place than its own (it reads as that place's name), and with
      // each open place's card open, that place is in the free part of the screen (not under the top bar or the card) and no
      // label covers another place's middle (seen red before 1c: Pine Hollow's label on Iron Ridge with the Ridge's card open)
      // read once the labels' search has settled (trialStep, 2026.12.03-3), as the shots do
      { for (let i = 0; i < 60 && !(await page.evaluate(() => CG.mapui.searches().settled)); i++) await sleep(100);
        await sleep(250);
        const cv = await page.evaluate(() => CG.mapui.cover()), st = await page.evaluate(() => CG.mapui.searches());
        if (cv.near.length) bad.push('map labels read as another place (' + cv.near.join(', ') + ') ' + JSON.stringify(st));
        // SMOKE_TRIAL=<file> keeps the label search's input of a red near check, for a replay in node (rule 18)
        if (cv.near.length && process.env.SMOKE_TRIAL) fs.writeFileSync(process.env.SMOKE_TRIAL, JSON.stringify(await page.evaluate(() => CG.mapui.trial().input)));
        // the map keeps a settled placing while its input stands (the map's perf headroom, 2026-12-04): the labels it draws
        // from the kept placing are the ones a fresh placing draws, at home and with a card open (which labels hide reads the
        // card). A search between two reads (a label's width changed) makes the pair void, and it is read again.
        { const kept = await page.evaluate(async () => {
            const wait = ms => new Promise(r => setTimeout(r, ms)), out = [];
            const read = () => JSON.stringify(Object.entries(CG.mapui.labels()).map(([id, l]) => [id, l.hidden, l.small, l.label && [l.label.l, l.label.t].map(v => Math.round(v * 2) / 2)]));
            for (const open of [null, Object.keys(CG.game.towns)[0]]) {
              if (open) { CG.mapui.openSite(open); await wait(1600); }
              let same = null;
              for (let k = 0; k < 4 && same === null; k++) {
                const n = CG.mapui.searches().n, a = read();
                CG.mapui.memo = false; await wait(300); const b = read(); CG.mapui.memo = true; await wait(300); const c = read();
                if (CG.mapui.searches().n === n) same = a === b && b === c ? true : (open || 'home') + ' kept ' + a + ' fresh ' + b + ' kept again ' + c;
              }
              if (same !== true) out.push(same === null ? (open || 'home') + ' never held still' : same);
            }
            CG.mapui.close(); await wait(300);
            return out;
          });
          if (kept.length) bad.push('map labels from the kept placing differ from a fresh one (' + kept.join('; ') + ')'); }
        const cards = await page.evaluate(async () => {
          const out = [], wait = ms => new Promise(r => setTimeout(r, ms)), r = CG.map.rig;
          for (const id of Object.keys(CG.game.towns)) {
            CG.mapui.close(); Object.assign(r.t, r.home); Object.assign(r.c, r.home); r.flick = null; await wait(300);
            CG.mapui.openSite(id); await wait(1600);
            const c = CG.mapui.cover(), other = c.mids.filter(m => !m.startsWith(m.split(' under ')[1] + ' '));
            const on = c.onOpen.map(o => o + ' on the open town');
            if (c.hid || other.length || on.length) out.push(id + ': ' + [c.hid].concat(other, on).filter(Boolean).join(', '));
            // clarity fix 8g: the open place's own label never lies on a place (its middle or a fifth of it: on a phone Iron
            // Ridge's lay over 60% of the Ridge); a label showing its name alone with its card open would clash at full size
            // (landscape hid every wave and coins with room round them); a desktop's low middle card is not one across
            // the bottom, so a place on screen and clear of it keeps its label (every other label hid)
            { const R = n => n.getBoundingClientRect(), mc = R(document.getElementById('mapCard')), boxOf = s => CG.map.siteBox(s);
              const hitR = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
              const share = (q, m) => { const l = Math.max(0, m.l), t = Math.max(0, m.t), r2 = Math.min(innerWidth, m.r), b2 = Math.min(innerHeight, m.b), A = Math.max(0, r2 - l) * Math.max(0, b2 - t); return A > 0 ? Math.max(0, Math.min(q.right, r2) - Math.max(q.left, l)) * Math.max(0, Math.min(q.bottom, b2) - Math.max(q.top, t)) / A : 0; };
              const ob = document.querySelector('.mapbadge[data-site="' + id + '"]');
              if (ob && !ob.hidden) { const q = R(ob); for (const s of CG.map.sites) { const m = boxOf(s.id); if (m && ((m.x > q.left && m.x < q.right && m.y > q.top && m.y < q.bottom) || share(q, m) > .2)) out.push(id + ': its own label lies on ' + s.id + ' with its card open'); } }
              const shown = [...document.querySelectorAll('.mapbadge')].filter(b => b.dataset.site !== id && !b.hidden);
              if (innerWidth > innerHeight) for (const b of shown.filter(x => x.classList.contains('small'))) {
                b.classList.remove('small'); const q = R(b); b.classList.add('small');
                const bars = [...document.querySelectorAll('.mapui .hudleft, .mapui .hudright')].map(R).map(x => ({ left: x.left, right: x.right, top: 0, bottom: x.bottom }));
                const clash = hitR(q, mc) || bars.some(x => hitR(q, x)) || q.top < 0 || q.left < 0 || q.right > innerWidth || shown.some(o => o !== b && hitR(q, R(o))) || (ob && !ob.hidden && hitR(q, R(ob))) || CG.map.sites.some(s => { const m = boxOf(s.id); return m && s.id !== b.dataset.site && ((m.x > q.left && m.x < q.right && m.y > q.top && m.y < q.bottom) || share(q, m) > .2); });
                if (!clash) out.push(id + ': ' + b.dataset.site + ' shows its name alone with room for its full label');
              }
              if (innerWidth >= 1200) for (const s of CG.map.sites) { const m = boxOf(s.id), b = document.querySelector('.mapbadge[data-site="' + s.id + '"]'); if (s.id !== id && m && b && b.hidden && m.x > 40 && m.x < innerWidth - 40 && m.y > 120 && m.y < mc.top - 40 && !(m.x > mc.left && m.x < mc.right)) out.push(id + ': ' + s.id + ' has no label on a desktop with room for it'); } }
            // its Play button whole and in view with the card scrolled to the top (clarity fix 8b: a long outpost card in
            // landscape had Play half under its foot)
            // the long case too: its vault under half adds a warning line (seen red that way on the old card; short cards fit)
            const T = CG.game.towns[id], hp = T.vault.hp;
            for (const low of [false, true]) {
              if (low) { T.vault.hp = Math.max(1, Math.floor(T.vault.max * .3)); await wait(1300); }
              const mc = document.getElementById('mapCard'), pb = document.getElementById('mapPlay');
              // (looked up again after the wait: the card repaints, and a node it replaced measures 0-0; 2026.11.25-6 under load)
              if (pb) { mc.scrollTop = 0; await wait(50); const a = document.getElementById('mapCard').getBoundingClientRect(), b = (document.getElementById('mapPlay') || pb).getBoundingClientRect(); if (b.top < a.top - 1 || b.bottom > a.bottom + 1 || b.bottom > innerHeight || b.height < 20) out.push(id + (low ? ' (vault low)' : '') + ': Play is not whole in view (' + Math.round(b.top) + '-' + Math.round(b.bottom) + ' in ' + Math.round(a.top) + '-' + Math.round(a.bottom) + ')'); }
            }
            T.vault.hp = Math.max(T.vault.hp, hp);
            // every card leads with its state, a lost town too (clarity fix 8c: a lost town's card had its line at the
            // foot, under the routes; seen red there)
            const keepW = JSON.stringify(T.waves), keepL = T.lost;
            for (const lost of [false, true]) {
              if (lost) { Object.assign(T.waves, { hold: true, autoHold: true, phase: 'break', queue: [], foes: [] }); T.lost = { why: 'vault', wave: T.wave + 1, back: T.wave, coins: 50, at: T.t }; await wait(400); }
              const first = document.querySelector('#mapCard .cardhead + p');
              if (!first || !first.classList.contains('state') || first.textContent.length < 8) out.push(id + (lost ? ' (lost)' : '') + ': its card starts with "' + (first ? first.textContent : '') + '", not its state');
            }
            Object.assign(T.waves, JSON.parse(keepW)); T.lost = keepL;
          }
          CG.mapui.close(); Object.assign(r.t, r.home); Object.assign(r.c, r.home); r.flick = null; await wait(900);
          return out;
        });
        if (cards.length) bad.push('map cards hide their town or labels sit on towns (' + cards.join('; ') + ')'); }
      // the ground under the finger stays under it
      const pan = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view'), rig = CG.map.rig, W = innerWidth, H = innerHeight;
        const ev = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' }));
        const a = [W * .5, H * .6], A = rig.ground(...a);
        ev('pointerdown', ...a); for (let i = 1; i <= 6; i++) { ev('pointermove', a[0] - i * 9, a[1] - i * 7); await wait(16); }
        await wait(50);
        const v = new (CG.map.view.cam.position.constructor)(A.x, 0, A.z).project(CG.map.view.cam), x = (v.x + 1) / 2 * cv.clientWidth, y = (1 - v.y) / 2 * cv.clientHeight;
        ev('pointerup', a[0] - 54, a[1] - 42); await wait(100); rig.reset(); await wait(1200);
        return Math.hypot(x - (a[0] - 54), y - (a[1] - 42));
      });
      if (!(pan <= 4)) bad.push('map pan: the ground slid ' + Math.round(pan) + ' px from the finger');
      // tap Iron Ridge on the map: its card and its ring
      await page.evaluate(() => { const p = CG.map.projectSite('ridge'), cv = document.getElementById('view'); for (const t of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: p.x, clientY: p.y, bubbles: true, isPrimary: true, pointerType: 'touch' })); });
      await sleep(700);
      const card = await page.evaluate(() => ({ site: document.getElementById('mapCard').dataset.site, ring: CG.map.selected, text: document.getElementById('mapCard').textContent, play: !!document.getElementById('mapPlay') }));
      if (card.site !== 'ridge' || card.ring !== 'ridge' || !card.play || !/Gets bricks from Copper Gulch/.test(card.text)) bad.push('the Iron Ridge card is wrong (' + JSON.stringify(card) + ')');
      bad.push(...(await check(page)).map(b => 'map card: ' + b));
      // Pause on the map carries into the town; Play flies in
      await page.evaluate(() => { document.getElementById('pauseBtn').click(); document.getElementById('mapPlay').click(); });
      if (!await waitFor(page, () => CG.town && CG.town.frames > 5 && CG.game.active === 'ridge' && CG.town.board.group.name === 'board:ridge' && !CG.map, 8000)) bad.push('Play did not fly into Iron Ridge');
      const after = await page.evaluate(() => ({ paused: CG.town && CG.town.holds.has('player'), canvases: document.querySelectorAll('canvas#view').length, ui: !!document.getElementById('map-ui') }));
      if (!after.paused || after.canvases !== 1 || after.ui) bad.push('after flying in (' + JSON.stringify(after) + ')');
      await page.evaluate(() => document.getElementById('pauseBtn').click());
      // the town waits while the camera dives in, then runs (review of 2026.11.19-13: "in 1s" before the camera settled)
      if (!await waitFor(page, () => CG.town && !CG.town.holds.has('fly'), 4000)) bad.push('the fly-in hold never let go');
      { const t1 = await page.evaluate(() => CG.game.town.t); await sleep(600); if (!((await page.evaluate(() => CG.game.town.t)) > t1)) bad.push('the town did not run after flying in'); }
      // zooming the town all the way out opens the map; Back returns to the town in play
      await page.evaluate(async () => {
        const cv = document.getElementById('view'), wait = ms => new Promise(r => setTimeout(r, ms));
        for (let i = 0; i < 60 && !CG.map; i++) { cv.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, clientX: innerWidth / 2, clientY: innerHeight / 2, bubbles: true, cancelable: true })); await wait(20); }
      });
      if (!await waitFor(page, () => CG.map && CG.map.frames > 5, 6000)) bad.push('zooming out did not open the map');
      else {
        await page.evaluate(() => document.getElementById('mapBack').click());
        if (!await waitFor(page, () => CG.town && CG.town.frames > 5 && CG.game.active === 'ridge' && !CG.map, 6000)) bad.push('Back did not return to Iron Ridge');
      }
      // the Capital: Map gets a dot once it can be built; its card's Build button pays for it; a contract taken shows on
      // its badge, and a full one pays Influence and says so
      await page.evaluate(() => { const r = CG.game.towns.ridge; Object.assign(r.buildings, { rquarry: 12, ironmine: 12, colliery: 12, furnace: 10, steelmill: 8 }); r.bestWave = 30; r.coins = 1e6; });
      if (!await waitFor(page, () => document.getElementById('mapBtn').classList.contains('dot'), 3000)) bad.push('no dot on Map when the Capital can be built');
      await page.evaluate(() => document.getElementById('mapBtn').click());
      if (!await waitFor(page, () => CG.map && CG.map.frames > 5 && CG.mapui, 8000)) bad.push('Map did not open the map for the Capital');
      else {
        await page.evaluate(() => CG.mapui.openSite('capital')); await sleep(500);
        const lock = await page.evaluate(() => ({ build: (document.getElementById('mapFound') || {}).textContent, dot: !!document.querySelector('.mapbadge[data-site="capital"].dot') }));
        if (lock.build !== 'Build the Capital' || !lock.dot) bad.push('the Capital card before it is built is wrong (' + JSON.stringify(lock) + ')');
        await page.evaluate(() => document.getElementById('mapFound').click()); await sleep(700);
        // the map brings its dioramas in step once a second, so a busy machine can take longer than the sleep
        await waitFor(page, () => CG.map.dioramas.includes('capital'), 3000);
        // no toast covers the open card (review 2026-11-18: "The Capital is built." sat on the card's title in landscape;
        // that toast is gone, the card shows it) and no toast repeats it
        const covers = await page.evaluate(() => { const c = document.getElementById('mapCard').getBoundingClientRect(); return [...document.querySelectorAll('.toast')].filter(n => !n.classList.contains('out')).map(n => [n.textContent, n.getBoundingClientRect()]).filter(([x, a]) => /Capital is built/.test(x) || (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top)).map(([x]) => x); });
        if (covers.length) bad.push('a toast covers or repeats the Capital card: ' + covers.join(' | '));
        const open =await page.evaluate(() => ({ open: CG.game.shared.capital.open, takes: document.querySelectorAll('#mapCard [data-contract]').length, text: document.getElementById('mapCard').textContent, dio: CG.map.dioramas.includes('capital') }));
        if (!open.open || open.takes < 1 || !/Influence/.test(open.text) || !open.dio) bad.push('the Capital card after it is built is wrong (' + JSON.stringify({ ...open, text: open.text.slice(0, 120) }) + ')');
        bad.push(...(await check(page)).map(b => 'capital card: ' + b));
        await page.evaluate(() => document.querySelector('#mapCard [data-contract]').click()); await sleep(700);
        // the card shows the running contract, and the label is the Capital's name alone, the same at every size (clarity
        // fix 8av2: the good's picture and arrow read as a riddle, and the label said other things at other sizes)
        // Its text as drawn, part by part: a label the placer hid has no innerText of its own (the browser then gives its
        // raw text, hidden parts too, and the hidden heart row's dot read as "Capital·" in landscape, 2026.12.03). Whether
        // it shows is the placer's, checked by the label checks above (box 8bc item 5), so a hidden one is only noted.
        const run = await page.evaluate(() => {
          const b = document.querySelector('.mapbadge[data-site="capital"]'), off = n => n.hidden || getComputedStyle(n).display === 'none';
          const seen = n => n.nodeType === 3 ? n.textContent : n.nodeType !== 1 || off(n) ? '' : [...n.childNodes].map(seen).join('');
          return { active: !!CG.game.shared.capital.active, drop: !!document.getElementById('contractDrop'), hidden: off(b), badge: [...b.childNodes].map(seen).join('').trim() };
        });
        if (!run.active || !run.drop || run.badge !== 'Capital') bad.push('taking a contract did not show it, or the label says more than its name (' + JSON.stringify(run) + ')');
        if (run.hidden) console.log('map ' + name + ' note: the Capital label is hidden with its card open (box 8bc item 5)');
        await page.evaluate(() => { const a = CG.game.shared.capital.active; a.got = a.need; });
        if (!await waitFor(page, () => CG.game.shared.capital.filled === 1 && CG.game.shared.capital.influence > 0 && [...document.querySelectorAll('.toast')].some(n => /delivered. You got/.test(n.textContent)), 4000)) bad.push('a full contract did not pay or say so');
        bad.push(...(await check(page)).map(b => 'capital contract: ' + b));
        // a rush contract (clarity fix 3b part 3a): its offer says Rush, its clock sits in a fixed cell that keeps one
        // width while it counts, and when it runs out the card ends it and a toast says so
        await page.evaluate(() => { const c = CG.game.shared.capital; c.opened = { rush: true, big: true }; CG.game.shared.seen['contract-rush'] = CG.game.shared.seen['contract-big'] = true; const o = c.offers[0]; o.id = c.n++; o.kind = 'rush'; o.time = 75; CG.mapui.openSite('capital'); });
        await sleep(500);
        const rushOffer = await page.evaluate(() => { const b = document.querySelector('#mapCard [data-contract]'); const row = b && b.closest('.option'); return row ? row.textContent : ''; });
        if (!/^Rush/.test(rushOffer) || !/Must arrive in .* or it is lost/.test(rushOffer)) bad.push('a rush offer does not say Rush and its time (' + rushOffer.slice(0, 80) + ')');
        await page.evaluate(() => document.querySelector('#mapCard [data-contract]').click()); await sleep(600);
        const box = () => page.evaluate(() => { const n = document.getElementById('contractLeft'); if (!n) return null; const r = n.getBoundingClientRect(); return { text: n.textContent, w: Math.round(r.width), x: Math.round(r.left) }; });
        const r1 = await box(); await sleep(2200); const r2 = await box();
        if (!r1 || !r2 || !/^Must arrive in 1:[0-9][0-9]$/.test(r1.text) || r1.text === r2.text || r1.w !== r2.w || r1.x !== r2.x) bad.push('the rush clock is missing, stuck or moves (' + JSON.stringify([r1, r2]) + ')');
        // its own line under the contract's name, never beside it, where a long name wrapped round it on a phone
        // (Words theme 2 part 2a, 8bi item 5)
        const under = await page.evaluate(() => { const n = document.getElementById('contractLeft'), p = n && n.previousElementSibling; if (!p) return null; return { top: Math.round(n.getBoundingClientRect().top), nameBottom: Math.round(p.getBoundingClientRect().bottom) }; });
        if (!under || under.top < under.nameBottom - 1) bad.push('the rush clock is not on its own line under the name (' + JSON.stringify(under) + ')');
        await page.evaluate(() => { CG.game.shared.capital.active.left = .5; });
        if (!await waitFor(page, () => !CG.game.shared.capital.active && [...document.querySelectorAll('.toast')].some(n => /ran out of time/.test(n.textContent)), 4000)) bad.push('a rush contract that ran out did not end or say so');
        bad.push(...(await check(page)).map(b => 'rush contract: ' + b));
        // Institutions: the tab lists every institution with have / need coins; Found pays from the purse, then the
        // row offers its first upgrade for Influence, and Buy puts the bonus on every town
        await page.evaluate(() => document.getElementById('capTabInst').click()); await sleep(500);
        const inst = await page.evaluate(() => ({ rows: document.querySelectorAll('#mapCard [data-found]').length, pressed: document.getElementById('capTabInst').getAttribute('aria-pressed'), text: document.getElementById('mapCard').textContent }));
        if (inst.rows !== 5 || inst.pressed !== 'true' || !/ coins/.test(inst.text)) bad.push('the Institutions tab is wrong (' + JSON.stringify({ ...inst, text: inst.text.slice(0, 160) }) + ')');
        bad.push(...(await check(page)).map(b => 'institutions: ' + b));
        await page.evaluate(() => { CG.game.shared.purse.coins = Math.max(CG.game.shared.purse.coins, 1e6); CG.game.shared.capital.influence = 50; });
        await sleep(500);
        await page.evaluate(() => document.querySelector('#mapCard [data-found="bank"]').click()); await sleep(600);
        // its toast may wait behind the contract's one
        const toasted = await waitFor(page, () => [...document.querySelectorAll('.toast')].some(n => /is built./.test(n.textContent)), 8000);
        const buy = await page.evaluate(() => ({ founded: CG.game.shared.tree.founded.join(','), buy: !!document.querySelector('#mapCard [data-node="bank"]') }));
        buy.toast = toasted;
        if (buy.founded !== 'bank' || !buy.buy || !buy.toast) bad.push('founding the Bank did not work (' + JSON.stringify(buy) + ')');
        else {
          const before = await page.evaluate(() => CG.game.towns.gulch.mods.factor('income'));
          await page.evaluate(() => document.querySelector('#mapCard [data-node="bank"]').click()); await sleep(600);
          const after = await page.evaluate(() => ({ income: CG.game.towns.gulch.mods.factor('income'), n: CG.game.shared.tree.nodes.bank, left: CG.game.shared.capital.influence, line: document.getElementById('mapCard').textContent }));
          if (after.n !== 1 || !(Math.abs(after.income / before - 1.1) < 1e-6) || after.left !== 50 - NODE_COST[0] || !/1 of 5 upgrades/.test(after.line)) bad.push('buying a Bank upgrade did not work (' + JSON.stringify({ ...after, line: after.line.slice(0, 160) }) + ')');
        }
        bad.push(...(await check(page)).map(b => 'institutions bought: ' + b));
        // the city: the Bank stands on its lot (risen and merged back in), the capitol's badge floats over it, and no
        // road between two towns runs across the plaza
        await sleep(1200);
        const city = await page.evaluate(() => { const c = CG.map.city, p = CG.map.badgePoint('capital'), q = CG.map.projectSite('capital'); return c && { ...c, above: p && q ? q.y - p.y : 0 }; });
        if (!city || city.founded.join() !== 'bank' || city.rising.length || !(city.clear > .45) || !(city.above > 0)) bad.push('the Capital city is wrong (' + JSON.stringify(city) + ')');
        // the Rail Office lays rails on every route, and trains run on them in place of wagons
        const rail = await page.evaluate(async () => { CG.game.shared.purse.coins += 1e7; (await import('./src/core/tree.js')).foundInstitution(CG.game, 'transport'); for (let i = 0; i < 60 && !(CG.map.trains > 0 && !CG.map.wagons); i++) { CG.meter.flow['gulch>ridge'] = 4; await new Promise(r => setTimeout(r, 500)); } return { kind: CG.map.routeKind, trains: CG.map.trains, wagons: CG.map.wagons, routes: CG.map.routes.join(), fleets: CG.map.fleets }; }); // the wagons out on the road go home first, then the trains leave their depots (the ring, part 2)
        if (rail.kind !== 'rail' || !(rail.trains > 0) || rail.wagons || !rail.routes.includes('gulch>ridge')) bad.push('the Rail Office did not lay rails (' + JSON.stringify(rail) + ')');
        await page.evaluate(() => document.getElementById('capTabContracts').click()); await sleep(300);
        // with the Capital built and its card closed, at the home view, the labels still keep off the towns and the dome
        const cv = await page.evaluate(async () => { CG.mapui.close(); const r = CG.map.rig; Object.assign(r.t, r.home); Object.assign(r.c, r.home); r.flick = null; await new Promise(q => setTimeout(q, 900)); return CG.mapui.cover(); });
        if (Object.values(cv.share).some(v => v > 1 / 3) || cv.mids.length) bad.push('map labels cover their towns with the Capital built (' + JSON.stringify(cv) + ')');
      }
      bad.push(...errs);
      console.log('map ' + name, bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
      failed += bad.length ? 1 : 0;
      await page.close();
    }
  } finally { await b9.close(); srv9.close(); }

  // save slots: a new game in slot 2, a save loaded into it from text, back to slot 1, and the title says Continue
  const srv4 = await start(0), b4 = await chromium.launch();
  try {
    const page = await b4.newPage({ viewport: { width: 400, height: 860 } }), errs = [], bad = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(srv4.url + '?coach=off&start=gulch');
    await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    await waitFor(page, () => CG.town && CG.town.frames > 5);
    const tap = async sel => { await page.evaluate(q => { CG.play.openMenu(); setTimeout(() => document.querySelector(q).click(), 50); }, sel).catch(() => {}); };
    const inGame = () => waitFor(page, () => window.CG && CG.town && CG.town.frames > 5, 15000);
    await page.evaluate(() => { CG.game.town.coins = 12345; });
    await tap('#sheet [data-slot="2"]'); await sleep(500);
    if (!await inGame()) bad.push('slot 2 did not start');
    const s2 = await page.evaluate(() => ({ slot: localStorage.getItem('cg-slot'), coins: CG.game.town.coins }));
    if (s2.slot !== '2' || s2.coins > 1000) bad.push('slot 2 is not a new game (' + JSON.stringify(s2) + ')');
    // load slot 1's save into slot 2 through the paste box (two taps on Load save)
    await page.evaluate(async () => {
      CG.play.openMenu(); await new Promise(r => setTimeout(r, 50));
      const box = document.getElementById('saveIn'); box.value = localStorage.getItem('cg-save'); box.dispatchEvent(new Event('input'));
      document.getElementById('loadSave').click(); setTimeout(() => document.getElementById('loadSave').click(), 50);
    }).catch(() => {});
    await sleep(800);
    if (!await inGame()) bad.push('the loaded save did not start');
    const s3 = await page.evaluate(() => ({ slot: localStorage.getItem('cg-slot'), coins: CG.game.town.coins }));
    if (s3.slot !== '2' || s3.coins < 12000) bad.push('the pasted save did not load into slot 2 (' + JSON.stringify(s3) + ')');
    const junk = await page.evaluate(async () => {
      CG.play.openMenu(); await new Promise(r => setTimeout(r, 50));
      const box = document.getElementById('saveIn'); box.value = 'not a save'; document.getElementById('loadSave').click();
      const m = box.parentElement.querySelector('.warn'); return !!m && !m.hidden && /not a Copper Gulch save/.test(m.textContent);
    });
    if (!junk) bad.push('a bad save gave no plain message');
    await page.evaluate(() => { CG.game.town.coins = 777; });
    await tap('#sheet [data-slot="1"]'); await sleep(500);
    if (!await inGame()) bad.push('slot 1 did not start again');
    const s1 = await page.evaluate(() => ({ slot: localStorage.getItem('cg-slot'), coins: CG.game.town.coins, two: JSON.parse(localStorage.getItem('cg-save-2')).game.towns.gulch.coins }));
    if (s1.slot !== '1' || s1.coins < 12000 || Math.abs(s1.two - 777) > 200) bad.push('switching back lost a game (' + JSON.stringify(s1) + ')');
    bad.push(...(await check(page)).map(b => 'slots: ' + b));
    await page.evaluate(() => { CG.play.openMenu(); setTimeout(() => document.getElementById('toTitle').click(), 50); }).catch(() => {});
    await sleep(800); await waitFor(page, () => window.CG && CG.ready && document.getElementById('play'));
    const title = await page.evaluate(() => ({ play: document.getElementById('play').textContent, line: !document.getElementById('slotLine').hidden, game: !!CG.game }));
    if (title.play !== 'Continue' || !title.line || title.game) bad.push('the title did not offer Continue (' + JSON.stringify(title) + ')');
    bad.push(...errs);
    console.log('slots', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await b4.close(); srv4.close(); }

  // the charter: two taps on Sign the charter start the town over (the page reloads into it) with the deed kept; a
  // perk is picked with two taps and counts
  const srv6 = await start(0), b6 = await chromium.launch();
  try {
    const page = await b6.newPage({ viewport: { width: 400, height: 860 } }), errs = [], bad = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(srv6.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    await waitFor(page, () => CG.town && CG.town.frames > 5);
    await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town;
      t.buildings.saw = 8; t.bestWave = 34; t.wave = 34; t.coins = 5e4; t.lifetime = 1e5; await wait(600);
      document.getElementById('perksBtn').click(); await wait(200);
      const s = document.getElementById('signCharter'); s.click(); await wait(100); s.click();
    }).catch(() => {});
    await sleep(800);
    if (!await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5, 15000)) bad.push('the game did not come back after signing');
    const after = await page.evaluate(() => { const g = CG.game, t = g.town; return { deeds: g.shared.charter.deeds, wave: t.wave, saw: t.level('saw'), coins: t.coins, perks: !document.getElementById('perksBtn').hidden, on: document.getElementById('perksBtn').classList.contains('dot') }; });
    if (after.deeds !== 2 || after.wave !== 1 || after.saw || after.coins < 4e4) bad.push('signing did not start the town over with 2 deeds and the purse kept (' + JSON.stringify(after) + ')');
    if (!after.perks || !after.on) bad.push('the Perks button is not waiting for a pick');
    const pick = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), g = CG.game;
      document.getElementById('perksBtn').click(); await wait(300);
      const go = document.querySelector('#sheet [data-perk="trade:a"]'); go.click(); await wait(100);
      const once = g.shared.charter.perks.trade; document.querySelector('#sheet [data-perk="trade:a"]').click(); await wait(400);
      return { once: once === undefined, picked: g.shared.charter.perks.trade === 'a', counts: g.town.mods.factor('prod') > 1.19, shown: /Your\sfirst\sdeed\sperk/.test(document.getElementById('sheet').textContent), held: /You have\s*2 deeds/.test(document.getElementById('deedsHeld').textContent) };
    });
    for (const [k, v] of Object.entries(pick)) if (!v) bad.push('perk pick: not ' + k);
    bad.push(...(await check(page)).map(b => 'charter: ' + b), ...errs);
    console.log('charter', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await b6.close(); srv6.close(); }

  // What's new: a device with a save that last saw an older version gets the card on the title; Got it closes it for
  // good; a brand-new player never sees it
  const srv5 = await start(0), b5 = await chromium.launch();
  try {
    const page = await b5.newPage({ viewport: { width: 400, height: 860 } }), errs = [], bad = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(srv5.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
    if (await page.evaluate(() => !!document.getElementById('news'))) bad.push('a new player saw What\'s new');
    await page.evaluate(() => { document.getElementById('play').click(); });
    await waitFor(page, () => CG.town && CG.town.frames > 3);
    await page.evaluate(() => { CG.leave('title'); }).catch(() => {});
    await sleep(800); await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => localStorage.setItem('cg-news', '2026.11.16-12')); await page.reload(); await waitFor(page, () => window.CG && CG.ready && (!CG.scene || CG.scene.frames > 3));
    const shown = await page.evaluate(() => { const n = document.getElementById('news'); return n ? n.querySelectorAll('li').length : 0; });
    if (!shown) bad.push('What\'s new did not show after an update');
    // in landscape every line can be reached: Got it stays on screen and the list scrolls (2026.11.18-15 review)
    await page.setViewportSize({ width: 860, height: 400 }); await sleep(300);
    const land = await page.evaluate(() => { const ok = document.getElementById('newsOk').getBoundingClientRect(), b = document.querySelector('#news .newsbody');
      b.scrollTop = b.scrollHeight; const last = [...b.querySelectorAll('li')].pop().getBoundingClientRect(), br = b.getBoundingClientRect();
      return { ok: ok.bottom <= innerHeight && ok.top >= 0, last: last.bottom <= br.bottom + 1 && last.top >= br.top - 1 }; });
    if (!land.ok) bad.push('in landscape Got it on What\'s new is off the screen');
    if (!land.last) bad.push('in landscape the last line of What\'s new cannot be scrolled to');
    if (process.env.CG_NEWS_SHOT) await page.screenshot({ path: process.env.CG_NEWS_SHOT });
    await page.setViewportSize({ width: 400, height: 860 }); await sleep(300);
    bad.push(...(await check(page)).map(b => 'news: ' + b));
    await page.evaluate(() => document.getElementById('newsOk').click()); await sleep(200);
    await page.reload(); await waitFor(page, () => window.CG && CG.ready);
    if (await page.evaluate(() => !!document.getElementById('news'))) bad.push('What\'s new came back after Got it');
    bad.push(...errs);
    console.log('news', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await b5.close(); srv5.close(); }

  // The old-save bonus (M7): a device with the old game's save gives its first game 2 deeds for 200K old coins, shows the
  // head start card, leaves the old save as it was, and a second new game on the device gets none.
  const srvPi = await start(0), bPi = await chromium.launch();
  try {
    const page = await bPi.newPage({ viewport: { width: 400, height: 860 } }), errs = [], bad = [];
    page.on('pageerror', e => errs.push(e.message));
    const OLD = JSON.stringify({ v: 13, stats: { coins: 2e5 } });
    await page.goto(srvPi.url + 'version.json');
    await page.evaluate(old => { localStorage.clear(); localStorage.setItem('copper-gulch-save-v1', old); }, OLD);
    await page.goto(srvPi.url); await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { const n = document.getElementById('newsOk'); if (n) n.click(); document.getElementById('play').click(); });
    await waitFor(page, () => CG.town && CG.town.frames > 3 && CG.coach);
    const first = await page.evaluate(async () => {
      const g = CG.game, wait = ms => new Promise(r => setTimeout(r, ms));
      CG.coach.skipAll(); delete g.shared.seen.pioneer; g.cardAt = null; for (let i = 0; i < 20; i++) g.step(); CG.coach.wake();
      for (let i = 0; i < 60 && CG.coach.current !== 'pioneer'; i++) await wait(100);
      const card = document.querySelector('.coachcard');
      return { deeds: g.shared.charter.deeds, mark: localStorage.getItem('cg-pioneer'), old: localStorage.getItem('copper-gulch-save-v1'), card: CG.coach.current, text: card ? card.textContent.replace(/\s+/g, ' ') : '' };
    });
    if (first.deeds !== 2) bad.push('the first game got ' + first.deeds + ' deeds, not 2');
    if (first.mark !== '2') bad.push('the device was not marked (' + first.mark + ')');
    if (first.old !== OLD) bad.push('the old save changed');
    if (first.card !== 'pioneer' || !/starts with 2\sdeeds/.test(first.text)) bad.push('the head start card did not show its 2 deeds (' + first.card + ', ' + first.text.slice(0, 80) + ')');
    bad.push(...(await check(page)).map(b => 'pioneer: ' + b));
    // a second new game on the device: no deeds
    await page.evaluate(() => { CG.leave('title'); }).catch(() => {});
    await sleep(800); await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { ['cg-save', 'cg-save-2', 'cg-save-3', 'cg-slot'].forEach(k => localStorage.removeItem(k)); });
    await page.reload(); await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { const n = document.getElementById('newsOk'); if (n) n.click(); document.getElementById('play').click(); });
    await waitFor(page, () => CG.town && CG.town.frames > 3);
    const second = await page.evaluate(() => CG.game.shared.charter.deeds);
    if (second !== 0) bad.push('a second new game on the device got ' + second + ' deeds');
    bad.push(...errs);
    console.log('pioneer', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bPi.close(); srvPi.close(); }

  // Badges (M7, Juice and extras part 5): no Badges part on Menu before the first one; with every badge earned (the
  // longest list, Pioneer too) the part is Menu's first, its count matches its chips, and every chip is whole inside the
  // sheet with a gap to the next, at the narrowest phone turned both ways; a badge earned after the Badges card shows its
  // banner (a real boss wave played to its end with no raider through).
  const srvBd = await start(0), bBd = await chromium.launch();
  try {
    const bad = [];
    for (const [width, height] of [[360, 780], [780, 360]]) {
      const page = await bBd.newPage({ viewport: { width, height } }), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(srvBd.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => { localStorage.clear(); const n = document.getElementById('newsOk'); if (n) n.click(); document.getElementById('play').click(); });
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 3 && CG.play);
      // the part and the badge count read at one moment: the test start (?start=gulch) earns Copper Gulch and the bandit
      // boss on its first steps, so a part read as "no badge yet" raced that step and read red once in 2026.12.12-2's
      // smoke (tools/badge-start-probe.js: the Menu opened before the step in 8 of 8 runs there)
      const none = await page.evaluate(async () => {
        const B = await import(new URL('src/core/badges.js', location.href).href);
        const n = B.badgeCount(CG.game); CG.play.openMenu(); const x = !!document.getElementById('badgeList'); // one tick: the sheet is built as it opens
        await new Promise(r => setTimeout(r, 300)); CG.play.sheets.close();
        return x !== n > 0 ? (x ? 'a Badges part with no badge earned' : 'no Badges part with ' + n + ' badges earned') : '';
      });
      if (none) bad.push(width + ': ' + none);
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), B = await import(new URL('src/core/badges.js', location.href).href), Data = await import(new URL('src/data/badges.js', location.href).href);
        const g = CG.game; for (const b of Data.BADGES) B.earnBadge(g, b.id, true);
        CG.play.openMenu(); await wait(500);
        const sh = document.getElementById('sheet'), list = document.getElementById('badgeList');
        if (!list) return { miss: 'no Badges part' };
        const head = list.parentElement.querySelector('h3').textContent, first = sh.querySelector('.sec') === list.parentElement;
        const chips = [...list.querySelectorAll('.badge')], box = sh.getBoundingClientRect(), out = [], tight = [], cut = [];
        for (const c of chips) {
          const q = c.getBoundingClientRect();
          if (q.left < box.left || q.right > box.right) out.push(c.dataset.badge);
          // the text's own width against the chip's room (never scrollWidth, which rounds a cut away)
          const rg = document.createRange(); rg.selectNodeContents(c); const tw = rg.getBoundingClientRect().width, cs = getComputedStyle(c);
          if (tw > q.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2 + 0.5) cut.push(c.dataset.badge);
          const nx = c.nextElementSibling; if (nx) { const p = nx.getBoundingClientRect(); if (Math.abs(p.top - q.top) < 2 && p.left - q.right < 4) tight.push(c.dataset.badge); }
        }
        return { head, first, n: chips.length, got: list.querySelectorAll('.badge.got').length, out, tight, cut };
      });
      if (r.miss) bad.push(width + ': ' + r.miss);
      else {
        if (!r.first) bad.push(width + ': Badges is not the first part of Menu');
        if (r.head !== 'Badges · ' + r.got + ' of ' + r.n || r.n !== 20) bad.push(width + ': the heading "' + r.head + '" against ' + r.got + ' of ' + r.n + ' chips (want 20 with Pioneer)');
        if (r.out.length) bad.push(width + ': chips past the sheet ' + r.out.join(' '));
        if (r.cut.length) bad.push(width + ': chips whose name is cut ' + r.cut.join(' '));
        if (r.tight.length) bad.push(width + ': chips with no gap to the next ' + r.tight.join(' '));
      }
      // a tap on a chip puts its line under the list, the chip proved on top where the tap lands, and the line in the sheet
      const tap = await page.evaluate(async () => {
        const list = document.getElementById('badgeList'), chip = list && list.querySelector('[data-badge="clean"]');
        if (!chip) return 'no Perfect boss wave chip';
        chip.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 200));
        const q = chip.getBoundingClientRect(), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        if (top !== chip) return 'the chip is under ' + (top ? top.className || top.tagName : 'nothing');
        chip.click(); await new Promise(r => setTimeout(r, 150));
        const how = document.getElementById('badgeHow'), sh = document.getElementById('sheet').getBoundingClientRect(), h = how.getBoundingClientRect();
        if (how.textContent !== 'Perfect boss wave. You beat a boss wave with no raider getting through.') return 'the line read "' + how.textContent + '"';
        if (h.left < sh.left || h.right > sh.right) return 'the line runs past the sheet';
        return '';
      });
      if (tap) bad.push(width + ': ' + tap);
      bad.push(...(await check(page)).map(b => width + ' badges: ' + b));
      // the banner: the card seen, then a boss wave beaten with none through (the badge given back first)
      const banner = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), D = await import(new URL('src/core/defense.js', location.href).href);
        const g = CG.game, t = g.town; CG.play.sheets.close(); delete g.shared.badges.got.clean; g.shared.seen.badges = true;
        t.bestWave = 19; t.wave = 20; D.setHold(g, t, false); t.waves.phase = 'break'; t.waves.timer = 0;
        if (!D.startWave(g, t)) return 'wave 20 did not start';
        t.waves.queue = []; t.waves.foes = []; t.waves.leaks = 0; g.step(); D.setHold(g, t, true);
        for (let i = 0; i < 30; i++) { const b = [...document.querySelectorAll('.toast')].find(x => /New badge/.test(x.textContent)); if (b) return b.textContent.trim(); await wait(100); }
        return 'none';
      });
      if (banner !== 'New badge. Perfect boss wave. You beat a boss wave with no raider getting through.') bad.push(width + ': the banner read "' + banner + '"');
      bad.push(...errs);
      await page.close();
    }
    console.log('badges', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bBd.close(); srvBd.close(); }

  // The phone home view frames the road (2026.11.26-4): in every town at the phone sizes, at least 95% of each lane
  // (from where its raiders come out) lies clear of the screen's left and right edges at home, so no raider walks half
  // off the screen. Seen red on 2026.11.26-3's camera: the Gulch 17% off the side, the Ridge 29%, Silver Falls 28%.
  // The top bar covering an entrance's mouth is not this check's matter (sliding sideways cannot move it); the probe
  // (tools/road-probe.js) prints it.
  const srvRd = await start(0), bRd = await chromium.launch();
  try {
    const { ROAD_CHECK } = await import('./road-probe.js'), bad = [];
    for (const [w, h] of [[400, 860], [430, 930]]) for (const town of ['drycreek', 'gulch', 'ridge', 'pinehollow', 'falls', 'mesa', 'radium']) {
      const page = await bRd.newPage({ viewport: { width: w, height: h } }), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(srvRd.url + '?coach=off&start=' + town); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => { const ok = document.getElementById('newsOk'); if (ok) ok.click(); localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5);
      const r = await page.evaluate(`(${ROAD_CHECK.toString()})()`);
      if (r.side.some(x => x > .05)) bad.push(town + ' at ' + w + 'x' + h + ': road off the side ' + JSON.stringify(r.side));
      if (r.padPx < 30) bad.push(town + ' at ' + w + 'x' + h + ': pads ' + r.padPx + ' px');
      if (errs.length) bad.push(town + ': ' + errs[0]);
      await page.close();
    }
    console.log('road', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bRd.close(); srvRd.close(); }

  // The Tesla Coil (M6b part 2a): in Thunder Mesa a pad's card offers it once wave 4 opens it, its card shows the spark
  // and the sky, and a real tap on its tower opens it, at phone and landscape sizes; the Gulch's pads never offer it.
  // A spark is drawn when it fires.
  const srvT = await start(0), bT = await chromium.launch();
  try {
    const bad = [];
    for (const [name, vp] of Object.entries({ phone: [400, 860], land: [860, 400] })) for (const town of ['mesa', 'gulch']) {
      const page = await bT.newPage({ viewport: { width: vp[0], height: vp[1] } }), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(srvT.url + '?coach=off&start=' + town); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => { const ok = document.getElementById('newsOk'); if (ok) ok.click(); localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5);
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms)), g = CG.game, t = g.town, out = {};
        g.shared.purse.coins = 1e9; t.coins = 1e9; t.wave = 5;
        t.sell = {}; for (const k of ['aluminum', 'rubber']) { t.goods[k] = 5000; t.sell[k] = false; }
        await wait(400);
        const pad = t.def.board.spots.findIndex((_, i) => !t.towers.some(x => x.spot === i) && !(t.def.board.pits || []).includes(i));
        CG.play.openSpot(pad); await wait(200);
        const btn = document.querySelector('#card .build[data-kind="tesla"]');
        out.offered = !!btn;
        if (!btn) return out;
        out.enabled = !btn.disabled; btn.click(); await wait(300);
        out.built = t.towers.some(x => x.spot === pad && x.kind === 'tesla'); out.pad = pad;
        CG.play.openSpot(pad); await wait(300);
        const txt = document.getElementById('card').textContent;
        out.lines = ['Each spark hits', 'Up to 3 raiders', 'Hits airships'].filter(s => !txt.includes(s));
        CG.play.close();
        // a raider by the coil: the battle fires and the spark is drawn
        const D = await import(new URL('src/core/defense.js', location.href).href), road = D.roadOf(t), P = await import(new URL('src/core/path.js', location.href).href);
        let best = 0, bd = 1e9; for (let s = 0; s < road.length; s += .1) { const d = P.dist(t.def.board.spots[pad], P.pointAt(road, s)); if (d < bd) { bd = d; best = s; } }
        const before = CG.town.fxDrawn('spark');
        Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] });
        t.waves.foes.push({ id: 9001, kind: 'brute', lane: 0, hp: 1e12, max: 1e12, s: best, slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 }, { id: 9002, kind: 'raider', lane: 0, hp: 1e12, max: 1e12, s: Math.max(0, best - .5), slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 });
        await wait(1500);
        out.spark = CG.town.fxDrawn('spark') - before;
        t.waves.foes = t.waves.foes.filter(f => f.id < 9000); t.waves.phase = 'break'; t.waves.timer = 999;
        return out;
      });
      if (town === 'gulch') { if (r.offered) bad.push(name + ': a Gulch pad offers the Tesla Coil'); }
      else {
        if (!r.offered) bad.push(name + ': no Tesla Coil on a Mesa pad at wave 5');
        else if (!r.enabled || !r.built) bad.push(name + ': the Tesla Coil did not build ' + JSON.stringify(r));
        else {
          for (const s of r.lines) bad.push(name + ': the Tesla card has no "' + s + '"');
          if (!(r.spark > 0)) bad.push(name + ': no spark drawn when the Tesla fired (' + r.spark + ')');
          const taps = await tapEverything(page);
          for (const m of taps.miss.filter(x => x.includes('spot:' + r.pad + ' ')).slice(0, 3)) bad.push(name + ': tap: ' + m);
          if (!taps.tried) bad.push(name + ': tap: nothing could be tapped');
        }
      }
      if (errs.length) bad.push(name + ' ' + town + ': ' + errs[0]);
      await page.close();
    }
    console.log('tesla', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bT.close(); srvT.close(); }

  // The Airfield (M6b, the airfield part 1): in Thunder Mesa a real tap on the Airfield opens its sheet with the
  // highlight on it, the sheet shows the price over what you have (red when short) and builds it, then lists every
  // place with the Mesa picked; the planes are drawn over the Mesa, a plane's shot is drawn when it fires, and the map
  // shows them over the place they patrol. Copper Gulch has none.
  const srvAir = await start(0), bAir = await chromium.launch();
  try {
    const bad = [];
    for (const [name, vp] of Object.entries({ phone: [400, 860], land: [860, 400] })) for (const town of ['mesa', 'gulch']) {
      const page = await bAir.newPage({ viewport: { width: vp[0], height: vp[1] } }), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(srvAir.url + '?coach=off&start=' + town); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => { const ok = document.getElementById('newsOk'); if (ok) ok.click(); localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5);
      if (town === 'gulch') {
        const none = await page.evaluate(() => CG.town.projectAir() === null && !CG.town.planesDrawn().visible);
        if (!none) bad.push(name + ': Copper Gulch shows an Airfield or planes');
        if (errs.length) bad.push(name + ' gulch: ' + errs[0]);
        await page.close(); continue;
      }
      // a real tap where the Airfield is drawn (slid to the middle first, as a spotlight slides it)
      const p = await page.evaluate(async () => {
        const wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view').getBoundingClientRect();
        CG.town.bring({ air: true }, cv.width / 2, cv.height / 2); await wait(1200);
        const q = CG.town.projectAir(); return q ? { x: q.x + cv.left, y: q.y + cv.top } : null;
      });
      if (!p) { bad.push(name + ': the Airfield is not on screen'); await page.close(); continue; }
      for (const type of ['mousePressed', 'mouseReleased']) await page.cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 });
      await new Promise(r => setTimeout(r, 300));
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms)), g = CG.game, t = g.town, out = {};
        out.sheet = CG.play.sheets.current; out.title = (document.querySelector('#sheet h2') || {}).textContent;
        out.lit = !!(CG.town.selection.target && CG.town.selection.target.air);
        const go = document.getElementById('buildAir');
        out.offered = !!go; out.short = document.querySelectorAll('#sheet .airprice .short').length; out.blocked = !!(go && go.disabled);
        g.shared.purse.coins = 1e9; t.sell = t.sell || {}; for (const k of ['aluminum', 'fuel', 'motors']) { t.goods[k] = 5000; t.sell[k] = false; } // selling off first, or auto-sell sells them (PLAN.md)
        await wait(500);
        out.enabled = !!go && !go.disabled; out.shortAfter = document.querySelectorAll('#sheet .airprice .short').length;
        if (go) go.click(); await wait(500);
        out.built = !!(g.shared.air && g.shared.air.built);
        const picks = [...document.querySelectorAll('#sheet .airseg .btn')];
        out.places = picks.length; out.picked = picks.filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.town).join();
        out.small = picks.filter(b => b.getBoundingClientRect().height < 30).length;
        // each plane's job (the airfield, part 2): two buttons a plane, a tap on Freight sets it and shows the freight
        // line, a tap on Patrol sets it back
        const jb = [...document.querySelectorAll('#sheet .airjobs .btn')];
        out.jobs = jb.length; out.jobSmall = jb.filter(b => b.getBoundingClientRect().height < 30).length;
        const fr = jb.find(b => b.dataset.plane === '1' && b.dataset.job === 'freight');
        if (fr) fr.click(); await wait(300);
        const line = document.querySelector('#sheet .airfreight');
        out.freightOn = !!fr && g.shared.air.jobs[1] === 'freight' && fr.getAttribute('aria-pressed') === 'true';
        out.freightLine = !!(line && line.textContent && line.getBoundingClientRect().height > 0);
        out.shownFreight = CG.town.planesDrawn().shown; // one plane on patrol: one drawn over the town
        const pa = jb.find(b => b.dataset.plane === '1' && b.dataset.job === 'patrol');
        if (pa) pa.click(); await wait(300);
        out.patrolBack = g.shared.air.jobs[1] === 'patrol' && !!line && line.getBoundingClientRect().height === 0 && CG.town.planesDrawn().shown === 2;
        // the planes' rows and the Where to patrol heading each in their own place: none sits over another (a pinned row did)
        const rows = [...document.querySelectorAll('#sheet .airjob'), ...[...document.querySelectorAll('#sheet h3')].filter(h => h.textContent === 'Where to patrol')].map(n => n.getBoundingClientRect());
        out.overlap = rows.some((a, i) => rows.some((b, j) => j > i && a.bottom > b.top + 1 && b.bottom > a.top + 1));
        // Auto patrol (the airfield, part 3): off, then a tap turns it on and another off
        const au = document.getElementById('airAuto');
        out.autoSmall = !au || au.getBoundingClientRect().height < 30;
        out.autoOff = !!au && !g.shared.air.auto && au.getAttribute('aria-pressed') === 'false';
        if (au) au.click(); await wait(300);
        out.autoOn = !!au && g.shared.air.auto === true && au.getAttribute('aria-pressed') === 'true';
        if (au) au.click(); await wait(300);
        out.autoBack = !g.shared.air.auto;
        // the upgrades: three cards, a tap on More planes starts it (coins paid), the sending line shows and the others
        // wait; the Mesa's goods finish it and the sheet shows a third plane's row and three planes over the town
        const cards = [...document.querySelectorAll('#sheet .airup')];
        out.ups = cards.map(c => c.dataset.up).join();
        const ur = cards.map(c => c.getBoundingClientRect());
        out.upOverlap = ur.some((a, i) => ur.some((b, j) => j > i && a.bottom > b.top + 1 && b.bottom > a.top + 1));
        out.upSmall = [...document.querySelectorAll('#sheet .airup .btn')].filter(b => b.getBoundingClientRect().height < 30).length;
        g.shared.purse.coins = Math.max(g.shared.purse.coins, 5e6);
        const coins0 = g.shared.purse.coins, up = document.querySelector('#sheet .airup .btn[data-up="planes"]');
        t.sell = { ...(t.sell || {}), airships: false, motors: false }; t.goods.airships = 0; t.goods.motors = 0;
        if (up) up.click(); await wait(400);
        // the card's level line says it is under way, in gold (clarity fix 8as: no line under the parts since this release)
        const sending = [...document.querySelectorAll('#sheet .airup[data-up="planes"] small')].find(n => / under way$/.test(n.textContent) && !n.classList.contains('airwait'));
        out.started = !!g.shared.air.work && g.shared.air.work.id === 'planes' && coins0 - g.shared.purse.coins > 1000;
        out.sending = !!sending && sending.getBoundingClientRect().height > 0;
        // no other Upgrade button while it runs, and their lines say they come after it (clarity fix 8ap)
        out.othersWait = [...document.querySelectorAll('#sheet .airup .btn')].filter(b => b.dataset.up !== 'planes').every(b => b.getBoundingClientRect().height === 0) && [...document.querySelectorAll('#sheet .airup')].filter(c => c.dataset.up !== 'planes').every(c => / after More planes/.test(c.textContent));
        t.goods.airships = 40; t.goods.motors = 80; await wait(1500);
        out.done = !g.shared.air.work && g.shared.air.ups.planes === 1;
        out.jobsAfter = document.querySelectorAll('#sheet .airjobs .btn').length;
        out.shownAfter = CG.town.planesDrawn().shown;
        out.shadowsAfter = CG.town.planesDrawn().shadows; // a soft shadow under each plane (clarity fix 8ag)
        CG.play.sheets.close(); await wait(200);
        out.litAfter = !!(CG.town.selection.target && CG.town.selection.target.air);
        out.planes = CG.town.planesDrawn().visible;
        // the home view: the planes circle the middle of the town, and the Airfield's slide had moved the map to its edge
        CG.town.rig.reset(); await wait(1200);
        // a raider on the road: the planes fire and each shot is drawn (no tower stands in this new Mesa)
        const before = CG.town.fxDrawn('bolt');
        Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] });
        t.waves.foes.push({ id: 9101, kind: 'brute', lane: 0, hp: 1e12, max: 1e12, s: 6, slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 });
        await wait(2500);
        out.shots = CG.town.fxDrawn('bolt') - before;
        out.onScreen = CG.town.planesDrawn().at.filter(q => q && q.x > 0 && q.y > 0 && q.x < innerWidth && q.y < innerHeight).length;
        // big enough to read as a plane at the home view (clarity fix 8ap: about 25 px wide, it read as a sign)
        out.wing = Math.min(...CG.town.planesDrawn().wing);
        // and still over the screen with the view moved to the board's corner, where the fight shots had left it (8ap)
        { const r = CG.town.rig; Object.assign(r.t, { x: 0, z: 0 }); await wait(4000); out.onScreenPanned = CG.town.planesDrawn().at.filter(q => q && q.x > 0 && q.y > 0 && q.x < innerWidth && q.y < innerHeight).length; r.reset(); }
        t.waves.foes = t.waves.foes.filter(f => f.id < 9000); t.waves.phase = 'break'; t.waves.timer = 999;
        return out;
      });
      if (r.sheet !== 'airfield') bad.push(name + ': a tap on the Airfield opened ' + r.sheet);
      else {
        if (r.title !== 'Airfield · Thunder Mesa') bad.push(name + ': the Airfield sheet is titled ' + r.title);
        if (!r.lit) bad.push(name + ': no highlight on the Airfield while its sheet is open');
        if (!r.offered || !r.blocked || !r.short) bad.push(name + ': the unbuilt Airfield does not show its price short and its button off ' + JSON.stringify(r));
        if (!r.enabled || r.shortAfter) bad.push(name + ': the Airfield cannot be built with the coins and goods there ' + JSON.stringify(r));
        if (!r.built || r.picked !== 'mesa' || r.places < 1 || r.small) bad.push(name + ': the built Airfield sheet is wrong ' + JSON.stringify(r));
        if (r.litAfter) bad.push(name + ': the Airfield stays lit after its sheet closed');
        if (r.overlap) bad.push(name + ': the planes\' rows sit over each other or over Where to patrol');
        if (r.jobs !== 4 || r.jobSmall) bad.push(name + ': each plane does not get a Patrol and a Freight button 30 px tall ' + JSON.stringify(r));
        if (!r.freightOn || !r.freightLine || !r.patrolBack || r.shownFreight !== 1) bad.push(name + ': a tap on Freight or Patrol does not set the plane\'s job and its line ' + JSON.stringify(r));
        if (r.autoSmall || !r.autoOff || !r.autoOn || !r.autoBack) bad.push(name + ': Auto patrol is not off at first, or a tap does not turn it on and off ' + JSON.stringify(r));
        if (r.ups !== 'planes,payload,range' || r.upOverlap || r.upSmall) bad.push(name + ': the Airfield upgrades are not three cards apart with buttons 30 px tall ' + JSON.stringify(r));
        if (!r.started || !r.sending || !r.othersWait || !r.done || r.jobsAfter !== 6 || r.shownAfter !== 3) bad.push(name + ': More planes does not start, wait for its goods and add a third plane ' + JSON.stringify(r));
        if (!r.planes || !r.onScreen) bad.push(name + ': the planes are not drawn over the Mesa ' + JSON.stringify(r));
        if (!(r.wing >= 32) || !r.onScreenPanned) bad.push(name + ': a plane under 32 px wide at the home view, or off screen with the view at the board\'s corner (wing ' + r.wing + ', ' + r.onScreenPanned + ' on screen)');
        if (r.shadowsAfter !== r.shownAfter) bad.push(name + ': not one shadow under each plane (' + r.shadowsAfter + ' for ' + r.shownAfter + ')');
        if (!(r.shots > 0)) bad.push(name + ': no plane shot drawn when they fired (' + r.shots + ')');
      }
      // the map: the planes circle the Mesa
      const m = await page.evaluate(async () => {
        // a Mesa-only game has one place and no map: its outpost opens it, as founding the Mesa does
        const wait = ms => new Promise(res => setTimeout(res, ms)); if (!CG.game.towns.tarseep) CG.game.addTown('tarseep'); CG.openMap();
        for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await wait(100);
        const out = CG.map && CG.map.planesShown ? CG.map.planesShown() : null;
        // the label of the place the planes patrol carries a plane, and no other label does; its card says it (clarity fix 8ag)
        // until the Mesa's label is placed: 300 ms after the map's fifth frame it was still hidden on about half the runs,
        // with or without the plane on it (clarity fix 8ap, six probe runs each way), so the check read the placer timing
        await wait(300);
        for (let i = 0; i < 30 && document.querySelector('.mapbadge[data-site="mesa"]')?.hidden; i++) await wait(100);
        const shows = id => { const n = document.querySelector('.mapbadge[data-site="' + id + '"] .mplane'); return !!n && !n.hidden && n.getBoundingClientRect().width > 0; };
        if (out) { out.mark = shows('mesa'); out.markElse = shows('tarseep'); }
        const mb = document.querySelector('.mapbadge[data-site="mesa"]'); if (mb) mb.click(); await wait(400);
        const line = document.querySelector('#mapCard .airline');
        if (out) out.cardLine = line ? line.textContent : '';
        return out;
      });
      if (r.built && (!m || !m.visible || m.over !== 'mesa')) bad.push(name + ': the map does not show the planes over the Mesa ' + JSON.stringify(m));
      if (r.built && m && (!m.mark || m.markElse || !/^[0-9] planes from the Airfield patrol here[.]$/.test(m.cardLine) || m.shadows < 1)) bad.push(name + ': the map label and card of the place the planes patrol do not say so ' + JSON.stringify(m));
      if (errs.length) bad.push(name + ' mesa: ' + errs[0]);
      await page.close();
    }
    console.log('airfield', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bAir.close(); srvAir.close(); }

  // The sky lane (M6b part 2b): in Thunder Mesa an airship flies out of the cloud bank at the sky lane's height with
  // its shadow on the ground, stays on screen at the home view, and a real tap on it opens its raider card with the
  // ring under it; the cloud bank swells before a wave with airships. Copper Gulch has no sky and no cloud bank.
  // Radium Springs (Radium part 2a) has its own sky lane out of a storm, checked the same way but for the Mesa's airship
  // card and its pirate airship.
  const srvS = await start(0), bS = await chromium.launch();
  try {
    const bad = [], stressed = [];
    for (const [name, vp] of Object.entries({ phone: [400, 860], land: [860, 400] })) for (const town of ['mesa', 'gulch', 'radium']) {
      const page = await bS.newPage({ viewport: { width: vp[0], height: vp[1] } }), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(srvS.url + '?coach=off&start=' + town); await waitFor(page, () => window.CG && CG.ready);
      // a missing Play button says what the page was (2026.12.12-6: one run stopped here on a null, with nothing printed)
      const noPlay = await page.evaluate(() => { const ok = document.getElementById('newsOk'); if (ok) ok.click(); localStorage.clear(); const p = document.getElementById('play'); if (p) { p.click(); return ''; } return location.href + ' title ' + !!document.getElementById('title') + ' game ' + !!CG.game + ' body ' + document.body.className + ' sw ' + !!(navigator.serviceWorker && navigator.serviceWorker.controller); });
      if (noPlay) { bad.push(name + ' ' + town + ': no Play button on the title (' + noPlay + ')'); await page.close(); continue; }
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5);
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms)), v = CG.town, t = CG.game.town, cv = document.getElementById('view'), out = {};
        const D = await import(new URL('src/core/defense.js', location.href).href);
        out.sky = !!t.def.board.sky; out.entrances = v.entrances();
        if (!out.sky) return out;
        // a wave with airships is next: the cloud bank swells
        CG.play.close(); t.wave = D.wavesOf(t).airFrom; t.waves.hold = false; t.waves.timer = 4; await wait(1500);
        out.swell = v.entrances().find(e => e.sky).puffs;
        t.waves.hold = true; t.waves.timer = 999;
        // an airship halfway along the sky lane, held still, and one more coming out of the clouds
        const sky = D.lanesOf(t)[1], mid = sky.length * .5;
        Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] });
        t.waves.foes.push({ id: 9101, kind: 'airship', lane: 1, hp: 1e12, max: 1e12, s: mid, slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 },
          { id: 9102, kind: 'airship', lane: 1, hp: 1e12, max: 1e12, s: .3, slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 });
        await wait(600);
        out.drawn = v.foeDrawn(9101); out.hidden = v.foeDrawn(9102);
        const p = v.projectFoe(9101); out.onScreen = !!p && p.x > 10 && p.x < cv.clientWidth - 10 && p.y > 10 && p.y < cv.clientHeight - 10;
        if (p) {
          const rc = cv.getBoundingClientRect(), x = rc.left + p.x + 4, y = rc.top + p.y + 3;
          for (const type of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' }));
          await wait(400);
          const card = document.getElementById('card'), sel = v.selection.target, ring = v.selection.group.position, u = out.drawn;
          out.card = { open: !card.hidden && card.classList.contains('foecard'), name: (card.querySelector('h2') || {}).textContent, foe: sel && sel.foe };
          const at = D.lanesOf(t)[1], P = await import(new URL('src/core/path.js', location.href).href), xz = P.pointAt(at, mid);
          out.ring = { y: ring.y, off: Math.hypot(ring.x - xz[0], ring.z - xz[1]), card: [...card.querySelectorAll('.foestat.best span, .foestat.best b')].map(n => n.textContent).join(' ') };
        }
        CG.play.close();
        // the airship's card: its spotlight lies on the airship it names, never on a button, with one airship just out of
        // the clouds (under the side buttons on a phone) and one in over the town
        const { EXPLAINERS } = await import(new URL('src/data/explainers.js', location.href).href), seen = CG.game.shared.seen;
        for (const e of EXPLAINERS) seen[e.id] = e.id !== 'airship'; delete seen.airship; CG.game.cardAt = null;
        // force the stress: the airship the card names (the one farthest in) goes where it is drawn under a button or the
        // goods strip, when such a place is on its lane, and the other stays just out of the clouds
        const second = t.waves.foes.find(f => f.id === 9102), first = t.waves.foes.find(f => f.id === 9101), btnAt = q => { if (!q) return null; const n = document.elementsFromPoint(q.x + rc0.left, q.y + rc0.top).find(m => m.closest && (m.closest('button') || m.closest('#goodsStrip'))); return n ? (n.closest('button') || n.closest('#goodsStrip')).textContent.trim().slice(0, 30) : null; }, rc0 = cv.getBoundingClientRect();
        second.s = 4.2;
        // first where the box round it would reach down over the goods strip; then, if the lane has no such place, a
        // place on the lane under a button
        // just above it, where the box round the airship would reach down over the counts
        { const gs = document.getElementById('goodsStrip').getBoundingClientRect(), L = D.lanesOf(t)[1].length;
          for (let s = L * .35; s < L * .97 && !out.stressed; s += .2) { first.s = s; await wait(60); const q = v.projectFoe(9101); if (q && q.x > 60 && q.x < cv.clientWidth - 60 && q.y + rc0.top > gs.top - 44 && q.y + rc0.top < gs.top - 4) out.stressed = 'just above the goods strip'; } }
        for (let s = D.lanesOf(t)[1].length * .35; s < D.lanesOf(t)[1].length * .97 && !out.stressed; s += .3) { first.s = s; await wait(80); out.stressed = btnAt(v.projectFoe(9101)); }
        if (!out.stressed) first.s = mid;
        CG.coach.wake(); for (let i = 0; i < 40 && CG.coach.current !== 'airship'; i++) await wait(100);
        await wait(700);
        const tg = CG.coach.target(), hn = document.querySelector('#coach .hole'), h = hn.getBoundingClientRect(), q = tg && v.projectFoe(tg.foe), rc = cv.getBoundingClientRect();
        const cx = h.left + h.width / 2, cy = h.top + h.height / 2, under = document.elementsFromPoint(cx, cy).find(n => n.closest && (n.closest('button') || n.closest('#goodsStrip')) && !n.closest('#coach'));
        out.spot = { card: CG.coach.current, foe: tg && tg.foe, shown: !hn.hidden, covers: !!q && q.x + rc.left >= h.left && q.x + rc.left <= h.right && q.y + rc.top >= h.top && q.y + rc.top <= h.bottom, button: under ? under.textContent.trim() : null, strip: (() => { const g = document.getElementById('goodsStrip'); return g && !g.hidden && h.bottom > g.getBoundingClientRect().top + 2 ? Math.round(h.bottom - g.getBoundingClientRect().top) : 0; })() };
        CG.coach.dismiss(); CG.coach.wake(false);
        // the pirate airship (part 2c): the boss bar names it and keeps its width, it flies at the sky lane's height,
        // and at half health its crew lands on the road and it sinks low, with the bar and the top bar where they were
        t.waves.foes = t.waves.foes.filter(f => f.id < 9000);
        const bar = document.getElementById('bossBar'), lay = n => (!n || n.hidden ? null : [n.offsetLeft, n.offsetTop, n.offsetWidth, n.offsetHeight].join(','));
        const others = () => ['#placeBar', '#wave', '#goal', '.hudright'].map(s => lay(document.querySelector(s))).join('|');
        const pmax = 1e9, pf = { id: 9201, kind: 'skypirate', lane: 1, hp: pmax, max: pmax, s: mid, slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
        t.waves.foes.push(pf); await wait(500);
        const hi = v.foeDrawn(9201), w0 = lay(bar), o0 = others(), name0 = (bar.querySelector('.bname') || {}).textContent;
        pf.hp = pmax * .45; await wait(1800);
        const lo = v.foeDrawn(9201), crew = t.waves.foes.filter(f => f.kind === 'pirate' && (f.lane || 0) === 0).length;
        const ropes = lo ? lo.ropes : null;
        out.pirate = { name: name0, shown: !bar.hidden, hiY: hi && hi.y, loY: lo && lo.y, low: !!pf.low, crew, ropes, same: lay(bar) === w0, others: others() === o0, w0, w1: lay(bar) };
        t.waves.foes = t.waves.foes.filter(f => f.id < 9000); t.waves.phase = 'break'; t.waves.timer = 999;
        // the steam giant (Radium part 2c): the boss bar names it and keeps its width, it walks the road in its plates,
        // and past half health its plates are off, with the bar and the top bar where they were
        if (t.id === 'radium') {
          const gmax = 1e9, gf = { id: 9202, kind: 'giant', lane: 0, hp: gmax, max: gmax, s: D.lanesOf(t)[0].length * .45, slow: 0, slowT: 0, frozenT: 1e9, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
          Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] }); t.waves.foes.push(gf); await wait(500);
          const g0 = v.foeDrawn(9202), gw0 = lay(bar), go0 = others(), gname = (bar.querySelector('.bname') || {}).textContent;
          gf.hp = gmax * .45; await wait(1200);
          const g1 = v.foeDrawn(9202);
          out.giant = { name: gname, shown: !bar.hidden, y: g0 && g0.y, plates0: g0 && g0.plates, plates1: g1 && g1.plates, stage: gf.stage || 0, same: lay(bar) === gw0, others: others() === go0 };
          t.waves.foes = t.waves.foes.filter(f => f.id < 9000); t.waves.phase = 'break'; t.waves.timer = 999;
        }
        return out;
      });
      if (town === 'mesa' && (!r.spot || r.spot.card !== 'airship' || !r.spot.shown || !r.spot.covers || r.spot.button || r.spot.strip > 1)) bad.push(name + ': the airship card\'s spotlight is not on the airship ' + JSON.stringify(r.spot));
      // the box keeps clear of the goods strip even on a short landscape screen, where the room between the top bar and
      // the strip is smaller than the box: it shrinks to the room (clarity fix 8u; until then it might dip 24 px, and a
      // real Mesa game's shot dipped more; seen red: 67 px with the strip left out of the room the spotlight can use)
      if (town === 'mesa' && r.stressed) stressed.push(name);
      if (town === 'gulch') { if (r.sky || r.entrances.some(e => e.sky)) bad.push(name + ': Copper Gulch has a sky lane or a cloud bank'); }
      else {
        const skyY = 1.7;
        const want = town === 'mesa' ? 'cloud' : 'storm', bank = r.entrances.filter(e => e.sky);
        if (!r.sky || bank.length !== 1 || bank[0].kind !== want) bad.push(name + ': ' + town + ' has no ' + want + ' over its sky lane ' + JSON.stringify(r.entrances));
        if (!(r.swell > 3)) bad.push(name + ': the cloud bank did not swell before a wave with airships (' + r.swell + ' puffs)');
        if (!r.drawn || !r.drawn.air || !r.drawn.visible || Math.abs(r.drawn.y - skyY) > .15) bad.push(name + ': the airship is not drawn in the sky ' + JSON.stringify(r.drawn));
        if (!r.drawn || !(r.drawn.shadows >= 1)) bad.push(name + ': no shadow under the airship');
        if (r.hidden && r.hidden.visible) bad.push(name + ': an airship inside the cloud bank shows');
        if (!r.onScreen) bad.push(name + ': the airship halfway along the sky lane is off screen at the home view');
        if (!r.card || !r.card.open || r.card.name !== 'Airship' || r.card.foe !== 9101) bad.push(name + ': a tap on the airship did not open its card ' + JSON.stringify(r.card));
        if (!r.ring || Math.abs(r.ring.y - skyY) > .5 || r.ring.off > .3) bad.push(name + ': the ring is not round the airship ' + JSON.stringify(r.ring));
        if (!r.ring || r.ring.card !== 'Only tower that reaches it Tesla Coil') bad.push(name + ': the airship card does not say only the Tesla Coil hits it ' + JSON.stringify(r.ring && r.ring.card));
        const P = r.pirate || {};
        if (town === 'mesa') {
        if (!P.shown || P.name !== 'Pirate airship') bad.push(name + ': the boss bar does not name the pirate airship ' + JSON.stringify(P));
        if (!(Math.abs(P.hiY - skyY) < .15)) bad.push(name + ': the pirate airship is not drawn in the sky ' + JSON.stringify(P));
        if (!P.low || !(P.loY < skyY - .6) || P.crew !== 4 || P.ropes !== true) bad.push(name + ': at half health the pirate airship did not sink with its crew on the road ' + JSON.stringify(P));
        if (!P.same || !P.others) bad.push(name + ': the pirate airship moved the boss bar or the top bar ' + JSON.stringify(P));
        }
        if (town === 'radium') {
          const Gi = r.giant || {};
          if (!Gi.shown || Gi.name !== 'Steam giant') bad.push(name + ': the boss bar does not name the steam giant ' + JSON.stringify(Gi));
          if (!(Math.abs(Gi.y) < .2) || Gi.plates0 !== true || Gi.stage !== 1 || Gi.plates1 !== false) bad.push(name + ': the steam giant is not on the road in its plates, or kept them past half health ' + JSON.stringify(Gi));
          if (!Gi.same || !Gi.others) bad.push(name + ': the steam giant moved the boss bar or the top bar ' + JSON.stringify(Gi));
        }
      }
      if (errs.length) bad.push(name + ' ' + town + ': ' + errs[0]);
      await page.close();
    }
    if (!stressed.length) bad.push('no place on the sky lane under a button at any size, so the spotlight was never stressed');
    console.log('sky', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bS.close(); srvS.close(); }

  // Jammers (Radium part 2b): in Radium Springs a Jammer on the road sends a pulse that stops the Crossbows beside it;
  // the pulse draws its green ring, a stopped tower crackles, its card says "Jammed" with when it fires again, a real
  // tap on the Jammer opens its card with its effect, and once the jam ends the tower's card drops the row. At phone
  // size and in landscape (that no other town's waves bring one is test/jam.test.js).
  const srvJ = await start(0), bJ = await chromium.launch();
  try {
    const bad = [];
    for (const [name, vp] of Object.entries({ phone: [400, 860], land: [860, 400] })) {
      const page = await bJ.newPage({ viewport: { width: vp[0], height: vp[1] } }), errs = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(srvJ.url + '?coach=off&start=radium'); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => { const ok = document.getElementById('newsOk'); if (ok) ok.click(); localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5);
      const r = await page.evaluate(async () => {
        const wait = ms => new Promise(res => setTimeout(res, ms)), v = CG.town, t = CG.game.town, cv = document.getElementById('view'), out = {};
        const D = await import(new URL('src/core/defense.js', location.href).href), hp = 1e12;
        CG.play.close(); t.waves.hold = true;
        for (const s of [14, 15, 16, 17, 18]) t.towers.push({ spot: s, kind: 'crossbow', level: 8, path: 'a', fork: null, cd: 0, spent: 1, pulses: 0 });
        t.wave = D.wavesOf(t).jamFrom; t.bestWave = t.wave;
        Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] });
        const foe = (id, kind, s, more = {}) => ({ id, kind, lane: 0, hp, max: hp, s, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0, ...more });
        t.waves.foes.push(foe(9501, 'raider', 44), foe(9502, 'jammer', 45, { jamCd: .3 }), foe(9503, 'jammer', 30, { jamCd: 99, frozenT: 1e9 }));
        const rings = v.fxDrawn('jamring'), sparks = v.fxDrawn('jamspark'), bubbles = v.fxDrawn('jambubble');
        const jams = []; const off = CG.game.bus.on('jam', e => { if (e.foe === 9502) jams.push(e.spots); });
        for (let i = 0; i < 30 && !jams.length; i++) await wait(100);
        off(); out.spots = jams[0] || [];
        // no green ring lies round a jammed tower's base: the ground's green rings are the Jammer's alone (Marks theme 2,
        // 8bh item 6), sampled from the drawn effects for 1.2 s while the towers stay jammed
        out.towerRing = 0;
        // the pulse's ring shows the jam's whole reach once it is past its first fifth, never a ring inside the towers it
        // stopped (Marks theme 3 item 2: caught mid-grow at half its reach in radium-jam-phone), read off the drawn rings
        const { JAM } = await import(new URL('src/data/foes.js', location.href).href); out.ringShort = [];
        // and a tower still jammed always stands inside a drawn ring (Marks theme 4 item 3: a Crossbow jammed by an
        // earlier pulse wore its bubble outside the newest ring), from 0.2 sec on, read off the drawn rings
        out.outside = 0;
        for (let i = 0; i < 24; i++) {
          if (i >= 4) for (const sp of out.spots) { const tw = t.towers.find(x => x.spot === sp), o = v.battle.towers.get(sp); if (!tw || !o || D.jamLeft(tw) <= .1) continue; if (!v.battle.fx.some(f => f.kind === 'jamring' && f.mesh.visible && Math.hypot(f.mesh.position.x - o.obj.position.x, f.mesh.position.z - o.obj.position.z) <= f.mesh.scale.x + .05)) out.outside++; }
          for (const f of v.battle.fx) if (f.kind === 'jamring' && f.mesh.visible && f.age >= .2 && f.mesh.scale.x < (JAM.reach - .12) * .95) out.ringShort.push(+f.mesh.scale.x.toFixed(2));
          for (const f of v.battle.fx) if (f.kind === 'jamring' && f.mesh.visible) for (const s of out.spots) { const o = v.battle.towers.get(s); if (o && Math.hypot(f.mesh.position.x - o.obj.position.x, f.mesh.position.z - o.obj.position.z) < .3) out.towerRing++; }
          await wait(50);
        }
        // a Tesla Coil's head casts no shadow, with or without Sky Hunter (8bh item 1: its wheel's shadow read as a wagon
        // wheel on the sand)
        { const U = await import(new URL('src/assets/models/units.js', location.href).href); out.headCast = 0;
          for (const fk of [null, 'a', 'b']) U.makeTower('tesla', 'a', 20, fk).userData.head.traverse(o => { if (o.isMesh && o.castShadow) out.headCast++; }); }
        out.ring = v.fxDrawn('jamring') - rings; out.crackle = v.fxDrawn('jamspark') - sparks; out.bubble = v.fxDrawn('jambubble') - bubbles;
        // each jammed tower wears its bubble, round its own head (clarity fix 8bd item 1): the farthest bubble from its tower
        out.bubbleOff = Math.max(0, ...out.spots.map(s => { const m = v.battle.bubbles.get(s), o = v.battle.towers.get(s); return m && m.visible && o ? Math.hypot(m.position.x - o.obj.position.x, m.position.z - o.obj.position.z) : 99; }));
        out.jammed = t.towers.filter(x => D.jamLeft(x) > 0).map(x => x.spot);
        if (out.spots.length) {
          CG.play.openSpot(out.spots[0]); await wait(400);
          const rows = [...document.querySelectorAll('#card .statline, #card .statrow')].map(n => [...n.children].map(c => c.textContent).join(' '));
          out.row = rows.find(x => x.startsWith('Jammed')) || null; out.first = rows[0];
          // no Shots row while jammed, the Jammed row takes its place (Marks theme 4 item 3: "Shots 239 a minute" under
          // Jammed read as firing, and "None while jammed" said the jam twice)
          out.shots = rows.find(x => x.startsWith('Shots')) || null;
          // the jam ends: the row goes (the card repaints with the tower's state)
          t.towers.forEach(x => { x.jamT = 0; }); t.waves.foes.forEach(f => { f.jamCd = 99; }); await wait(700);
          out.after = [...document.querySelectorAll('#card .statline, #card .statrow')].some(n => n.textContent.startsWith('Jammed'));
          out.shotsAfter = [...document.querySelectorAll('#card .statline, #card .statrow')].map(n => [...n.children].map(c => c.textContent).join(' ')).find(x => x.startsWith('Shots')) || null;
          CG.play.close();
        }
        // a real tap on the frozen Jammer opens its card with its effect
        await wait(300);
        const p = v.projectFoe(9503);
        if (p) {
          const rc = cv.getBoundingClientRect(), x = rc.left + p.x, y = rc.top + p.y - 6;
          for (const type of ['pointerdown', 'pointerup']) cv.dispatchEvent(new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' }));
          await wait(400);
          const card = document.getElementById('card');
          out.card = { open: !card.hidden && card.classList.contains('foecard'), name: (card.querySelector('h2') || {}).textContent, fx: [...card.querySelectorAll('.fx .fxword')].map(n => n.textContent) };
          // the Jammer's row is one line across the card (Words theme 2 part 1b, 8bg item 6: three lines in half the card)
          { const w = card.querySelector('.fx[data-fx="jam"] .fxword'), rg = document.createRange(); if (w) { rg.selectNodeContents(w); out.card.jamLines = new Set([...rg.getClientRects()].map(q => Math.round(q.top))).size; } }
        }
        CG.play.close();
        return out;
      });
      if (!(r.spots && r.spots.length)) bad.push(name + ': the Jammer\'s pulse stopped no tower beside it ' + JSON.stringify(r));
      else {
        if (!(r.ring >= 1)) bad.push(name + ': no green ring drawn for the pulse');
        if (!(r.crackle >= 2)) bad.push(name + ': no crackle on the jammed towers (' + r.crackle + ' sparks)');
        if (r.ringShort && r.ringShort.length) bad.push(name + ': the pulse ring drawn inside its reach (' + r.ringShort.slice(0, 4).join(', ') + ')');
        if (r.towerRing) bad.push(name + ': a green ring lay round a jammed tower\'s base (' + r.towerRing + ' samples)');
        if (!(r.bubble >= 1) || !(r.bubbleOff < .05)) bad.push(name + ': a jammed tower wears no bubble round its head (' + r.bubble + ' drawn, ' + r.bubbleOff + ' off its tower)');
        if (!r.row || !/^Jammed Fires again in [1-3] sec$/.test(r.row)) bad.push(name + ': the jammed tower\'s card has no Jammed row ' + JSON.stringify(r.row));
        if (r.first !== r.row) bad.push(name + ': the Jammed row is not the card\'s first ' + JSON.stringify(r.first));
        if (r.after) bad.push(name + ': the Jammed row stayed after the jam ended');
        if (r.shots !== null) bad.push(name + ': a jammed tower shows a Shots row under Jammed ' + JSON.stringify(r.shots));
        if (!/^Shots [0-9]+ a minute$/.test(r.shotsAfter || '')) bad.push(name + ': the Shots row after the jam ' + JSON.stringify(r.shotsAfter));
        if (r.outside) bad.push(name + ': a jammed tower stood outside every drawn ring (' + r.outside + ' samples)');
      }
      if (r.headCast) bad.push(name + ': a Tesla Coil\'s head casts a shadow (' + r.headCast + ' parts)');
      if (!r.card || !r.card.open || r.card.name !== 'Jammer' || !r.card.fx.includes('Jams towers for 3 sec, every 6 sec') || r.card.jamLines !== 1) bad.push(name + ': a tap on the Jammer did not open its card with its effect ' + JSON.stringify(r.card));
      if (errs.length) bad.push(name + ': ' + errs[0]);
      await page.close();
    }
    console.log('jam', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bJ.close(); srvJ.close(); }

  // Automation: once the War Office stands, the Auto button comes out with a dot and its card; the sheet has Foremen,
  // Auto-towers and Auto-research; switching Auto-towers on raises a tower; at phone, landscape and desktop sizes
  const srvA = await start(0), bA = await chromium.launch();
  try {
    for (const [name, vp] of Object.entries({ phone: [400, 860], land: [860, 400], desk: [1366, 800] })) {
      const page = await bA.newPage({ viewport: { width: vp[0], height: vp[1] } }), errs = [], bad = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(srvA.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
      // the page before this one left a save, so What's new is up on the title: close it as a player would
      await page.evaluate(() => { const ok = document.getElementById('newsOk'); if (ok) ok.click(); localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => CG.town && CG.town.frames > 3);
      if (await page.evaluate(() => !document.getElementById('autoBtn').hidden)) bad.push('Auto showed before the War Office');
      await page.evaluate(async () => {
        const g = CG.game, t = g.town; t.bestWave = 20; t.coins = 1e9;
        (await import('./src/core/empire.js')).foundTown(g, 'ridge'); g.towns.ridge.bestWave = 30; g.towns.ridge.waves.hold = true;
        (await import('./src/core/capital.js')).foundCapital(g); g.shared.purse.coins = 1e9;
        (await import('./src/core/tree.js')).foundInstitution(g, 'war');
        Object.assign(t.goods, { timber: 9999, ore: 9999, copper: 9999, bricks: 9999, planks: 9999, tools: 9999, clay: 9999 });
        for (const k of Object.keys(t.goods)) t.sell[k] = false;
        (await import('./src/core/defense.js')).buildTower(g, t, 2, 'crossbow');
      });
      if (!await waitFor(page, () => { const b = document.getElementById('autoBtn'); return b && !b.hidden && b.classList.contains('dot'); }, 3000)) bad.push('Auto did not come out with a dot');
      await page.evaluate(() => document.getElementById('autoBtn').click()); await sleep(500);
      const sh = await page.evaluate(() => ({ rows: [...document.querySelectorAll('[data-auto]')].map(b => b.dataset.auto + (b.disabled ? '-' : '+')).join(), text: (document.querySelector('.sheet') || document.body).textContent, dot: document.getElementById('autoBtn').classList.contains('dot') }));
      if (sh.rows !== 'foremen-,towers+,retry+,research-,arms-' || sh.dot || !/Build the University at the Capital first/.test(sh.text)) bad.push('the Automation sheet is wrong (' + JSON.stringify({ ...sh, text: sh.text.slice(0, 200) }) + ')');
      bad.push(...(await check(page)).map(b => 'automation: ' + b));
      bad.push(...(await uncovered(page)).map(b => 'automation: ' + b));
      const before = await page.evaluate(() => CG.game.town.towers[0].level);
      await page.evaluate(() => document.querySelector('[data-auto="towers"]').click());
      if (!await waitFor(page, () => CG.game.town.towers[0].level > 1 && document.querySelector('[data-auto="towers"]').textContent === 'Turn off' && /Next upgrade in/.test(document.querySelector('.sheet').textContent), 4000)) bad.push('Auto-towers did not raise the tower (level ' + before + ')');
      bad.push(...(await check(page)).map(b => 'automation on: ' + b));
      // Keep trying the boss: on, then a lost war wagon: the waves play on (wave 19 again until a tower goes up, 2026.11.22-2) and the sheet says so
      await page.evaluate(() => document.querySelector('[data-auto="retry"]').click());
      if (!await waitFor(page, () => document.querySelector('[data-auto="retry"]').textContent === 'Turn off' && /Ready if a boss gets through/.test(document.querySelector('.sheet').textContent), 3000)) bad.push('Keep trying the boss did not switch on');
      await page.evaluate(() => { const t = CG.game.town; t.wave = 18; Object.assign(t.waves, { hold: true, autoHold: true, phase: 'break', timer: 0, queue: [], foes: [] }); t.lost = { why: 'boss', wave: 20, back: 18, coins: 900, at: t.t }; });
      if (!await waitFor(page, () => /Back\sfrom\swave\s20\s·\s\d+\s\/\s1\stower\supgrade|Tries again once Auto-towers|Trying wave 20 again/.test(document.querySelector('.sheet').textContent) && !CG.game.town.waves.hold, 3000)) bad.push('the sheet did not show the try (' + (await page.evaluate(() => document.querySelector('.sheet').textContent.slice(0, 300))) + ')');
      bad.push(...(await check(page)).map(b => 'retry: ' + b));
      // Call to arms (M6a): the War Office's Armory brings out To arms; its sheet says what a call costs; a call sends the
      // workers out (drawn on the board), stops the buildings, and the button shows the time in a fixed-width cell
      if (await page.evaluate(() => !document.getElementById('armsBtn').hidden)) bad.push('To arms showed before the Armory');
      const arms = await page.evaluate(async () => {
        const g = CG.game, t = g.town, wait = ms => new Promise(r => setTimeout(r, ms)), T = await import('./src/core/tree.js'), C = await import('./src/core/capital.js');
        CG.play.sheets.close(); C.capitalOf(g).influence = 1e4; for (let i = 0; i < 3; i++) T.buyNode(g, 'war');
        Object.assign(t.waves, { hold: false, autoHold: false, phase: 'break', timer: 0 }); t.lost = null; t.vault.hp = t.vault.max;
        for (let i = 0; i < 30 && document.getElementById('armsBtn').hidden; i++) await wait(100);
        const btn = document.getElementById('armsBtn'), out = { shown: !btn.hidden };
        if (!out.shown) return out;
        const w0 = btn.getBoundingClientRect().width;
        btn.click(); await wait(400);
        const sh = document.getElementById('sheet'); out.sheet = !sh.hidden && sh.dataset.id === 'arms' && /Workers from/.test(sh.textContent) && /Income lost/.test(sh.textContent) && /About [0-9.]+[KMB]?/.test(sh.textContent);
        for (let i = 0; i < 40 && t.waves.phase !== 'wave'; i++) await wait(100);
        const go = document.getElementById('callArms'); out.lit = !!go && !go.disabled; if (go) go.click(); await wait(600);
        out.out = t.arms.t > 0 && /fighting/.test(sh.textContent) && go.disabled;
        out.drawn = CG.town.board.militia.out > 0 && CG.town.board.militia.out === 2 * Object.keys(t.def.board.plots).filter(id => t.level(id) > 0).length;
        out.pick = !CG.town.board.pickables.some(o => o.parent && o.parent.name === 'militia');
        CG.play.sheets.close(); await wait(400);
        const left = btn.querySelector('.btime'); out.timer = !!left && !left.hidden && /^Back in [0-9]:[0-5][0-9]$/.test(left.textContent);
        out.width = Math.abs(btn.getBoundingClientRect().width - w0) < 1;
        const made = JSON.stringify(t.made); await wait(600); out.stopped = JSON.stringify(t.made) === made;
        return out;
      });
      for (const [k, v] of Object.entries(arms)) if (!v) bad.push('Call to arms: not ' + k + ' ' + JSON.stringify(arms));
      bad.push(...(await check(page)).map(b => 'arms: ' + b));
      bad.push(...(await uncovered(page)).map(b => 'arms: ' + b));
      // and with its sheet open, at its top: its button shows whole at the sheet's foot (clarity fix 8o)
      await page.evaluate(async () => { document.getElementById('armsBtn').click(); await new Promise(r => setTimeout(r, 500)); const b = document.querySelector('.sheet .sheetbody'); if (b) b.scrollTop = 0; await new Promise(r => setTimeout(r, 100)); });
      bad.push(...(await uncovered(page)).map(b => 'arms sheet: ' + b));
      await page.evaluate(() => CG.play.sheets.close());
      // every side button out, waves on hold (the widest words on Hold waves): nothing in the top bar covers another
      // control, at this size and, turned sideways, on three phones' landscape screens (review of 2026.11.23-6)
      await page.evaluate(() => { const g = CG.game, t = g.town; CG.play.sheets.close(); g.shared.charter.offered = true; t.flags['open:research'] = true; g.shared.seen = { ...(g.shared.seen || {}), goods: true }; t.waves.hold = true; });
      const crowdOut = await waitFor(page, () => ['goodsBtn', 'researchBtn', 'perksBtn', 'autoBtn', 'armsBtn', 'menuBtn'].every(id => !document.getElementById(id).hidden) && /Resume/.test(document.getElementById('holdWaves').textContent), 3000);
      if (!crowdOut) bad.push('crowded: the six side buttons did not all come out');
      // and on a 360 px phone both ways (clarity fix 8s: Call now sat under the side column at 360, and at 375 too)
      for (const vp2 of name === 'land' ? [[860, 400], [844, 390], [667, 375], [932, 430], [740, 360], [640, 360]] : name === 'phone' ? [vp, [375, 667], [360, 740], [360, 640]] : [vp]) {
        await page.setViewportSize({ width: vp2[0], height: vp2[1] }); await sleep(500);
        bad.push(...(await check(page)).map(b => 'crowded ' + vp2.join('x') + ': ' + b));
        // Call now keeps clear of the side buttons, at least 4 px (seen red at 2 px with To arms's clock in the column)
        const callGap = await page.evaluate(() => { const c = document.getElementById('callWave'), r = c.getBoundingClientRect(), sb = [...document.querySelectorAll('.hudright .side .btn')].filter(n => !n.hidden && n.offsetParent).map(n => n.getBoundingClientRect()).filter(q => q.top < r.bottom && q.bottom > r.top); return c.offsetParent && sb.length ? Math.round(Math.min(...sb.map(q => q.left)) - r.right) : null; });
        if (callGap !== null && callGap < 4) bad.push('crowded ' + vp2.join('x') + ': Call now is ' + callGap + ' px from a side button');
        if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) bad.push('crowded ' + vp2.join('x') + ': the page scrolls sideways');
        bad.push(...(await dotsSeen(page)).map(b => 'crowded ' + vp2.join('x') + ': ' + b));
        await page.evaluate(() => CG.play.openSpot(3)); await sleep(400);
        bad.push(...(await uncovered(page)).map(b => 'crowded card ' + vp2.join('x') + ': ' + b));
        // a building at level 10 with its foreman row (review of 2026.11.23-7: the switch sat under the pinned price bar)
        await page.evaluate(() => { const t = CG.game.town; CG.play.close(); t.buildings.camp = Math.max(10, t.level('camp')); CG.play.open('camp'); }); await sleep(400);
        // at the sizes 8s added (375 and 360 wide, 740 and 640 by 360) the card's pinned price bar covered a row with all
        // six side buttons out (known until clarity fix 8v: the card now rises beside the side column on a short phone, and
        // a card that runs past its room stops at a row's edge)
        bad.push(...(await uncovered(page)).map(b => 'building card at level 10 ' + vp2.join('x') + ': ' + b));
        // a tower's upgrade choice: both Choose buttons show whole in the card at every size (clarity fix 8u: on a short
        // phone the second sat below the card's edge), and a card with more below shades its foot (uncovered)
        const pick = await page.evaluate(async () => {
          const t = CG.game.town, D = await import('./src/core/defense.js'); CG.play.close();
          if (!t.towers.some(x => x.spot === 3)) D.buildTower(CG.game, t, 3, 'crossbow');
          const tw = t.towers.find(x => x.spot === 3); if (!tw) return 'no tower on pad 3'; tw.level = 4; tw.path = null; CG.play.openSpot(3);
          await new Promise(r => setTimeout(r, 400));
          const c = document.getElementById('card').getBoundingClientRect(), bs = [...document.querySelectorAll('#card .pathbar .option > .btn')];
          if (bs.length !== 2) return bs.length + ' Choose buttons';
          const out = bs.filter(n => { const q = n.getBoundingClientRect(); return q.top < c.top - 1 || q.bottom > c.bottom + 1; });
          // both always show whole (known with a shaded foot until clarity fix 8v)
          return out.length ? out.length + ' Choose button out of view (card ' + Math.round(c.top) + '-' + Math.round(c.bottom) + ')' : null;
        });
        if (pick) bad.push('pick card ' + vp2.join('x') + ': ' + pick);
        bad.push(...(await uncovered(page)).map(b => 'pick card ' + vp2.join('x') + ': ' + b));
        await page.evaluate(() => { const t = CG.game.town; CG.play.close(); t.towers = t.towers.filter(x => x.spot !== 3); });
      }
      bad.push(...errs);
      console.log('auto ' + name, bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
      failed += bad.length ? 1 : 0;
      await page.close();
    }
  } finally { await bA.close(); srvA.close(); }

  // Research everywhere (owner, 2026-11-20: "I got auto research somehow..but the research menu is gone?"): with
  // Auto-research on, every town and outpost shows Research, and its sheet shows the research running in Copper Gulch
  const srvL = await start(0), bL = await chromium.launch();
  try {
    const page = await bL.newPage({ viewport: { width: 400, height: 860 } }), errs = [], bad = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.goto(srvL.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    await waitFor(page, () => CG.town && CG.town.frames > 3);
    const ids = await page.evaluate(async () => {
      const g = CG.game, t = g.town; t.bestWave = 60; g.shared.purse.coins = 1e12;
      const E = await import('./src/core/empire.js');
      for (const id of ['drycreek', 'ridge', 'pinehollow', 'falls', 'sandybend', 'mesa', 'radium']) { if (id === 'mesa') { g.shared.tree.founded.push('transport'); g.shared.tree.nodes.transport = 3; } if (id === 'radium' && !g.shared.tree.founded.includes('university')) { g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = 4; } try { if (!g.towns[id]) E.foundTown(g, id); if (!g.towns[id]) g.addTown(id); } catch (e) { /* not foundable from here */ } if (g.towns[id]) g.towns[id].bestWave = Math.max(g.towns[id].bestWave || 0, 60); }
      (await import('./src/core/capital.js')).foundCapital(g); g.shared.purse.coins = 1e12;
      (await import('./src/core/tree.js')).foundInstitution(g, 'university');
      const R = await import('./src/core/research.js'), A = await import('./src/core/automation.js');
      t.buildings.saw = Math.max(1, t.buildings.saw || 0); t.flags['open:research'] = true; t.research.saws = 1;
      R.startResearch(g, t, 'saws'); if (t.lab) t.lab.left = t.lab.total = 9999;
      for (const id of Object.keys(g.towns)) A.setAuto(g, g.towns[id], 'research', true);
      return Object.keys(g.towns);
    });
    if (ids.length < 5) bad.push('only ' + ids.join(',') + ' were founded');
    for (const id of ids) {
      if (id !== 'gulch' || (await page.evaluate(() => CG.game.active)) !== 'gulch') {
        await page.evaluate(id => { CG.play && CG.play.sheets.close(); CG.go(id); }, id);
        if (!await waitFor(page, `CG.town && CG.game.active === '${id}' && CG.town.frames > 3`, 15000)) { bad.push(id + ': did not open'); continue; }
      }
      const r = await page.evaluate(async id => {
        const wait = ms => new Promise(res => setTimeout(res, ms)), b = document.getElementById('researchBtn'); await wait(500);
        const out = { button: !!b && !b.hidden };
        if (!out.button) return out;
        // the button shows only this place's own research time, never Copper Gulch's (owner, 2026-11-22)
        { const tm = b.querySelector('.btime'); out.ownTime = id === 'gulch' ? !!tm && !tm.hidden : !!CG.game.town.lab || !tm || tm.hidden; }
        b.click(); await wait(400);
        const sh = document.getElementById('sheet'), name = CG.game.town.def.short || CG.game.town.def.name;
        out.sheet = !sh.hidden && sh.dataset.id === 'research';
        // owner, 2026-11-22: the heading names the place, an outpost says it has no research of its own, and in a town
        // the other towns come after its own list, folded until tapped
        out.title = sh.querySelector('h2').textContent.replace(/\s/g, ' ') === 'Research · ' + name.replace(/\s/g, ' ');
        const outpost = CG.game.town.def.kind === 'outpost', fold = document.getElementById('labAwayFold'), awayList = document.getElementById('labAwayList');
        if (outpost) out.outpostLine = /has no research\. Each town researches on its own\./.test(document.getElementById('labClosed').textContent) && !awayList.hidden;
        else if (fold && fold.offsetParent) {
          out.folded = awayList.hidden; fold.click(); await wait(100); out.unfolds = !awayList.hidden;
          const own = sh.querySelector('.sheetbody > .goods.research');
          out.below = !own || own.hidden || own.getBoundingClientRect().top < document.getElementById('labAway').getBoundingClientRect().top;
        }
        const row = document.querySelector('#labAwayList [data-town="gulch"]');
        out.running = id === 'gulch' ? /Researching level/.test(sh.textContent) : !!row && /Sharp Saws · [0-9]+:[0-5][0-9] left/.test(row.textContent);
        // a row under Your towns opens that town's Research
        if (id === 'drycreek' && row) {
          row.click();
          for (let i = 0; i < 40 && !(CG.game.active === 'gulch' && !document.getElementById('sheet').hidden); i++) await wait(100);
          out.goes = CG.game.active === 'gulch' && document.getElementById('sheet').dataset.id === 'research' && !document.getElementById('sheet').hidden;
        }
        document.getElementById('sheetClose').click(); await wait(200);
        return out;
      }, id);
      for (const [k, v] of Object.entries(r)) if (!v) bad.push(id + ': research ' + k);
      bad.push(...(await check(page)).map(b => id + ': ' + b));
    }
    // the Auto sheet names what Auto-research runs and opens Research
    await page.evaluate(() => { CG.play && CG.play.sheets.close(); CG.go('gulch'); });
    await waitFor(page, () => CG.town && CG.game.active === 'gulch' && CG.town.frames > 3, 15000);
    const au = await page.evaluate(async () => {
      const wait = ms => new Promise(res => setTimeout(res, ms)); document.getElementById('autoBtn').click(); await wait(500);
      const text = document.getElementById('sheet').textContent, see = document.getElementById('autoSeeResearch');
      const out = { names: /Sharp Saws · [0-9]+:[0-5][0-9] left/.test(text), see: !!see && !see.hidden, title: /^Auto · Copper\sGulch$/.test(document.querySelector('#sheet h2').textContent), here: /in this town/.test(text) };
      { const n = document.querySelector('#sheet .sheetbody > p.note'), b = document.querySelector('#sheet .sheetbody').getBoundingClientRect(); out.noteShows = !!n && n.getBoundingClientRect().top >= b.top - 1 && /half your coins/.test(n.textContent); }
      if (see) { see.click(); await wait(400); out.opens = document.getElementById('sheet').dataset.id === 'research'; }
      document.getElementById('sheetClose').click();
      return out;
    });
    for (const [k, v] of Object.entries(au)) if (!v) bad.push('Auto-research line: not ' + k);
    bad.push(...errs);
    console.log('research everywhere', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
    await page.close();
  } finally { await bL.close(); srvL.close(); }

  // The Stock Exchange (Market depth part 3a): once Thunder Mesa is founded the Capital's Buildings tab lists it; once
  // built, a Shares tab has one row per town (no outposts) with Buy and Sell; Buy takes the price from the purse and
  // puts the share on the town's income, Sell gives coins back, and the card fits at phone and landscape sizes
  const srvStk = await start(0), bStk = await chromium.launch();
  try {
    for (const [name, vp] of Object.entries({ phone: [400, 860], land: [860, 400] })) {
      const page = await bStk.newPage({ viewport: { width: vp[0], height: vp[1] } }), errs = [], bad = [];
      page.on('pageerror', e => errs.push(e.message));
      await page.goto(srvStk.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
      await waitFor(page, () => CG.town && CG.town.frames > 3);
      const pre = await page.evaluate(async () => {
        const g = CG.game, t = g.town; t.bestWave = 60; g.shared.purse.coins = 1e12;
        const E = await import('./src/core/empire.js'), T = await import('./src/core/tree.js');
        const before = T.instShown(g, 'stocks');
        for (const id of ['ridge', 'pinehollow', 'falls', 'sandybend', 'mesa']) { if (id === 'mesa') { g.shared.tree.founded.push('transport'); g.shared.tree.nodes.transport = 3; } try { if (!g.towns[id]) E.foundTown(g, id); if (!g.towns[id]) g.addTown(id); } catch (e) { /* not foundable from here */ } if (g.towns[id]) g.towns[id].bestWave = Math.max(g.towns[id].bestWave || 0, 60); }
        (await import('./src/core/capital.js')).foundCapital(g);
        if (CG.game.active !== 'gulch') CG.go('gulch');
        g.shared.purse.coins = 1e12; g.shared.stocks.rate.gulch = 2000;
        return { before, after: T.instShown(g, 'stocks'), towns: Object.values(g.towns).filter(x => x.def.kind !== 'outpost').length };
      });
      if (pre.before || !pre.after) bad.push('the Stock Exchange shows before Thunder Mesa or not after it ' + JSON.stringify(pre));
      await waitFor(page, () => CG.town && CG.game.active === 'gulch' && CG.town.frames > 3, 15000);
      await page.evaluate(() => document.getElementById('mapBtn').click());
      if (!await waitFor(page, () => CG.map && CG.map.frames > 5 && CG.mapui, 10000)) bad.push('the map did not open');
      else {
        await page.evaluate(() => CG.mapui.openSite('capital')); await sleep(500);
        await page.evaluate(() => document.getElementById('capTabInst').click()); await sleep(400);
        const row = await page.evaluate(() => !!document.querySelector('#mapCard [data-found="stocks"]'));
        if (!row) bad.push('no Stock Exchange row on the Buildings tab');
        await page.evaluate(() => document.querySelector('#mapCard [data-found="stocks"]').click()); await sleep(600);
        const tab = await page.evaluate(() => { const b = document.getElementById('capTabShares'); return !!b && !b.hidden && b.offsetParent !== null; });
        if (!tab) bad.push('no Shares tab once the Stock Exchange stands');
        else {
          await page.evaluate(() => document.getElementById('capTabShares').click()); await sleep(500);
          const s = await page.evaluate(() => ({ rows: document.querySelectorAll('#mapCard [data-share-buy]').length, pressed: document.getElementById('capTabShares').getAttribute('aria-pressed'), text: document.getElementById('mapCard').textContent, sell: document.querySelector('#mapCard [data-share-sell="gulch"]').disabled }));
          if (s.rows !== pre.towns || s.pressed !== 'true' || !/Each share makes its town earn 2% more coins\. Outposts have no shares\./.test(s.text) || !/Copper Gulch ?0 of 10 shares[0-9]/.test(s.text) || /No shares yet/.test(s.text) || !s.sell) bad.push('the Shares tab is wrong ' + JSON.stringify({ ...s, text: s.text.slice(0, 200), want: pre.towns }));
          bad.push(...(await check(page)).map(b => 'shares: ' + b));
          const f0 = await page.evaluate(() => ({ f: CG.game.towns.gulch.mods.factor('income'), coins: CG.game.shared.purse.coins }));
          await page.evaluate(() => document.querySelector('#mapCard [data-share-buy="gulch"]').click()); await sleep(500);
          const b1 = await page.evaluate(() => ({ held: CG.game.shared.stocks.held.gulch, f: CG.game.towns.gulch.mods.factor('income'), coins: CG.game.shared.purse.coins, text: document.getElementById('mapCard').textContent, sell: document.querySelector('#mapCard [data-share-sell="gulch"]').disabled }));
          if (b1.held !== 1 || !(Math.abs(b1.f / f0.f - 1.02) < 1e-9) || !(b1.coins < f0.coins) || !/Copper Gulch ?1 of 10 shares ?Copper Gulch earns 2% more coins/.test(b1.text) || !/Sells for [0-9.]+[KMB]? coins each/.test(b1.text) || b1.sell) bad.push('Buy did not work ' + JSON.stringify({ ...b1, text: b1.text.slice(0, 200) }));
          bad.push(...(await check(page)).map(b => 'a share bought: ' + b));
          await page.evaluate(() => document.querySelector('#mapCard [data-share-sell="gulch"]').click()); await sleep(500);
          const s1 = await page.evaluate(() => ({ held: CG.game.shared.stocks.held.gulch || 0, f: CG.game.towns.gulch.mods.factor('income'), coins: CG.game.shared.purse.coins }));
          if (s1.held !== 0 || s1.f !== f0.f || !(s1.coins < f0.coins && s1.coins > b1.coins)) bad.push('Sell did not work ' + JSON.stringify(s1));
          // news on the Gulch (part 3b): its row says so in one line inside the row, and the price moved by the news
          const nw = await page.evaluate(async () => {
            const g = CG.game, S = g.shared.stocks, St = await import(new URL('src/core/stocks.js', location.href).href);
            S.rate.gulch = Math.max(S.rate.gulch || 0, 2000); S.best.gulch = S.rate.gulch * 300; S.wait = 900;
            const base = St.basePrice(g, g.towns.gulch);
            S.news = { town: 'gulch', kind: 'down', what: 2, f: .88, left: 170 };
            await new Promise(r => setTimeout(r, 700));
            const l = document.querySelector('#mapCard [data-share-news="gulch"]'), row = l && l.closest('.option'), o = document.querySelector('#mapCard [data-share-news="ridge"]');
            const lr = l && l.getBoundingClientRect(), rr = row && row.getBoundingClientRect(), range = document.createRange(); if (l) range.selectNodeContents(l);
            const tr = l && range.getBoundingClientRect();
            const out = { text: l ? l.textContent : null, shown: !!l && !l.hidden && l.offsetHeight > 0, inRow: !!lr && !!rr && tr.left >= rr.left - .5 && tr.right <= rr.right + .5, lines: lr ? Math.round(lr.height / parseFloat(getComputedStyle(l).lineHeight || 16)) : 0, other: !!o && o.hidden, ratio: St.sharePrice(g, g.towns.gulch) / St.basePrice(g, g.towns.gulch), before: base, color: l ? getComputedStyle(l).color : '' };
            S.news = null; await new Promise(r => setTimeout(r, 500));
            out.gone = !!l && l.hidden;
            return out;
          });
          if (!nw.shown || !nw.text || !nw.text.startsWith('A mine flood. Price down 12%. 2:') || !nw.inRow || !nw.other || Math.abs(nw.ratio - .88) > 1e-6 || !nw.gone) bad.push('the news line is wrong ' + JSON.stringify(nw));
          // the town's charter says what it does to the shares
          await page.evaluate(() => document.querySelector('#mapCard [data-share-buy="gulch"]').click()); await sleep(300);
        }
      }
      // laws (M7, the top layer part 1): Thunder Mesa at wave 60 opens every pair; the Laws tab has its dot, six rows with
      // Pick, a first tap arms and a second picks, the pick is a named source on the stat, and the other side dims
      const lw = await page.evaluate(async () => {
        const b = document.getElementById('capTabLaws');
        if (!b) return { tab: false };
        const dot = b.classList.contains('dot');
        b.click(); await new Promise(r => setTimeout(r, 500));
        return { tab: true, dot, rows: document.querySelectorAll('#mapCard [data-law]').length, picks: document.querySelectorAll('#mapCard [data-law-pick]').length, text: document.getElementById('mapCard').textContent };
      });
      if (!lw.tab || !lw.dot || lw.rows !== 6 || lw.picks !== 6 || !/Laws act in every town and outpost\. You cannot change a law once you pick it\./.test(lw.text) || !/Free Market ?Goods sell for [0-9]+% more\. Towers, buildings and research cost [0-9]+% more\./.test(lw.text)) bad.push('the Laws tab is wrong ' + JSON.stringify({ ...lw, text: (lw.text || '').slice(0, 240) }));
      else {
        bad.push(...(await check(page)).map(b => 'laws: ' + b));
        const p0 = await page.evaluate(() => CG.game.towns.gulch.mods.factor('price'));
        await page.evaluate(() => document.querySelector('#mapCard [data-law-pick="trade:a"]').click()); await sleep(200);
        const armed = await page.evaluate(() => ({ picked: CG.game.shared.laws.picked.trade || null, label: document.querySelector('#mapCard [data-law-pick="trade:a"]').textContent }));
        await page.evaluate(() => document.querySelector('#mapCard [data-law-pick="trade:a"]').click()); await sleep(500);
        const done = await page.evaluate(async () => ({ want: (await import('./src/data/laws.js')).LAW.trade.a.effects.find(e => e.stat === 'price').mul, picked: CG.game.shared.laws.picked.trade, f: CG.game.towns.gulch.mods.factor('price'), row: document.querySelector('#mapCard [data-law="trade:a"]').textContent, off: document.querySelector('#mapCard [data-law="trade:b"]').classList.contains('off'), picks: document.querySelectorAll('#mapCard [data-law-pick]').length }));
        if (armed.picked || armed.label !== 'Tap again' || done.picked !== 'a' || Math.abs(done.f / p0 - done.want) > 1e-9 || !/Picked/.test(done.row) || !done.off || done.picks !== 4) bad.push('Pick did not work ' + JSON.stringify({ armed, done, p0 }));
        bad.push(...(await check(page)).map(b => 'a law picked: ' + b));
      }
      bad.push(...errs);
      console.log('shares ' + name, bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
      failed += bad.length ? 1 : 0;
      await page.close();
    }
  } finally { await bStk.close(); srvStk.close(); }

  // the explainers: a fresh game opens with the welcome card and a spotlight; the game waits; Got it dismisses it for good
  const srv3 = await start(0), b3 = await chromium.launch();
  try {
    const page = await b3.newPage({ viewport: { width: 400, height: 860 } }), errs = [];
    page.on('pageerror', e => errs.push(e.message));
    // a speech engine that only records what it is asked to say, with one on-device American voice (window.__voices
    // can be changed, then voiceschanged fired, to take the voice away)
    await page.addInitScript(() => {
      const subs = [];
      window.__voices = [{ name: 'Online', lang: 'en-US', localService: false }, { name: 'Device', lang: 'en-US', localService: true }];
      const fake = { said: [], cancels: 0, current: null, getVoices: () => window.__voices,
        speak(u) { this.said.push(u.text); this.current = u; }, cancel() { this.cancels++; const u = this.current; this.current = null; if (u && u.onend) u.onend(); },
        addEventListener: (ev, fn) => { if (ev === 'voiceschanged') subs.push(fn); }, fire: () => subs.forEach(fn => fn()) };
      Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
      window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    });
    await page.goto(srv3.url);
    await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    const shown = await waitFor(page, () => window.CG && CG.coach && CG.coach.current === 'dc-welcome', 10000);
    const bad = shown ? [] : ['the welcome card did not show'];
    if (shown) {
      const st = await page.evaluate(async () => {
        const t0 = CG.game.town.t; await new Promise(r => setTimeout(r, 1200));
        return { paused: CG.game.town.t === t0 };
      });
      if (!st.paused) bad.push('the game ran under the card');
      bad.push(...(await check(page)).map(b => 'coach: ' + b));
      // the speaker button (owner, 2026-11-22): it reads exactly the card, a second tap stops it, closing stops it,
      // and with Read cards aloud on the next card reads itself
      const sp = await page.evaluate(async () => {
        const b = document.getElementById('coachSpeak'), r = b.getBoundingClientRect(), syn = window.speechSynthesis, card = document.querySelector('#coach .coachcard').getBoundingClientRect();
        const out = { shown: !b.hidden && r.width > 0, size: Math.round(Math.min(r.width, r.height)), inCard: r.left >= card.left && r.right <= card.right && r.top >= card.top, label: b.getAttribute('aria-label') };
        const want = CG.coach.words(), title = document.querySelector('#coach .coachcard b').textContent, text = document.querySelector('#coach .coachcard p').textContent;
        out.words = want.startsWith(title) && want.includes(text.split(' ').slice(0, 4).join(' '));
        b.click(); await new Promise(r => setTimeout(r, 50));
        out.said = syn.said.at(-1) === want; out.pressed = b.getAttribute('aria-pressed') === 'true' && CG.speech.speaking(); out.ducked = CG.audio.state().ducked;
        b.click(); await new Promise(r => setTimeout(r, 50));
        out.stopped = !CG.speech.speaking() && syn.cancels >= 1 && b.getAttribute('aria-pressed') === 'false' && !CG.audio.state().ducked;
        b.click(); await new Promise(r => setTimeout(r, 50));
        // the Stone Camp card comes once wave 1 is called (clarity fix 7), so a Crossbow goes up and wave 1 starts
        // first; the Call now card would come before it, so it counts as seen
        const d = await import(new URL('src/core/defense.js', location.href).href), g = CG.game, t = g.town;
        t.coins = Math.max(t.coins, 500); t.goods.stone = Math.max(t.goods.stone || 0, 50);
        d.buildTower(g, t, 0, 'crossbow'); d.callEarly(g, t); g.shared.seen.waves = true;
        const c0 = syn.cancels; CG.audio.set('read', 1); document.getElementById('coachOk').click();
        out.closeStops = !CG.speech.speaking() && syn.cancels > c0;
        for (let i = 0; i < 60 && CG.coach.current !== 'dc-stone'; i++) await new Promise(r => setTimeout(r, 100));
        await new Promise(r => setTimeout(r, 50));
        out.auto = CG.coach.current === 'dc-stone' && syn.said.at(-1) === CG.coach.words() && CG.speech.speaking();
        CG.audio.set('read', 0); CG.speech.stop();
        // no on-device voice: the button goes away
        window.__voices = [{ name: 'Online', lang: 'en-US', localService: false }]; syn.fire();
        out.hidden = document.getElementById('coachSpeak').hidden;
        window.__voices = [{ name: 'Device', lang: 'en-US', localService: true }]; syn.fire();
        return out;
      });
      for (const [k, v] of Object.entries(sp)) if (!v && k !== 'size' && k !== 'label') bad.push('speaker button: not ' + k);
      if (sp.size < 36) bad.push('speaker button is ' + sp.size + ' px, under 36');
      if (sp.label !== 'Read aloud') bad.push('speaker button label ' + sp.label);
      // the next card spotlights the Stone Camp (the speaker check above has already moved on to it)
      if (!await waitFor(page, () => CG.coach.current === 'dc-stone', 6000)) bad.push('the Stone Camp card did not follow');
      const hole = await page.evaluate(() => { const h = document.querySelector('#coach .hole'); return !h.hidden && h.getBoundingClientRect().width > 0; });
      if (!hole) bad.push('no spotlight on the Stone Camp');
      await page.evaluate(() => document.getElementById('coachOk').click());
      await sleep(300);
      const after = await page.evaluate(() => !!CG.game.shared.seen['dc-welcome'] && !!CG.game.shared.seen['dc-stone']);
      if (!after) bad.push('Got it did not dismiss the cards');
      await page.reload(); await waitFor(page, () => window.CG && CG.ready);
      await page.evaluate(() => document.getElementById('play').click());
      await waitFor(page, () => CG.town && CG.town.frames > 5); await sleep(2500);
      if (await page.evaluate(() => ['dc-welcome', 'dc-stone'].includes(CG.coach.current))) bad.push('the welcome cards came back after a reload');
      // the Menu's Read aloud section (with an on-device voice): the Voice slider and the Read cards aloud switch
      const menu = await page.evaluate(async () => { CG.coach.skipAll(); CG.play.openMenu(); await new Promise(r => setTimeout(r, 300)); const r = document.getElementById('readAloud'); const o = { voice: !!document.getElementById('voiceVol'), read: !!r && /Read cards aloud/.test(r.textContent) }; r.click(); o.on = CG.audio.get('read') === 1; r.click(); o.off = CG.audio.get('read') === 0; return o; });
      for (const [k, v] of Object.entries(menu)) if (!v) bad.push('Menu read aloud: not ' + k);
      bad.push(...(await check(page)).map(b => 'menu: ' + b));
      await page.evaluate(() => document.getElementById('sheetClose').click());
    }
    bad.push(...errs);
    console.log('coach', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await b3.close(); srv3.close(); }

  // only the map zooms, never the page (owner rule): on a phone (touch, mobile viewport), pinch with two fingers over
  // the top bar and over the map; the page's zoom (visualViewport.scale) stays 1
  const srvP = await start(0), bP = await chromium.launch();
  try {
    const page = await bP.newPage({ viewport: { width: 400, height: 860 }, mobile: true }), bad = [];
    await page.goto(srvP.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready);
    await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5); await sleep(300);
    const spots = await page.evaluate(() => { const w = document.getElementById('wave').getBoundingClientRect(); return { hud: [Math.round(w.left + w.width / 2), Math.round(w.top + w.height / 2)], map: [200, 520] }; });
    for (const [where, [x, y]] of Object.entries(spots)) for (const scaleFactor of [2.2, .5]) {
      await page.cdp('Input.synthesizePinchGesture', { x, y, scaleFactor, gestureSourceType: 'touch', relativeSpeed: 600 });
      await sleep(250);
      const scale = await page.evaluate(() => window.visualViewport ? visualViewport.scale : 1);
      if (Math.abs(scale - 1) > .01) bad.push('a pinch over the ' + where + ' zoomed the page to ' + scale.toFixed(2));
    }
    // headless Chrome does not zoom the page on a pretend pinch even without these, so check the settings themselves
    const set = await page.evaluate(() => {
      const meta = (document.querySelector('meta[name=viewport]') || {}).content || '', css = n => getComputedStyle(n).touchAction;
      return { meta: /maximum-scale=1(,|$)/.test(meta) && /user-scalable=no/.test(meta), html: css(document.documentElement) === 'none', body: css(document.body) === 'none', canvas: css(document.getElementById('view')) === 'none' };
    });
    for (const [k, v] of Object.entries(set)) if (!v) bad.push('page zoom is not blocked: ' + (k === 'meta' ? 'the viewport meta lacks maximum-scale=1 and user-scalable=no' : k + ' lacks touch-action none'));
    console.log('pinch', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bP.close(); srvP.close(); }

  // turning the phone (owner bug, 2026-11-18): portrait 400x800 to landscape 900x400 and back, on the title, in a town
  // and on the empire map. The canvas and its drawing buffer fill the screen each time, taps still open cards, and
  // nothing in the HUD is cut off
  const srvR = await start(0), bR = await chromium.launch();
  try {
    const page = await bR.newPage({ viewport: { width: 400, height: 800 } }), errs = [], bad = [];
    page.on('pageerror', e => errs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    const fills = async where => {
      await sleep(700);
      const f = await page.evaluate(() => {
        const c = document.getElementById('view'), r = c.getBoundingClientRect(), W = innerWidth, H = innerHeight, cut = [];
        for (const n of document.querySelectorAll('.hud .hudleft, .hud .hudright, #goodsStrip, #placeBar, #callWave, #pauseBtn, #holdWaves')) {
          const b = n.getBoundingClientRect(); if (!b.width || n.closest('[hidden]')) continue;
          if (b.left < -1 || b.top < -1 || b.right > W + 1 || b.bottom > H + 1) cut.push(n.id || n.className);
        }
        return { css: [Math.round(r.width), Math.round(r.height)], screen: [W, H], buf: [c.width, c.height], cut };
      });
      if (Math.abs(f.css[0] - f.screen[0]) > 1 || Math.abs(f.css[1] - f.screen[1]) > 1) bad.push(where + ': the canvas is ' + f.css.join('x') + ' on a ' + f.screen.join('x') + ' screen');
      if (Math.abs(f.buf[0] / f.buf[1] - f.screen[0] / f.screen[1]) > .03) bad.push(where + ': the drawing buffer is ' + f.buf.join('x') + ' on a ' + f.screen.join('x') + ' screen');
      if (f.cut.length) bad.push(where + ': cut off ' + f.cut.join(', '));
      bad.push(...(await check(page)).map(b => where + ': ' + b));
    };
    await page.goto(srvR.url + '?coach=off&start=gulch'); await waitFor(page, () => window.CG && CG.ready && (!CG.scene || CG.scene.frames > 3));
    await fills('title portrait');
    await page.setViewportSize({ width: 900, height: 400 }); await fills('title landscape');
    await page.setViewportSize({ width: 400, height: 800 }); await fills('title back to portrait');
    await page.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    await waitFor(page, () => window.CG && CG.town && CG.town.frames > 5); await sleep(300);
    await fills('town portrait');
    for (const [where, width, height] of [['town landscape', 900, 400], ['town back to portrait', 400, 800]]) {
      await page.setViewportSize({ width, height }); await fills(where);
      const taps = await tapEverything(page);
      if (!taps.tried) bad.push(where + ': no object could be tapped');
      bad.push(...taps.miss.map(m => where + ': ' + m));
    }
    // the empire map measures the canvas too
    await page.evaluate(() => { const t = CG.game.town; t.bestWave = 20; t.wave = 21; });
    if (!await waitFor(page, () => !document.getElementById('mapBtn').hidden, 6000)) bad.push('no Map button');
    else {
      await page.evaluate(() => { if (CG.coach && CG.coach.skipAll) CG.coach.skipAll(); document.getElementById('mapBtn').click(); });
      if (!await waitFor(page, () => CG.map && CG.map.frames > 5, 8000)) bad.push('Map did not open the map');
      else {
        // the map's camera flies in when it opens and the labels follow it: let it settle first, so a label still
        // off screen at rest fails and one caught mid-flight on a busy machine does not (2026.11.24-1: 1 run in 3)
        await waitFor(page, () => [...document.querySelectorAll('#mapBadges .mapbadge')].filter(b => !b.hidden).every(b => { const r = b.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1; }), 4000);
        await fills('map portrait');
        await page.setViewportSize({ width: 900, height: 400 }); await fills('map landscape');
        await page.setViewportSize({ width: 400, height: 800 }); await fills('map back to portrait');
      }
    }
    bad.push(...errs);
    console.log('rotate', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await bR.close(); srvR.close(); }

  // offline: install the service worker, then stop the server and load again
  const srv2 = await start(0), b2 = await chromium.launch();
  try {
    const page = await b2.newPage({ viewport: { width: 400, height: 860 } }), errs = [];
    await page.goto(srv2.url);
    await waitFor(page, () => navigator.serviceWorker && navigator.serviceWorker.ready.then(() => true));
    await page.reload(); await waitFor(page, () => window.CG && CG.ready && !!navigator.serviceWorker.controller);
    await sleep(1500); // let the network-first copies land in the cache
    srv2.close(); await sleep(200);
    page.on('pageerror', e => errs.push(e.message));
    await page.reload();
    const ok = await waitFor(page, () => window.CG && CG.ready && CG.scene && CG.scene.frames > 3, 10000);
    const bad = ok ? [...await check(page), ...errs] : ['did not boot offline', ...errs];
    console.log('offline', bad.length ? 'FAIL ' + bad.join('; ') : 'ok');
    failed += bad.length ? 1 : 0;
  } finally { await b2.close(); }
  process.exitCode = failed ? 1 : 0;
}

if (import.meta.url.endsWith('/tools/smoke.js') && process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tools/smoke.js')) {
  run().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => setTimeout(() => process.exit(), 100));
}
