/* The explainer cards (src/data/explainers.js): one at a time, a dimmed screen with a spotlight on the thing being
   explained and a short card with "Got it". The game waits while a card is open. Each card shows once; what has been
   seen is kept in the save (game.shared.seen). An explainer with `town` shows only in that town. One with `go` (a town
   id) and `button` gets a second button that takes the player there. startCoach returns
   { frame(dt), current, dismiss(), skipAll(), destroy() }.
   The speaker button at the top right reads the card aloud (src/audio/speech.js, on-device voices only) and a second
   tap stops it. It is hidden when the device has no such voice. With Read cards aloud on (readAuto()), each new card
   reads itself. Speech stops when the card closes or the coach is taken down (switching places). */
import { sayable } from '../audio/speech.js';
import { EXPLAINERS } from '../data/explainers.js';
import { FOES } from '../data/foes.js';
import { militia } from '../core/arms.js';
import { airBuilt, upBlock } from '../core/air.js';
import { UP_ORDER } from '../data/air.js';
import { lostBoss, autoOpen, autoOf } from '../core/automation.js';
import { unlocked } from '../core/economy.js';
import { BUILDINGS } from '../data/buildings.js';
import { charterOffered, perksToPick } from '../core/charter.js';
import { isOutpost } from '../core/economy.js';
import { towerIn, normalTowers, crowdOf, forkNext, foeStatus, lanesOf, nextBoss, jamLeft } from '../core/defense.js';
import { isPitSpot, laneHides, laneIndex } from '../data/towns/index.js';
import { bossName } from './lost.js';
import { tabs, dots } from '../core/reveal.js';
import { nextTowns } from '../core/empire.js';
import { mapOpen } from '../core/map.js';
import { capitalNext, capitalOpen } from '../core/capital.js';
import { foundCost, founded, nodePrice } from '../core/tree.js';
import { stocksSight, stocksOpen, newsNow } from '../core/stocks.js';
import { lawsCall } from '../core/laws.js';
import { conventionOffered } from '../core/convention.js';
import { legacyToPick } from '../core/legacy.js';
import { pioneerHeld } from '../core/pioneer.js';
import { badgeCount, firstBadgeLine, badgeDones } from '../core/badges.js';
import { ordersOf } from '../core/orders.js';
import { cardDue, playTime } from '../core/cards.js';
import { padUsed, padAt, padNow, padBox } from './gamepad.js';
import { forInput } from './input-words.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/* What explainers read: a small view of the town. */
export function helper(town, game = null) {
  const ws = town.waves || {}, levels = Object.entries(town.buildings);
  const top = levels.reduce((a, b) => (b[1] > a[1] ? b : a), ['camp', 0]);
  const outposts = game ? Object.values(game.towns).filter(isOutpost) : [];
  return {
    id: town.id, boss: bossName(town), bossKind: nextBoss(town), outpost: isOutpost(town), tabs: game ? tabs(game, town) : {}, dots: game ? dots(game, town) : { towns: {} }, won: !!town.won, towns: game ? Object.keys(game.towns).length : 1,
    outpostWon: outposts.some(o => o.won), can: kind => towerIn(town, kind),
    t: town.t, towers: town.towers || [], flags: town.flags || {}, phase: ws.phase, wave: town.wave, vault: town.vault,
    autoHold: !!ws.autoHold, // this town lost while away and holds its waves (src/core/defense.js, fall)
    // it lost a boss wave and Keep trying the boss could take the next try (src/core/automation.js)
    crowded: normalTowers(town) >= crowdOf(town), // a new tower here now costs more (src/core/defense.js, crowdFactor)
    towerCount: normalTowers(town),
    // a raider out of its entrance, for the raider card's explainer: one with an effect on it when there is one
    foeOut: (() => {
      const B = town.def && town.def.board, hide = B ? laneHides(B) : [0];
      const out = (ws.foes || []).filter(f => f.hp > 0 && f.s > hide[f.lane || 0] + 1.5);
      if (!out.length) return null;
      const fx = out.find(f => foeStatus(town, f).effects.length);
      return { id: (fx || out[0]).id, fx: !!fx };
    })(),
    // an airship out of its cloud bank (part 2b), for the airship's explainer: the one nearest the middle of its lane,
    // over the middle of the town (the one just out of the clouds sits under the side buttons on a phone, and one by the
    // vault at the board's edge, where the map cannot slide it clear of the goods strip in landscape), or null
    airOut: (() => {
      const B = town.def && town.def.board, hide = B ? laneHides(B) : [0];
      const out = (ws.foes || []).filter(x => x.hp > 0 && FOES[x.kind] && FOES[x.kind].air && x.s > hide[x.lane || 0] + 1.5);
      const half = out.length ? lanesOf(town)[laneIndex(B, 'sky')].length / 2 : 0, mid = s => Math.abs(s - half);
      return out.length ? out.reduce((a, b) => (mid(b.s) < mid(a.s) ? b : a)).id : null;
    })(),
    // a Jammer out of its entrance (Radium Springs part 2b), for its explainer: the one that jammed a tower if any, else
    // the first one out
    jamOut: (() => {
      const B = town.def && town.def.board, hide = B ? laneHides(B) : [0];
      const out = (ws.foes || []).filter(x => x.hp > 0 && FOES[x.kind] && FOES[x.kind].jam && x.s > hide[x.lane || 0] + 1.5);
      return out.length ? out[0].id : null;
    })(),
    jammed: town.towers.some(t => jamLeft(t) > 0), // a tower is jammed now
    pad: padUsed(), // a controller was used on this device (src/ui/gamepad.js)
    padAt: padAt(), // the pad, plot or Airfield under its box, or null
    // a building whose workers are out on the road (Call to arms), for the workers' card explainer
    workerOut: town.arms && town.arms.t > 1 ? (militia(town)[0] || {}).id || null : null,
    // a boss on the road, with its bar showing, for the boss bar's explainer
    bossUp: (ws.foes || []).some(f => FOES[f.kind] && FOES[f.kind].boss && f.hp > 0) && (typeof document === 'undefined' || !!(document.getElementById('bossBar') && !document.getElementById('bossBar').hidden)),
    airBuilt: !!game && airBuilt(game), // the Airfield stands (its freight card)
    // an Airfield upgrade the purse can start (the airfield, part 3: its card)
    airUp: !!game && UP_ORDER.some(id => upBlock(game, id) === null),
    autoResearch: !!game && autoOpen(game, 'research'), // the University stands: Auto-research is open in every town (owner, 2026-11-20)
    bossLost: !!game && lostBoss(town) && autoOpen(game, 'retry') && !autoOf(game, town).retry,
    // another town (not a won outpost) with towers keeps fighting out of sight
    awayFighting: !!game && Object.values(game.towns).some(o => o !== town && !o.won && (o.towers || []).length && o.waves && !o.waves.hold),
    breaches: town.breaches || 0, made: town.made || {}, bestWave: town.bestWave || 0, anyLevel: top[1], topBuilding: top[0],
    unlocked: id => unlocked(town, id), level: id => town.level(id),
    back: game ? game.back : null, // the place the back button goes to
    next: game ? nextTowns(game).map(n => n.id) : [], // towns in sight but not founded (src/core/empire.js)
    // the Map button shows (the same test play.js shows it by), so a card names it only once it is there
    map: game ? mapOpen(game) : false,
    capitalSight: !!game && !!capitalNext(game), capitalOpen: !!game && capitalOpen(game), // src/core/capital.js
    // the contract kinds the Capital has opened (rush, big; clarity fix 3b part 3a)
    contractKinds: (game && capitalOpen(game) && game.shared.capital.opened) || {},
    // the Capital can found an institution or buy an upgrade (src/core/tree.js)
    treeReady: !!game && capitalOpen(game) && !!game.shared.tree && (game.shared.purse.coins >= foundCost(game) || (game.shared.capital.influence >= nodePrice(game, 0) &&game.shared.tree.founded.length > 0)),
    // the Stock Exchange can be built, and once it stands (Market depth part 3a, src/core/stocks.js)
    stocksSight: !!game && !!game.shared.tree && stocksSight(game) && !founded(game, 'stocks'), stocksOpen: !!game && !!game.shared.stocks && !!game.shared.tree && stocksOpen(game),
    shareNews: !!game && !!newsNow(game), // news on a town's shares now (part 3b)
    convention: !!game && !!game.shared.legacy && conventionOffered(game), // the Convention can be called (M7 part 2a)
    legacy: (game && game.shared.legacy && game.shared.legacy.held) || 0, // Legacy held, after a call
    legacyPick: game && game.shared.legacy ? legacyToPick(game) : 0, // Legacy pairs waiting for a pick (M7 part 2b)
    pioneer: game ? pioneerHeld(game) : 0, // deeds the old game's save gave this game (M7, Old-save bonus)
    badges: game ? badgeCount(game) : 0, // badges earned (M7, Juice and extras part 5)
    badgeFirst: game ? firstBadgeLine(game) : '', // the first one's line ("You beat the bandit wagon")
    badgeDones: game ? badgeDones(game) : [], // what each one says, in the order they came
    lawsCall: !!game && lawsCall(game), // a pair of laws is open with no pick yet (M7, the top layer part 1)
    starved: Object.keys(town.starved || {}).find(id => town.level(id) > 0 && town.starved[id] === true) || null,
    // the first empty pad that is not a mortar pit, null when every one holds a tower
    freePad: (() => { const B = town.def && town.def.board, used = new Set((town.towers || []).map(x => x.spot)), i = B ? B.spots.findIndex((_, k) => !used.has(k) && !isPitSpot(B, k)) : -1; return i >= 0 ? i : null; })(),
    firstPit: (() => { const B = town.def && town.def.board, i = B ? B.spots.findIndex((_, k) => isPitSpot(B, k)) : -1; return i >= 0 ? i : null; })(), // the first mortar pit (board.pits), null where there is none
    // a building whose good the town is holding back for towers right now
    keptPlot: Object.keys(town.buildings).find(id => town.level(id) > 0 && town.def && town.def.board && town.def.board.plots[id] && BUILDINGS[id] && ((town.keep || {})[BUILDINGS[id].makes] || 0) > 0 && (town.goods[BUILDINGS[id].makes] || 0) >= town.keep[BUILDINGS[id].makes] - 1e-6 && town.sell[BUILDINGS[id].makes] !== false) || null,
    // a building on the board that can get a foreman, while the town has none yet
    foremanPlot: Object.keys(town.foremen || {}).length ? null : Object.keys(town.buildings).find(id => town.level(id) >= 10 && town.def && town.def.board && town.def.board.plots[id]) || null,
    offered: !!(game && game.shared.charter && charterOffered(game)), toPick: game && game.shared.charter ? perksToPick(game) : 0,
    drew: Object.keys(town.flags || {}).some(k => k.startsWith('drew:')), // the town has drawn goods from an outpost
    record: town.record || 0, oldGround: town.wave <= (town.record || 0) && (town.record || 0) > 0,
    // a tower of each kind on the board: kind -> spot (the first one built)
    kinds: Object.fromEntries([...(town.towers || [])].reverse().map(t => [t.kind, t.spot])),
    // a boom or bust on now (src/core/market.js), and whether its good has a chip on this town's goods strip
    boom: game && game.shared.market ? game.shared.market.boom || null : null,
    ordersOpen: !!game && !!ordersOf(game, town), // this town has an order board (src/core/orders.js)
    boomChip: (() => { const b = game && game.shared.market && game.shared.market.boom; if (!b || typeof document === 'undefined') return false; const n = document.querySelector('#goodsStrip [data-good="' + b.good + '"]'); return !!n && n.offsetParent !== null; })(),
    stockOpen: typeof document !== 'undefined' && !!document.getElementById('stockTowers') && !!document.getElementById('stockTowers').offsetParent, // the Goods sheet shows its Keep for towers · Normal / Lots switch
    towerAtLevel: L => { const t = (town.towers || []).find(x => x.level === L); return t ? t.spot : null; },
    // a tower one level from its second fork, by kind (each kind's card names its own two sides)
    forkReady: (() => { const t = (town.towers || []).find(x => x.kind === 'still' && forkNext(x)); return t ? t.spot : null; })(),
    forkCannon: (() => { const t = (town.towers || []).find(x => x.kind === 'cannon' && forkNext(x)); return t ? t.spot : null; })(),
    forkCrossbow: (() => { const t = (town.towers || []).find(x => x.kind === 'crossbow' && forkNext(x)); return t ? t.spot : null; })(),
    forkFrost: (() => { const t = (town.towers || []).find(x => x.kind === 'frost' && forkNext(x)); return t ? t.spot : null; })(),
    forkMortar: (() => { const t = (town.towers || []).find(x => x.kind === 'mortar' && forkNext(x)); return t ? t.spot : null; })(),
    forkTesla: (() => { const t = (town.towers || []).find(x => x.kind === 'tesla' && forkNext(x)); return t ? t.spot : null; })(),
  };
}

