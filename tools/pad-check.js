// Gamepad play (M7, Juice and extras part 4), with a stubbed controller in the standard layout: a push shows the white
// box on the pad or building nearest the middle, on that thing's place on screen; another push moves it the way pushed;
// A opens that thing's card; a push then moves the focus onto the card's buttons, with a ring a player can see; B closes
// the card; the right stick pans and the right trigger zooms in; Start pauses and starts again; a finger on the screen
// takes the box away. smoke.js runs padCheck in the town in play at every size; `node tools/pad-check.js` runs it alone
// in Copper Gulch at phone size (about a minute, for seeing it red on a broken build). Returns a list of problems.
import { pathToFileURL } from 'node:url';

export async function padCheck(page) {
  const out = [];
  const r = await page.evaluate(async () => {
    const wait = ms => new Promise(res => setTimeout(res, ms)), frames = n => new Promise(res => { const f = () => (--n <= 0 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    CG.play.close(); CG.play.sheets.close(); await wait(300);
    // the stub: 17 buttons and 4 axes, changed in place as a real pad's are between looks
    const pad = { id: 'stub', index: 0, connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
    const real = navigator.getGamepads && navigator.getGamepads.bind(navigator);
    navigator.getGamepads = () => [pad];
    const ev = new Event('gamepadconnected'); ev.gamepad = pad; dispatchEvent(ev);
    const press = async (i, ms = 90) => { pad.buttons[i] = { pressed: true, value: 1 }; await wait(ms); pad.buttons[i] = { pressed: false, value: 0 }; await frames(3); await wait(60); };
    const boxEl = () => document.querySelector('.padcursor');
    const boxAt = () => { const b = boxEl(); if (!b || b.hidden) return null; const m = /translate\((-?\d+)px, ?(-?\d+)px\)/.exec(b.style.transform); return m ? { x: +m[1], y: +m[2] } : null; };
    const res = {};
    // 1. a push shows the box on a thing: its drawn corners hold that thing's middle on the ground and no other pad's or
    // plot's (measured here from the board, not by the box's own placing: the first shot's box held half a pad and half
    // the plot under it)
    const mids = () => { const B = CG.game.town.def.board, v = CG.town, out = []; B.spots.forEach(([x, z], i) => { const p = v.projectPoint(x, 0, z); if (p) out.push({ key: 's' + i, x: p.x, y: p.y }); }); for (const [id, [x, z]] of Object.entries(B.plots || {})) { const p = v.projectPoint(x, 0, z); if (p) out.push({ key: 'p' + id, x: p.x, y: p.y }); } return out; };
    const holds = () => { const b = boxEl(); if (!b || b.hidden) return null; const r = b.getBoundingClientRect(); return mids().filter(m => m.x > r.left && m.x < r.right && m.y > r.top && m.y < r.bottom).map(m => m.key); };
    await press(15); const k1 = CG.pad.box(), a1 = boxAt(), h1 = holds();
    res.first = { key: k1 && k1.key, box: a1, holds: h1 };
    // 1b. the box's first place is the lot the goal names (its cream square, CG.town.goalLot) when that lot is on screen
    // (Controller hints item 2: "Pick the Lumber Camp" with the box on a pad across the town)
    const gl = CG.town.goalLot, lb = gl && CG.town.lotBox(gl), mx = lb && (lb.l + lb.r) / 2, my = lb && (lb.t + lb.b) / 2;
    res.first.goal = gl || null; res.first.goalOn = !!(lb && mx > 8 && mx < innerWidth - 8 && my > 8 && my < innerHeight - 8);
    const gm = document.getElementById('goalMark'), gt = document.querySelector('.gtext');
    res.first.strip = gt ? gt.textContent : ''; res.first.mark = gm && !gm.hidden ? { on: gm.classList.contains('onel'), r: (b => [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)])(gm.getBoundingClientRect()) } : null;
    // a goal on a pad: the thing whose middle lies inside the goal's ring on the ground (the spotlight's own mark, not on
    // a button), the one nearest the ring's middle
    const m = res.first.mark;
    if (m && !m.on && m.r[2] > 0) {
      const cx = m.r[0] + m.r[2] / 2, cy = m.r[1] + m.r[3] / 2, inside = mids().filter(q => q.x > m.r[0] && q.x < m.r[0] + m.r[2] && q.y > m.r[1] && q.y < m.r[1] + m.r[3]);
      inside.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
      res.first.ring = inside.length ? inside[0].key : null;
    }
    // 1c. under (or over) the box, a hint that says what A does there, whole on screen (Controller hints item 1)
    const hn = [...document.querySelectorAll('.padhint')].find(n => !n.hidden && n.getClientRects().length), bx = boxEl();
    if (hn && bx) {
      const h = hn.getBoundingClientRect(), b = bx.getBoundingClientRect();
      res.hint = { text: (hn.innerText || '').replace(/\s+/g, ' ').trim(), dx: Math.round((h.left + h.right) / 2 - (b.left + b.right) / 2), gapBelow: Math.round(h.top - b.bottom), gapAbove: Math.round(b.top - h.bottom), whole: h.left >= 0 && h.top >= 0 && h.right <= innerWidth && h.bottom <= innerHeight };
    } else res.hint = null;
    // 1d. the controller's tip card (Controller hints part 2): its spotlight is the box's own square (item 4: it sat half
    // a box above the box), its keys are drawn as keys (item 2), the button A presses wears the A key and no hint stands
    // under the box beside it (item 1), and A closes it. The coach's seen marks and its sleep are put back after.
    {
      const seen = CG.game.shared.seen, had = new Set(Object.keys(seen)), slept = CG.coach.asleep;
      CG.coach.skipAll(); delete seen.gamepad; CG.game.cardAt = null; CG.coach.wake();
      for (let i = 0; i < 80 && CG.coach.current !== 'gamepad'; i++) await wait(100);
      await wait(600); await frames(3);
      const card = document.querySelector('.coachcard'), hole = document.querySelector('#coach .hole'), bx2 = boxEl(), ak = document.querySelector('.akey');
      const rr = n => { if (!n || n.hidden || !n.getClientRects().length) return null; const b = n.getBoundingClientRect(); return { x: Math.round((b.left + b.right) / 2), y: Math.round((b.top + b.bottom) / 2), w: Math.round(b.width), h: Math.round(b.height) }; };
      // its lines as drawn, and the keys it draws by name (Controller hints part 3: X was never named, and "Then A presses
      // it." stood as a line of its own)
      const tp = card && card.querySelector('p');
      res.tipLines = tp ? tp.innerText.split('\n').map(l => l.trim()).filter(Boolean) : [];
      res.tipKeys = card ? [...card.querySelectorAll('p .key')].map(k => k.textContent) : [];
      const mbt = document.getElementById('mapBtn'); res.tipMap = !!mbt && !mbt.closest('[hidden]') && mbt.getClientRects().length > 0;
      res.tip = { shown: CG.coach.current === 'gamepad', keys: card ? card.querySelectorAll('p .key').length : 0, akey: ak ? ak.id || ak.textContent.trim() : null, akeyIn: !!(ak && card && card.contains(ak)), hint: [...document.querySelectorAll('.padhint')].some(n => !n.hidden), hole: rr(hole), box: rr(bx2) };
      await press(0); await wait(200);
      res.tip.closedByA = CG.coach.current !== 'gamepad';
      if (CG.coach.current) CG.coach.dismiss();
      for (const k of Object.keys(seen)) if (!had.has(k)) delete seen[k];
      if (slept) CG.coach.wake(false);
      await frames(3);
    }
    // 2. pushes move it the way pushed (right, else left, down or up: a thing at the screen's edge has nothing past it)
    res.moved = null;
    for (const [i, dx, dy] of [[15, 1, 0], [14, -1, 0], [13, 0, 1], [12, 0, -1]]) {
      const before = CG.pad.box(); await press(i); const after = CG.pad.box();
      if (before && after && after.key !== before.key) { res.moved = { dir: [dx, dy], from: before.key, to: after.key, along: Math.round((after.x - before.x) * dx + (after.y - before.y) * dy) }; break; }
    }
    // 3. A opens the card of the thing under the box
    const under = CG.pad.box(); await press(0); await wait(250);
    const card = document.getElementById('card'), want = under && (under.key[0] === 's' ? 'spot:' + under.key.slice(1) : under.key === 'air' ? 'air' : under.key.slice(1));
    res.opened = { want, current: CG.play.current(), shown: !card.hidden || (want === 'air' && CG.play.sheets.current === 'airfield'), hint: [...document.querySelectorAll('.padhint')].some(n => !n.hidden) };
    // 4. a push puts the focus on the card's buttons, with a ring that shows; B closes the card
    await press(13); await wait(100);
    const f = document.activeElement, cs = f && getComputedStyle(f);
    res.focus = { notClose: !!(f && !/^(Close|Got it)$/.test((f.textContent || '').trim())), inCard: !!(f && (card.contains(f) || (document.getElementById('sheet') || document.body).contains(f)) && f !== document.body), tag: f && f.tagName, text: f && (f.textContent || '').trim().slice(0, 30), ring: cs ? cs.outlineStyle + ' ' + cs.outlineWidth : '' };
    // 4b. the card is drawn again as goods come in (a stone pad's Build buttons show have / need): the focus stays on a
    // button of the card (Controller hints part 2: it fell to the page one run in three, and nothing was lit)
    {
      // goods and the purse both move, since a building's card draws again on what it can pay, not on every count
      // (smoke's box opens a building, the standalone run a stone pad); the coins go back after
      const old = card.firstChild, tw = CG.game.town, coins = tw.coins; for (const g of Object.keys(tw.goods)) tw.goods[g] = (tw.goods[g] || 0) + 7;
      tw.coins = 0; await wait(400); await frames(3);
      const f2 = document.activeElement; res.focus.redrawn = !!old && !old.isConnected; res.focus.kept = !!(f2 && f2 !== document.body && card.contains(f2));
      tw.coins = coins; await frames(3);
    }
    await press(1); await wait(250);
    res.closed =card.hidden && !CG.play.current() && !CG.play.sheets.current;
    // 5. the right stick pans and the right trigger zooms in, while nothing covers the town
    const rig = CG.town.rig, c0 = { x: rig.c.x, z: rig.c.z, dist: rig.c.dist };
    pad.axes[2] = 1; await wait(400); pad.axes[2] = 0; await frames(2);
    const c1 = { x: rig.c.x, z: rig.c.z, dist: rig.c.dist };
    pad.buttons[7] = { pressed: true, value: 1 }; await wait(400); pad.buttons[7] = { pressed: false, value: 0 }; await frames(2);
    res.pan = Math.round(Math.hypot(c1.x - c0.x, c1.z - c0.z) * 100) / 100;
    res.zoom = Math.round((c1.dist - rig.c.dist) * 100) / 100; // in: the camera came closer
    // 6. Start pauses and starts again
    await press(9); await wait(150); const p1s = !document.getElementById('pausedBanner').hidden;
    await press(9); await wait(150); const p2s = !document.getElementById('pausedBanner').hidden;
    res.pause = [p1s, p2s];
    // 6b. with the pad in use the goal strip says Pick, never Tap (the fresh-eyes read of 2026.12.09-3); RB puts the
    // focus on a button on screen with a ring, the box steps aside while it has it, and RB again goes on through them
    const strip = () => { const n = document.querySelector('.gtext'); return n && !n.closest('[hidden]') ? n.textContent : ''; };
    await press(15); res.stripPad = strip();
    const seen = new Set(); let ring = '', boxOff = true, inLayer = false;
    for (let i = 0; i < 24; i++) {
      await press(5); const f = document.activeElement;
      if (!f || f === document.body) continue;
      seen.add(f.id || (f.textContent || '').trim().slice(0, 16));
      if (f.closest('.coachcard, .newscard, #sheet, #mapCard, #card')) inLayer = true;
      if (i === 0) {
        const cs = getComputedStyle(f); ring = cs.outlineStyle + ' ' + cs.outlineWidth; boxOff = !boxAt();
        // the hint moves under (or over) the lit button and says Press (the read of the first build: nothing near Menu said A)
        await frames(2); const hn = [...document.querySelectorAll('.padhint')].find(n => !n.hidden && n.getClientRects().length);
        // the way back to the box, a D-pad key drawn inside the hint (Controller hints part 3 item 1), read off the hint's
        // drawn keys and their boxes, not through the game's own parts
        const backKey = hn && [...hn.querySelectorAll('*')].find(n => n.textContent.trim() === 'D-pad' && n.getClientRects().length && getComputedStyle(n).backgroundColor !== 'rgba(0, 0, 0, 0)');
        const bk = backKey && backKey.getBoundingClientRect(), hb = hn && hn.getBoundingClientRect();
        res.rbBack = hn ? { key: !!backKey, inside: !!(bk && bk.left >= hb.left && bk.right <= hb.right + .5 && bk.top >= hb.top - .5 && bk.bottom <= hb.bottom + .5), after: !!(bk && /\bBox\b/.test(hn.textContent.slice(hn.textContent.indexOf('D-pad')))) } : null;
        if (hn) { const h = hn.getBoundingClientRect(), b = f.getBoundingClientRect(); res.rbHint = { text: (hn.innerText || '').replace(/\s+/g, ' ').trim(), over: h.right > b.left && h.left < b.right, gapBelow: Math.round(h.top - b.bottom), gapAbove: Math.round(b.top - h.bottom), whole: h.left >= 0 && h.top >= 0 && h.right <= innerWidth && h.bottom <= innerHeight, button: f.id || (f.textContent || '').trim().slice(0, 16), want: (w => (w && w.length <= 12 && !/\d/.test(w) ? w : 'Press'))((f.textContent || '').replace(/\s+/g, ' ').trim()) }; } else res.rbHint = null;
      }
      // on Menu, a button with a short word of its own, the hint says that word (Controller hints part 2 item 3: "A Press"
      // under Menu did not name what A does), measured here off the drawn hint
      if (f.id === 'menuBtn' && !res.menuHint) { await frames(2); const hn = [...document.querySelectorAll('.padhint')].find(n => !n.hidden && n.getClientRects().length); res.menuHint = hn ? (hn.innerText || '').replace(/\s+/g, ' ').trim() : null; }
    }
    const mb = document.getElementById('mapBtn'), mapShows = !!mb && !mb.closest('[hidden]') && mb.getClientRects().length > 0;
    res.rb = { buttons: seen.size, map: seen.has('mapBtn') || !mapShows, menu: seen.has('menuBtn'), ring, boxOff, inLayer };
    await press(15); res.rb.boxBack = !!boxAt() && document.activeElement === document.body; // a push takes the box back
    // 7. a finger takes over: the box goes, and the strip says Tap again
    await press(15); const shownBefore = !!boxAt();
    document.getElementById('view').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 5, clientY: innerHeight - 5, pointerId: 9 }));
    document.getElementById('view').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 5, clientY: innerHeight - 5, pointerId: 9 }));
    await frames(3); res.finger = { before: shownBefore, after: !!boxAt(), hint: [...document.querySelectorAll('.padhint')].some(n => !n.hidden) };
    res.stripFinger = strip();
    CG.play.close(); CG.play.sheets.close();
    navigator.getGamepads = real || (() => []); dispatchEvent(new Event('gamepaddisconnected')); await frames(3);
    res.boxes = document.querySelectorAll('.padcursor').length;
    // the view goes back home, as the steps after it expect (the first smoke run left it panned and zoomed in, and the
    // workers step found no workers on screen)
    CG.town.rig.reset(); await wait(1500);
    return res;
  });
  if (!r.first.key || !r.first.box || !r.first.holds || (r.first.key !== 'air' && (!r.first.holds.includes(r.first.key) || r.first.holds.length !== 1))) out.push('the box did not show on one thing, its own, on screen ' + JSON.stringify(r.first));
  if (r.first.goalOn && r.first.key !== 'p' + r.first.goal) out.push('the box did not start on the lot the goal names ' + JSON.stringify(r.first));
  else if (!r.first.goalOn && r.first.ring && r.first.key !== r.first.ring) out.push('the box did not start on the pad the goal ring lies on ' + JSON.stringify(r.first));
  const near = h => h && Math.abs(h.dx) <= 3 && ((h.gapBelow >= 0 && h.gapBelow <= 12) || (h.gapAbove >= 0 && h.gapAbove <= 12));
  if (!r.hint || !/^A Open$/.test(r.hint.text) || !near(r.hint) || !r.hint.whole) out.push('no "A Open" hint right by the box, whole on screen ' + JSON.stringify(r.hint));
  const t = r.tip;
  if (!t.shown) out.push('the controller tip card did not show ' + JSON.stringify(t));
  else {
    if (!t.hole || !t.box || Math.abs(t.hole.x - t.box.x) > 4 || Math.abs(t.hole.y - t.box.y) > 4 || Math.abs(t.hole.w - t.box.w - 12) > 6) out.push('the tip card\'s spotlight is not the box\'s own square ' + JSON.stringify(t));
    if (t.keys < 8) out.push('the tip card does not draw its keys as keys ' + JSON.stringify(t));
    if (t.akey !== 'coachOk' || !t.akeyIn || t.hint) out.push('under the tip card, Got it does not wear the A key, or a hint stayed by the box ' + JSON.stringify(t));
    if (!t.closedByA) out.push('A did not press the tip card\'s Got it ' + JSON.stringify(t));
    // every key the pad acts on in a town is named on the card, drawn as a key (Controller hints part 3 item 2: X, which
    // presses Map, was never named); Back is left out on purpose, since LB and RB reach Menu too (decided in the box)
    // X only while the Map button shows: before it, X presses nothing, and "X presses Map" was a WRONG FACT (the read of
    // part 3's first build, where the Gulch run has one place and no Map)
    const miss = ['D-pad', 'A', 'B', 'Y', 'LB', 'RB', 'LT', 'RT', 'Start'].concat(r.tipMap ? ['X'] : []).filter(k => !r.tipKeys.includes(k));
    if (miss.length) out.push('the tip card does not name ' + miss.join(', ') + ' ' + JSON.stringify(r.tipKeys));
    if (r.tipMap && !r.tipLines.some(l => /\bX\b/.test(l) && /\bMap\b/.test(l))) out.push('the tip card does not say what X does ' + JSON.stringify(r.tipLines));
    if (!r.tipMap && r.tipLines.some(l => /\bX\b|\bMap\b/.test(l))) out.push('the tip card names Map with no Map button on screen ' + JSON.stringify(r.tipLines));
    if (r.tipLines.some(l => /\bthe map\b/.test(l))) out.push('the tip card says the map beside the Map button ' + JSON.stringify(r.tipLines));
    // no line leans on the one before (item 3: "Then A presses it." read as a stiff line on its own)
    const lean = r.tipLines.filter(l => /^(Then|And|So|But)\b/.test(l));
    if (lean.length) out.push('a tip card line leans on the line before it ' + JSON.stringify(lean));
  }
  if (!r.moved || r.moved.along <= 0) out.push('a push did not move the box the way pushed ' + JSON.stringify(r.moved));
  if (!r.opened.shown || (r.opened.want !== 'air' && r.opened.current !== r.opened.want)) out.push('A did not open the card of the thing under the box ' + JSON.stringify(r.opened));
  if (r.opened.hint) out.push('the A Open hint stayed on screen with a card open, where A presses the card\'s button');
  if (!r.focus.inCard || !r.focus.notClose || !/solid/.test(r.focus.ring) || /^0/.test(r.focus.ring.split(' ')[1] || '0')) out.push('a push did not put a ring that shows on a button of the card ' + JSON.stringify(r.focus));
  if (r.focus.redrawn && !r.focus.kept) out.push('the focus left the card when the card was drawn again ' + JSON.stringify(r.focus));
  if (!r.focus.redrawn) out.push('the card was not drawn again as goods came in, so the focus keep went unchecked ' + JSON.stringify(r.focus));
  if (!r.closed) out.push('B did not close the card');
  if (!(r.pan > .3)) out.push('the right stick did not pan the town (' + r.pan + ')');
  if (!(r.zoom > .3)) out.push('the right trigger did not zoom in (' + r.zoom + ')');
  if (!r.pause[0] || r.pause[1]) out.push('Start did not pause and start again ' + JSON.stringify(r.pause));
  if (!r.finger.before || r.finger.after || r.finger.hint) out.push('a finger did not take the box and its hint away ' + JSON.stringify(r.finger));
  if (/\btap/i.test(r.stripPad)) out.push('the goal strip says tap while the pad is in use: ' + r.stripPad);
  if (/\bPick\b/.test(r.stripPad) && !/\bTap\b/.test(r.stripFinger)) out.push('the goal strip did not say Tap again after a finger: ' + r.stripFinger);
  if (r.rb.buttons < 4 || !r.rb.map || !r.rb.menu || r.rb.inLayer) out.push('RB did not go through the buttons on screen ' + JSON.stringify(r.rb));
  if (!/solid/.test(r.rb.ring) || !r.rb.boxOff) out.push('a button RB put the focus on has no ring, or the box stayed beside it ' + JSON.stringify(r.rb));
  const near2 = h => h && h.over && ((h.gapBelow >= 0 && h.gapBelow <= 12) || (h.gapAbove >= 0 && h.gapAbove <= 12));
  // the hint names the lit button's own word when it has a short one ("A Menu"), Press only for a long or empty one
  // (Controller hints part 2 item 3), read here from the button's text, not through the game's keyWord
  if (!r.rbHint || r.rbHint.text !== 'A ' + r.rbHint.want + ' D-pad Box' || !near2(r.rbHint) || !r.rbHint.whole) out.push('no hint with the lit button\'s word right by the button RB lit, whole on screen ' + JSON.stringify(r.rbHint));
  if (r.rb.menu && r.menuHint !== 'A Menu D-pad Box') out.push('the hint by the lit Menu button does not say "A Menu" then the way back: ' + JSON.stringify(r.menuHint));
  if (!r.rbBack || !r.rbBack.key || !r.rbBack.inside || !r.rbBack.after) out.push('the hint by the lit button does not show the way back to the box (a D-pad key and Box) ' + JSON.stringify(r.rbBack));
  if (!r.rb.boxBack) out.push('a push after RB did not take the box back ' + JSON.stringify(r.rb));
  if (r.boxes !== 1) out.push('the box is not one element on the page: ' + r.boxes);
  padCheck.last = r;
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { start } = await import('./serve.js'), { chromium } = await import('./cdp.js');
  const srv = await start(0), b = await chromium.launch();
  let bad = ['did not run'], at = null;
  try {
    const p = await b.newPage({ viewport: { width: 400, height: 860 } });
    await p.goto(srv.url + '?coach=off&start=gulch');
    for (let k = 0; k < 150 && !(await p.evaluate(() => !!(window.CG && CG.ready))); k++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    for (let k = 0; k < 150 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 5))); k++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { const n = document.getElementById('newsOk'); if (n) n.click(); });
    bad = await padCheck(p);
    at = JSON.stringify(padCheck.last || null);
  } finally { await b.close(); srv.close(); }
  for (const x of bad) console.log('FAIL ' + x);
  if (at) console.log('read ' + at);
  console.log(bad.length ? 'pad-check red' : 'pad-check ok');
  process.exit(bad.length ? 1 : 0);
}
