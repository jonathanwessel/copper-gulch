/* Gamepad play (Juice and extras part 4): a controller moves a white box between the pads, towers and buildings, opens
   their cards, presses the cards' buttons, and pans and zooms the town. What the buttons ask for is worked out in
   pad-plan.js; this file reads the pad, finds what is on screen and acts as a tap would.
     A opens what the box is on, or presses the button in focus. B closes the card, sheet or tip on top.
     LB and RB step the focus through the buttons on screen (Research, Perks, the goal's button), so a goal that names
     a button can be done with a pad (the fresh-eyes read of 2026.12.09-3); a push of the stick takes the box back, and
     the hint by the lit button says so ("A Menu", then a D-pad key and Box).
     The arrows or the left stick move the box (or the focus on an open card). The right stick pans, the triggers
     zoom. Y is Call now, X is Map, Start is Pause and Back is Menu.
   It reads the page only on a press or a push (never every frame), apart from the camera's own ground read while the
   right stick pans, as a finger's drag does. A pad that is never plugged in costs nothing: the loop runs only while one
   is connected. */
import { readPad, PadState, pickToward, nearest, PAD } from './pad-plan.js';

let used = false; // a pad has been used on this device since the page opened (the coach's card waits for it)
const HINT_H = 22; // the A hint's height in px (.padhint in index.html)
/* True once a controller has been plugged in and used here. */
export const padUsed = () => used;
let under = null; // what the box stands on now ({ spot }, { plot } or { air }), for its tip card's spotlight
/* The thing under the box, or null. */
export const padAt = () => under;
let square = null; // where the box is drawn: { x, y, s } (its middle and its side in px), null while it is hidden
/* The box's square on screen as it is drawn, for the tip card's spotlight (Controller hints part 2 item 4: the spotlight,
   set round the building's roof point, sat half a box above the box, two frames on one building). */
export const padBox = () => square;
/* What a button says it does, for the A hint beside it: its own word when short and with no number ("Menu", "Hold
   waves"), else its label, else Press (Controller hints part 2 item 3: "A Press" under Menu did not name what A does
   there; a count such as the coins' "20+0/s" names no act). */
export function keyWord(n) {
  const t = n ? String(n.textContent || '').replace(/\s+/g, ' ').trim() : '', l = n && n.getAttribute ? String(n.getAttribute('aria-label') || '').trim() : '';
  return t && t.length <= 12 && !/\d/.test(t) ? t : l && l.length <= 12 ? l : 'Press';
}
/* True while the pad is the last input used (the padon class): words that name a tap follow it (src/ui/input-words.js). */
export const padNow = () => document.documentElement.classList.contains('padon');
/* The input in use changed: the goal strip, a tip card and the toasts set their words again (event cginput). */
const setPad = on => { const h = document.documentElement; if (h.classList.contains('padon') === on) return; h.classList.toggle('padon', on); dispatchEvent(new Event('cginput')); };

const TOP = ['.coachcard', '.newscard', '#sheet', '#mapCard', '#card']; // the layers a press acts in, the top first
const CLOSE = /^(Close|Got it|Stay here|OK|Done|Back|Not now)$/;
const shows = n => !!n && !n.hidden && !n.closest('[hidden]') && n.getClientRects().length > 0;
const mid = n => { const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, n }; };
/* The buttons a press can reach in a layer: shown, enabled and inside the screen. */
const pressable = root => [...root.querySelectorAll('button, [role="button"], input, select, a[href]')].filter(n => !n.disabled && shows(n) && (() => { const r = n.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; })());