/* locate(target) gives a screen point { x, y } for a 3D target, or null. */
// a pixel speaker, with sound waves while it reads
const SPEAKER = '<svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M2 6h3v4H2zM5 5h2v6H5zM7 3h2v10H7z"/><path class="wave" fill="currentColor" d="M11 6h1v4h-1zM13 4h1v8h-1z"/></svg>';
export function startCoach({ game, town, root, locate = () => null, pause = () => {}, onSeen = () => {}, onGo = () => {}, off = false, speech = null, readAuto = () => false, spaced = true }) {
  const seen = game.shared.seen || (game.shared.seen = {});
  let cur = null, wait = 1.2, acc = 0;
  // a spotlit raider whose tip is about its reach (the Jammer) is selected on the board while its card is open, so its
  // reach circle shows round it (clarity fix 8bd item 3: the tip said "close to it" and nothing showed how close)
  let ringed = null;
  const ring = tg => { const k = tg && tg.reach && tg.foe != null ? tg.foe : null; if (k === ringed) return; ringed = k; if (locate.show) locate.show(k != null ? { foe: k, tip: true } : null); }; // tip: the box marks it, no gold ring (Marks theme 2)
  const layer = el('div', 'coach'); layer.hidden = true; layer.id = 'coach';
  const hole = el('div', 'hole'), card = el('div', 'coachcard'), title = el('b'), text = el('p'), ok = el('button', 'btn primary', 'Got it');
  const go = el('button', 'btn primary', ''), btns = el('div', 'coachbtns'), head = el('div', 'coachhead'), speak = el('button', 'btn speak');
  ok.id = 'coachOk'; go.id = 'coachGo'; go.hidden = true; speak.id = 'coachSpeak'; speak.type = 'button'; speak.innerHTML = SPEAKER;
  head.append(title, speak); btns.append(ok, go); card.append(head, text, btns); layer.append(hole, card); root.append(layer);
  const words = () => sayable(title.textContent, text.textContent);
  const paintSpeak = () => {
    const can = !!speech && speech.available(), on = can && speech.speaking();
    speak.hidden = !can; speak.setAttribute('aria-pressed', String(on)); speak.classList.toggle('on', on);
    speak.setAttribute('aria-label', on ? 'Stop reading' : 'Read aloud'); speak.title = on ? 'Stop reading' : 'Read aloud';
  };
  const offSpeech = speech ? speech.onChange(paintSpeak) : () => {};
  paintSpeak();
  speak.addEventListener('click', () => { if (!speech) return; if (speech.speaking()) speech.stop(); else speech.speak(words()); paintSpeak(); });
  const hush = () => { if (speech && speech.speaking()) speech.stop(); };
  ok.addEventListener('click', () => api.dismiss());
  go.addEventListener('click', () => { const to = cur && cur.e.go; api.dismiss(); if (to) onGo(to); });

  // a two-word name (Cold Snap, Frost Lens, Iron Ridge) never breaks across two lines (review of 2026.11.24-2)
  const keepNames = s => String(s).replace(/\b([A-Z][a-z]+) (?=[A-Z][a-z]+\b)/g, '$1' + String.fromCharCode(160));
  const words2 = () => {
    if (!cur) return; const pad = padNow(); title.textContent = forInput(cur.title, pad);
    const s = keepNames(forInput(cur.text, pad));
    // a card that names a controller's keys (keys: [...]) draws each as a key in the A hint's look, so the card reads as
    // a legend of the pad (Controller hints part 2 item 2: the lines alone read two ways after three wordings); the
    // text stays the same, so the voice reads it as before
    if (!cur.e.keys) { text.textContent = s; return; }
    const re = new RegExp('\\b(' + cur.e.keys.map(k => k.replace(/[-]/g, '[-]')).join('|') + ')\\b', 'g');
    text.textContent = ''; let at = 0;
    for (const m of s.matchAll(re)) { if (m.index > at) text.append(s.slice(at, m.index)); text.append(el('span', 'key', m[0])); at = m.index + m[0].length; }
    if (at < s.length) text.append(s.slice(at));
  };
  addEventListener('cginput', words2);
  function show(e) {
    // head: a title that names the thing on screen in this town (clarity fix 8i: "The boss bar" named a word no other screen used)
    const h = (e.say || e.head) ? helper(town, game) : null;
    // the words as the input in use reads them (Tap or Pick), set again when it changes (cginput)
    cur = { e, title: (e.head && e.head(h)) || e.title, text: (e.say && e.say(h)) || e.text }; words2(); layer.hidden = false; layer.dataset.id = e.id;
    text.classList.toggle('list', !!e.list); // a card of several controls: one a line (the controller's)
    go.hidden = !e.go; go.textContent = e.button || ''; ok.textContent = e.go ? 'Stay here' : 'Got it'; ok.classList.toggle('primary', !e.go);
    pause(true); place();
    hush(); paintSpeak();
    if (speech && speech.available() && readAuto()) speech.speak(words());
  }
  /* The part of the screen a spotlit pad can sit in: below the top bar (--hudtop on the play screen), above the card
     at the foot (or below it when the card sits at the top) and in from the sides. */
  function freeArea(p) {
    const ui = document.getElementById('play-ui'), top = ui ? parseFloat(getComputedStyle(ui).getPropertyValue('--hudtop')) || 0 : 0;
    const c = card.getBoundingClientRect(), m = 48;
    // a card left at the top from the last one is no floor; the goods strip at the foot is one (fresh-eyes read of
    // 2026.11.26-11: in landscape the airship's box lay under the strip, the card at the side)
    const gs = document.getElementById('goodsStrip'), gt = gs && !gs.hidden && gs.offsetParent !== null ? gs.getBoundingClientRect().top : innerHeight;
    const foot = Math.min(gt, c.height && c.top > innerHeight / 2 ? c.top : innerHeight);
    // a short wide screen has no room for the card under a spotlight, so the card goes to the side (place, side) and the
    // free part is the side of the screen the spotlight is already on, the card on the other (clarity fix 8l: in landscape
    // the vault mid-screen sent the card over the top bar, and the map could not slide the vault, at the board's edge,
    // to the left)
    const cw = card.offsetWidth + 32, right = p && p.x > innerWidth / 2;
    if (innerWidth > innerHeight && innerHeight - card.offsetHeight - 32 < Math.max(top, 0) + 2 * m + 96 && innerWidth - cw > 2 * m + 96) return { l: right ? cw + m : m, r: right ? innerWidth - m : innerWidth - cw - m, t: Math.max(top, 0) + m, b: Math.max(Math.max(top, 0) + 2 * m + 1, Math.min(innerHeight, gt) - m) };
    return { l: m, r: innerWidth - m, t: Math.max(top, 0) + m, b: Math.max(Math.max(top, 0) + 2 * m + 1, foot - m) };
  }
  function place() {
    const h = helper(town, game), target = cur.e.at ? cur.e.at(h) : null;
    ring(target);
    let r = null;
    // shown by its boxes, not offsetParent, which a fixed element (the controller's box) never has
    if (target && target.el) { const n = document.querySelector(target.el); if (n && n.getClientRects().length) { const b = n.getBoundingClientRect(); r = { x: b.left - 6, y: b.top - 6, w: b.width + 12, h: b.height + 12 }; } }
    else if (target) {
      const p = locate(target);
      // a pad or building under the top bar, the card or the screen's edge: the map slides it into the free part
      // once per card, so the box lies on it and never on a button (clarity fix 10, review 10: the Mortar card's box
      // lay on Hold waves). Not after the player moves the map.
      if (p && !cur.slid && locate.bring) {
        cur.slid = true;
        const f = freeArea(p);
        // a reach circle round the target (the Jammer's tip) counts too: in landscape it ran under the goods strip while its
        // Jammer sat inside the free part (Marks theme 2, 8bh item 4); its box on screen, the margin given back
        const c = target.reach && locate.circle ? locate.circle(target) : null, g = 40;
        const outC = !!c && (c.l < f.l - g || c.r > f.r + g || c.t < f.t - g || c.b > f.b + g);
        // with a circle, the circle's middle goes to the free part's middle (the raider's point stands above the circle's
        // middle on screen, and centering the point left the circle's foot on the strip in landscape)
        const ox = c ? p.x - (c.l + c.r) / 2 : 0, oy = c ? p.y - (c.t + c.b) / 2 : 0;
        if (outC || p.x < f.l || p.x > f.r || p.y < f.t || p.y > f.b) locate.bring(target, (f.l + f.r) / 2 + ox, (f.t + f.b) / 2 + oy);
      }
      // workers by the road get a smaller box, so it lies on them and not on the building behind them (clarity fix 8b)
      // and nudged a little away from that building's point on screen (seen red: a 96 px box held the building's roof)
      const half = target.worker !== undefined ? 22 : 48;
      // the Airfield is long: its box is its runway and hangar as the camera sees them (fresh-eyes read of 2026.11.28-3)
      const air = target.air && locate.airBox ? locate.airBox() : null;
      let cx = p ? p.x : 0, cy = p ? p.y : 0;
      if (p && target.worker !== undefined) { const hp = locate({ plot: target.worker }); if (hp) { const dx = p.x - hp.x, dy = p.y - hp.y, d = Math.hypot(dx, dy) || 1; cx += dx / d * 6; cy += dy / d * 6; } }
      if (p) r = air ? { x: air.x - 6, y: air.y - 6, w: air.w + 12, h: air.h + 12 } : { x: cx - half, y: cy - half, w: 2 * half, h: 2 * half };
      // the controller's box: the spotlight is the box's own square as drawn, a few px out (Controller hints part 2
      // item 4: set round the building's roof point it sat half a box above the box)
      const pb = target.pad ? padBox() : null;
      if (pb) r = { x: pb.x - pb.s / 2 - 6, y: pb.y - pb.s / 2 - 6, w: pb.s + 12, h: pb.s + 12 };
      // the box keeps to the room between the top bar and the goods strip: on a short landscape screen that room is
      // smaller than the box, and the map cannot slide past the board's edge, so the box dipped over the counts
      // (clarity fix 8u: the airship card at 860 by 400 in a real Mesa game)
      if (r) {
        const gs = document.getElementById('goodsStrip'), gt = gs && !gs.hidden && gs.offsetParent !== null ? gs.getBoundingClientRect().top - 4 : innerHeight;
        if (r.y + r.h > gt && gt - r.y >= 28) r.h = gt - r.y;
      }
    }
    hole.hidden = !r;
    if (r) Object.assign(hole.style, { left: Math.round(r.x) + 'px', top: Math.round(r.y) + 'px', width: Math.round(r.w) + 'px', height: Math.round(r.h) + 'px' });
    // the card sits at the foot of the screen unless it would cover the spotlight; at the top
    // it covers the top bar (review of 2026.11.23-10: the workers card lay over the boss bar and the goal, with its
    // spotlight in the middle of the screen)
    // at the foot it sits above the goods strip where the two would meet, so the counts stay in view (owner rule: you
    // can always see what you have; clarity fix 8b: the Dry Creek welcome lay over the strip while the goal asked for
    // 4 more stone)
    const st = document.getElementById('goodsStrip'), sr = st && !st.hidden ? st.getBoundingClientRect() : null;
    const lift = sr && sr.height ? Math.max(0, Math.round(innerHeight - sr.top + 6 - 16)) : 0;
    const low = r && r.y + r.h > innerHeight - card.offsetHeight - 32 - lift;
    // on a wide screen it moves to the side away from the spotlight instead, so it covers neither the spotlight nor
    // the top bar (review of 2026.11.24-2: on a short landscape screen the tip card covered "Dry" of Dry Creek)
    // (judged at the card's own width, never the wider one fit() gives it below, so the side never flips back and forth)
    const w = Math.min(card.offsetWidth, 380) + 32, mid = r ? r.x + r.w / 2 : 0, left = mid > innerWidth / 2;
    const side = low && innerWidth > innerHeight && (left ? r.x >= w : r.x + r.w <= innerWidth - w);
    card.classList.toggle('top', !!low && !side);
    { const b = low && !side ? '' : lift ? 'calc(max(16px, env(safe-area-inset-bottom)) + ' + lift + 'px)' : ''; if (card.style.bottom !== b) card.style.bottom = b; }
    card.classList.toggle('left', !!side && left);
    card.classList.toggle('right', !!side && !left);
    fit(side ? { left, room: left ? r.x - 32 : innerWidth - r.x - r.w - 32, foot: sr && sr.height ? sr.top - 6 : innerHeight - 16 } : null);
  }
  /* A card beside the spotlight on a short wide screen stands under that side's column (the goal strip on the left, the
     side buttons on the right), so it widens into the room beside the spotlight, a step at a time, until its words take
     few enough lines to fit under the column (clarity fix 8aw: the Jammer's card covered the Goal box in landscape).
     Measured once per card, side and screen size, never every frame. */
  function fit(s) {
    const key = s ? [cur.e.id, s.left, Math.round(s.room), innerWidth, innerHeight].join() : '';
    if (key === cur.fitKey) return;
    cur.fitKey = key; card.style.width = '';
    if (!s) return;
    const ui = document.getElementById('play-ui'), cs = ui ? getComputedStyle(ui) : null;
    const col = cs ? parseFloat(cs.getPropertyValue(s.left ? '--hudtopl' : '--cardtop')) || 0 : 0;
    const roomH = s.foot - col, base = card.offsetWidth, most = Math.min(560, Math.floor(s.room));
    for (let wd = base + 40; card.offsetHeight > roomH && wd <= most; wd += 40) card.style.width = wd + 'px';
    if (card.offsetHeight > roomH && most > base && card.style.width !== most + 'px') card.style.width = most + 'px';
  }
  const api = {
    get current() { return cur ? cur.e.id : null; },
    frame(dt) {
      if (off) return;
      if (cur) { place(); return; }
      if ((wait -= dt) > 0 || (acc += dt) < .25) return;
      acc = 0;
      // spaced in the first minutes, and a card about what to do now before a tip (src/core/cards.js; clarity fix 7)
      const h = helper(town, game), next = cardDue(EXPLAINERS, h, seen, playTime(game), spaced ? game.cardAt ?? null : null);
      if (next) { game.cardAt = playTime(game); show(next); }
    },
    dismiss() {
      if (!cur) return;
      hush(); seen[cur.e.id] = true; cur = null; layer.hidden = true; pause(false); wait = 1.2; ring(null); onSeen();
    },
    /* Mark every card seen (for players who know the game, and for tools). */
    skipAll() { for (const e of EXPLAINERS) seen[e.id] = true; api.dismiss(); },
    /* Take the cards down without marking the open one seen (switching towns); it shows again later. */
    destroy() { off = true; hush(); offSpeech(); removeEventListener('cginput', words2); if (cur) { cur = null; pause(false); } ring(null); layer.remove(); },
    /* What the open card spotlights ({ plot }, { spot }, { el }...), or null (for the tools). */
    target: () => (cur && cur.e.at ? cur.e.at(helper(town, game)) : null),
    /* Turn the cards on or off for a run started with ?coach=off (for the tools: the Ridge shots open one card). */
    wake(on = true) { off = !on; },
    /* True while the cards are off (for the tools, which put it back as they found it). */
    get asleep() { return off; },
    /* What the speaker button reads for the open card (for the tools). */
    words: () => (cur ? words() : null),
  };
  return api;
}