export function startGamepad(cg = window.CG) {
  const state = new PadState(), html = document.documentElement;
  const box = document.createElement('div'); box.className = 'padcursor'; box.hidden = true; document.body.append(box);
  // what A does where the box stands, under the box (Controller hints item 1: once the tip card closed, nothing on screen
  // said it). On the box A opens the card of the thing in it, never builds or upgrades by itself, so "Open" fits every
  // thing; on a button LB or RB lit it says "Press".
  const hint = document.createElement('div'); hint.className = 'padhint'; hint.hidden = true; hint.setAttribute('aria-hidden', 'true');
  const key = document.createElement('b'), word = document.createTextNode(' Open'); key.textContent = 'A'; hint.append(key, word);
  // under a button LB or RB lit, the way back to the box too, a drawn D-pad key and Box (Controller hints part 3 item 1:
  // once RB lit a button nothing on screen said how to get the box back; only the closed tip card said it)
  const way = document.createElement('span'), dk = document.createElement('i'); way.className = 'padback'; dk.textContent = 'D-pad'; way.append(dk, ' Box'); way.hidden = true;
  hint.append(way); document.body.append(hint);
  let raf = 0, last = performance.now(), cur = null, shown = '';
  const pads = () => { const list = (navigator.getGamepads && navigator.getGamepads()) || []; for (const p of list) if (p && p.connected !== false) return p; return null; };
  /* The things the box can stand on in the town in play: every pad, every plot and the Airfield, where they are on
     screen now (the same ones a tap opens). */
  // where a thing stands on screen and half its size there (r): a pad's rim round its middle on the ground, a tower's
  // middle over it, a plot's ground, the Airfield's point; so the box hugs that one thing and never the plot beside it
  // (the first shot's box, on a building's roof point at a fixed size, held half a pad and half the plot under it)
  const look = hit => {
    const v = cg.town, t = cg.game && cg.game.town; if (!v || !t || !hit) return null;
    if (hit.air) { const a = v.projectAir && v.projectAir(); return a ? { x: a.x, y: a.y, r: 34 } : null; }
    const B = t.def.board, xz = hit.spot !== undefined ? B.spots[hit.spot] : B.plots[hit.plot]; if (!xz) return null;
    const [x, z] = xz, y = hit.spot !== undefined ? (t.towers.some(w => w.spot === hit.spot) ? .6 : .1) : .2, rad = hit.spot !== undefined ? .72 : .85;
    const p = v.projectPoint(x, y, z); if (!p) return null;
    let r = 0; for (const [dx, dz] of [[rad, 0], [0, rad]]) { const q = v.projectPoint(x + dx, y, z + dz); if (q) r = Math.max(r, Math.hypot(q.x - p.x, q.y - p.y)); }
    return { x: p.x, y: p.y, r: Math.max(14, Math.min(48, r || 24)) };
  };
  const things = () => {
    const t = cg.game && cg.game.town; if (!cg.town || !t) return [];
    const out = [], B = t.def.board, W = innerWidth, H = innerHeight, add = (hit, key) => { const p = look(hit); if (p && p.x > 8 && p.x < W - 8 && p.y > 8 && p.y < H - 8) out.push({ ...p, hit, key }); };
    B.spots.forEach((_, i) => add({ spot: i }, 's' + i));
    for (const id of Object.keys(B.plots || {})) add({ plot: id }, 'p' + id);
    if (B.airfield) add({ air: true }, 'air');
    return out;
  };
  const where = c => (c ? look(c.hit) : null);
  /* The layer on top: a tip card, a news card, a sheet or a card; null when the town (or the page) has none. */
  // cheap: by the hidden marks alone, for the frame (no layout there); a press measures (shows)
  const layer = (cheap = false) => { for (const s of TOP) { const n = document.querySelector(s); if (cheap ? n && !n.hidden && !n.closest('[hidden]') : shows(n)) return n; } return null; };
  const focusIn = root => { const a = document.activeElement; return a && root.contains(a) && a !== root ? a : null; };
  /* The button A presses in a layer: the one in focus, else on a tip card its lit button (Got it, or the card's Go),
     which wears the A key (Controller hints part 2 item 1: under the tip card nothing said what A does, and its first
     press lit the speaker). By the hidden marks alone, so the frame can ask it. */
  const aim = root => focusIn(root) || (root.matches('.coachcard') ? [...root.querySelectorAll('.coachbtns button.primary')].find(n => !n.hidden && !n.disabled) || null : null);
  // a tap target that is not a button (a row or a word with role button) takes the focus once it has a tabindex
  const focus = n => { if (!n) return; if (!n.matches('button, input, select, a[href]') && !n.hasAttribute('tabindex')) n.tabIndex = -1; n.focus({ preventScroll: true }); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); held = hold(n); };
  /* The button in focus, kept by a key that outlives its card being drawn again: a card is rebuilt when its counts
     change (timber coming in redraws a stone pad's Build buttons, play.js paintSpot), which took the focus off it and
     left a controller player with nothing lit (Controller hints part 2, found by pad-check one run in three). */
  const BTN = 'button, [role="button"], input, select, a[href]';
  const keyOf = (n, root) => (n.id ? '#' + n.id : n.dataset && n.dataset.kind ? 'k' + n.dataset.kind : 'i' + [...root.querySelectorAll(BTN)].indexOf(n));
  const hold = n => { const root = n.closest(TOP.join(',')); return root ? { n, root, key: keyOf(n, root) } : null; };
  let held = null;
  const back = root => {
    const own = pressable(root).find(n => n.classList.contains('close') || CLOSE.test((n.textContent || '').trim()));
    if (own) { own.click(); return; }
    if (root.id === 'sheet' && cg.play) cg.play.sheets.close();
    else if (root.id === 'card' && cg.play) cg.play.close();
  };
  const click = sel => { const n = document.querySelector(sel); if (n && shows(n) && !n.disabled) n.click(); };
  /* The box goes to the lot or pad the goal names when it has none, or its own is gone from the screen (the strip's own
     target, play.js goalHit), else to the thing nearest the screen's middle. */
  const goalKey = () => { const g = cg.play && cg.play.goalHit(); return g ? (g.plot ? 'p' + g.plot : 's' + g.spot) : null; };
  const place = () => {
    const list = things(); if (!list.length) { cur = null; return; }
    if (cur && list.some(p => p.key === cur.key)) return;
    const k = goalKey(); cur = (k && list.find(p => p.key === k)) || nearest({ x: innerWidth / 2, y: innerHeight / 2 }, list);
  };
  /* The buttons on screen in reading order (rows from the top, then left to right), and the focus one step along them
     from the button in focus, round at the ends; the first (or last) when none has it. */
  const hud = () => pressable(document.body).filter(n => !n.closest(TOP.join(','))).map(mid).sort((a, b) => (Math.abs(a.y - b.y) > 16 ? a.y - b.y : a.x - b.x));
  let lit = null; // the button on screen LB or RB put the focus on (the box steps aside while it has it)
  function step(d) {
    const list = hud(); if (!list.length) return;
    const i = list.findIndex(p => p.n === document.activeElement);
    lit = list[i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length].n; focus(lit);
  }
  function act(ev) {
    const top = layer();
    for (const b of ev.press) {
      if (b === 'start') { click('#pauseBtn'); continue; }
      if (b === 'back') { click('#menuBtn'); continue; }
      if (top) {
        if (b === 'a') { const f = aim(top); if (f) f.click(); else focus(pressable(top)[0]); }
        else if (b === 'b') back(top);
        continue;
      }
      if (b === 'lb' || b === 'rb') { step(b === 'rb' ? 1 : -1); continue; }
      if (b === 'y') click('#callWave');
      else if (b === 'x') click('#mapBtn');
      else if (b === 'b') { const a = document.activeElement; if (a && a !== document.body) a.blur(); }
      else if (b === 'a') {
        const a = document.activeElement;
        if (a && a !== document.body && shows(a) && a.matches('button, [role="button"]')) a.click();
        else if (cg.town && cg.play) { place(); if (cur) cg.play.tap(cur.hit); }
        else focus(pressable(document.body)[0]);
      }
    }
    if (!ev.move) return;
    if (top || !cg.town) { // the focus moves between the buttons on top (the title and the empire map have no box)
      const root = top || document.body, list = pressable(root).map(mid), f = focusIn(root);
      // the first push lands on the button nearest the screen's middle that does not close the card
      const keep = list.filter(p => !(p.n.classList.contains('close') || CLOSE.test((p.n.textContent || '').trim())));
      const next = f ? pickToward(mid(f), list, ev.move) : nearest({ x: innerWidth / 2, y: innerHeight / 2 }, keep.length ? keep : list);
      if (next) focus(next.n);
      return;
    }
    const a = document.activeElement; if (a && a !== document.body) a.blur(); // the box takes over from a button in focus
    const list = things();
    if (!cur) { place(); return; }
    const at = where(cur), next = at && pickToward(at, list, ev.move);
    if (next) cur = next;
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (document.hidden) return;
    const gp = pads(); if (!gp) return;
    const ev = state.step(readPad(gp), now / 1000);
    if (ev.press.length || ev.move) { used = true; setPad(true); act(ev); }
    const rig = cg.town && cg.town.rig, top = layer(true);
    if (rig && !top) {
      if (ev.pan[0] || ev.pan[1]) { used = true; setPad(true); rig.nudge(ev.pan[0] * PAD.pan * dt, ev.pan[1] * PAD.pan * dt); }
      const z = ev.zoom;
      if (Math.abs(z) > .05) { used = true; setPad(true); rig.zoomBy(Math.pow(1 + PAD.zoom, -z * dt)); }
    }
    // the box: on its thing while the pad is in use and no card covers the town (a tip card's spotlight may be on it)
    const padOn = html.classList.contains('padon');
    // a card drawn again under the focus: the focus goes back to the same button in the new one (only then is the card
    // searched, so a still card costs nothing)
    if (held && !held.n.isConnected && padOn && top === held.root && document.activeElement === document.body) {
      const m = [...held.root.querySelectorAll(BTN)].find(x => keyOf(x, held.root) === held.key);
      if (m) focus(m); else held = null;
    }
    if (padOn && !cur && cg.town) place();
    under = cur ? cur.hit : null;
    const onButton = !!lit && document.activeElement === lit && !top; // a button LB or RB lit, until the focus leaves it
    const p = padOn && !onButton && (!top || top.matches('.coachcard')) && cg.town && cur ? where(cur) : null;
    // its corners a few pixels out from the thing's edge: the box is 54 px, scaled to the thing
    const k = p ? Math.max(.55, Math.min(2, (2 * p.r + 14) / 54)).toFixed(2) : '';
    const want = p ? Math.round(p.x) + ',' + Math.round(p.y) + ',' + k : '';
    if (want !== shown) { shown = want; box.hidden = !p; square = p ? { x: Math.round(p.x), y: Math.round(p.y), s: Math.round(54 * +k) } : null; if (p) box.style.transform = 'translate(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px) scale(' + k + ')'; }
    // on a tip card the button A presses wears the A key (.akey in index.html), as the box wears "A Open"
    const ak = padOn && top && top.matches('.coachcard') ? aim(top) : null;
    if (ak !== keyed) { if (keyed) keyed.classList.remove('akey'); keyed = ak; if (ak) ak.classList.add('akey'); }
    // the A hint: "Open" under the box while nothing covers the town, the lit button's own word under a button LB or RB
    // lit ("A Menu"), and none while a card is on top, where the card's button wears the key (the fresh-eyes read of the
    // first build: "A Open" under the box beside the tip's lit Got it, and nothing near Menu once RB lit it).
    // Measured only when it moves.
    const hk = onButton ? 'lit' : p && !top ? want : '';
    if (hk !== hintAt || (onButton && lit !== hintLit)) {
      hintAt = hk; hintLit = onButton ? lit : null; hint.hidden = !hk;
      if (onButton) { const r = lit.getBoundingClientRect(); putHint((r.left + r.right) / 2, r.top, r.bottom, keyWord(lit), true); }
      else if (hk) { const half = 27 * +k; putHint(p.x, p.y - half, p.y + half, 'Open', false); }
    }
  }
  let hintAt = '', hintLit = null, keyed = null;
  /* The hint under a thing's foot, or over its head when the foot is near the screen's bottom, kept inside the screen.
     Its width follows its words (at least 64 px), read once when they change; back: the way back to the box shows too. */
  let hintW = 64;
  function putHint(x, top, bottom, verb, back) {
    if (word.data !== ' ' + verb || way.hidden === back) { word.data = ' ' + verb; way.hidden = !back; hint.hidden = false; hintW = Math.max(64, hint.offsetWidth || 64); }
    const half = hintW / 2 + 4, y = bottom + 4 + HINT_H + 6 > innerHeight ? top - 4 - HINT_H : bottom + 4, cx = Math.max(half, Math.min(innerWidth - half, x));
    hint.style.transform = 'translate(' + Math.round(cx - hintW / 2) + 'px,' + Math.round(y) + 'px)';
  }
  const hide = () => { box.hidden = true; hint.hidden = true; shown = ''; square = null; hintAt = ''; hintLit = null; if (keyed) { keyed.classList.remove('akey'); keyed = null; } };
  const on = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const off = () => { if (!pads() && raf) { cancelAnimationFrame(raf); raf = 0; hide(); setPad(false); } };
  addEventListener('gamepadconnected', on);
  addEventListener('gamepaddisconnected', () => setTimeout(off, 0));
  // a finger or the mouse takes over: the box and the focus ring go until the pad is used again
  addEventListener('pointerdown', () => { if (html.classList.contains('padon')) { setPad(false); hide(); } }, { capture: true, passive: true });
  if (pads()) on();
  return {
    /* Smoke: where the box is ({ x, y, key }) or null, and a new town's box starts over. */
    box: () => (cur ? { ...(where(cur) || {}), key: cur.key } : null),
    reset: () => { cur = null; },
    stop: () => { cancelAnimationFrame(raf); raf = 0; box.remove(); hint.remove(); },
  };
}
