/* The empire map's screen (GDD.md, Empire map), over the 3D map (src/render/empire-view.js): the coins, Pause and a
   button back to the town in play; a badge under every site (its wave, its vault, what it earns, a pulsing dot when it
   needs you); and the card a tapped site opens, with Play to fly in. Words follow the writing rule in PLAN.md. */
import { windowRates } from '../core/explain.js';
import { TOWNS } from '../data/towns/index.js';
import { GOODS } from '../data/goods.js';
import { BUILDINGS, aName } from '../data/buildings.js';
import { siteInfo, siteState, lockedRules, mapRoutes, makesOf, needsYou, outpostFeeds, capitalCall } from '../core/map.js';
import { stateWord, stateMark, stateNeeds, stateBar, stateLines, markEl, setMark, planeMark, setPlanes, LOCKED_WORD } from './state.js';
import { foundTown, foundRule } from '../core/empire.js';
import { fmt, fmtLive, splitLive, vaultCount, rateShort, HITS_LEFT } from './format.js';
import { heart } from './heart.js';
import { lostLine, lostToast, retryLine, retryStat } from './lost.js';
import { capitalOpen, capitalOf, foundCapital } from '../core/capital.js';
import { CAPITAL_DEF, CAPITAL_ABOUT } from '../data/capital.js';
import { capitalPanel, contractDone, contractMissed, influenceWords, newsToast, lawOpenToast } from './capital.js';
import { treeCalls, influence, nodeCost, founded as instFounded } from '../core/tree.js';
import { charterAsk } from '../core/goals.js';
import { retryState } from '../core/automation.js';
import { atWall } from '../core/defense.js';
import { cardFoot } from './cardfoot.js';
import { patrolHere, patrolLine } from './air.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const setText = (n, s) => { if (n.textContent !== s) n.textContent = s; };
const nameOf = id => id === 'capital' ? 'Capital' : TOWNS[id].name; // as its label says it (review of 2026.11.20-10)
const shortOf = id => id === 'capital' ? 'Capital' : TOWNS[id].short || TOWNS[id].name;
/* A won outpost out of play sends its goods to the town in play and earns next to nothing itself (review 2026-11-18:
   Dry Creek's label read +0/s once won). */
const sendsOnly = info => !!(info.won && !info.inPlay && info.income < .1);
/* A won outpost's label line starts with its vault or its coins, with no wave word (clarity fix 8ai). */
export const wonLabel = info => !!(info && info.won);
/* A place's card says what it is, before and after it opens, so the word outpost is known wherever it shows
   (review of 2026.11.19-6: "Outposts" on the Capital meant nothing next to open outposts that never said it). */
const whatIs = id => (TOWNS[id].kind === 'outpost' ? 'An outpost that makes ' : 'Makes '); // a town: its name is the heading (review of 2026.11.20-3: "A town that makes")
/* Each label's words for what it earns: its share of the top bar's total, so the labels add up to it (review of
   2026.11.19-6). infos: { id: siteInfo }. A won outpost that only sends goods says so and takes no share. */
export function badgeRates(total, infos) {
  const ids = Object.keys(infos).filter(id => infos[id]);
  const sp = splitLive(total, ids.map(id => (sendsOnly(infos[id]) ? 0 : infos[id].income))), out = {}, nums = {};
  ids.forEach((id, i) => {
    const v = sp.rows[i]; nums[id] = v || '0';
    // a share under the top bar's last step has no rate on its label, and its card says it in words: the label's "+9/min"
    // beside every other label's "/s" was flagged after "under 1/s" was (clarity fix 8ab), so it is dropped, not reworded
    out[id] = v ? (sp.under[i] ? '' : rateShort(v)) : sendsOnly(infos[id]) ? 'Sends goods' : '+0/s';
  });
  return { words: out, nums, total: '+' + sp.total + '/s' };
}
/* A town card's Coins row: the words its label shows (clarity fix 8f, one number one way). */
export const coinsStat = (rates, id) => rateShort(rates.nums[id] || '0');
/* The card's Coins: as its label writes it, in the label's form when the label has none too ("+11/min"). Theme 3a
   (2026-12-03): the words form of clarity fix 8ab put "49 a minute" on an outpost's card beside "+350/s" on every
   other card, one stat in two forms. */
export const coinsCard = (rates, id) => coinsStat(rates, id);
/* A town's vault on its map card: Full, or the hits left as its Vault sheet counts them (review of 2026.11.20-3:
   "20 / 20 hits" read as a score). */
/* The vault's or stockpile's stat on a map card and in its sheet: one name for one stat (clarity fix 8d: "Stockpile can
   take" wrapped and the Gulch's card said "Vault can take"). */
export const CAN_TAKE = 'Can take';
// the count alone, since its label is Hits left (clarity fix 8m: "Hits left · 16 hits" said hits twice)
export const vaultHits = t => { const v = t.vault || { hp: 0, max: 0 }; return String(Math.max(0, Math.ceil(v.hp))); }; // beside "Vault can take" (review of 2026.11.20-4: "Vault Full" never said what a vault is)
/* Under Hits left on a card after a loss: Full, or the most it can take in the Vault sheet's words (fix 3h item 4). */
export const vaultSub = t => { const v = t.vault || { hp: 0, max: 0 }, max = Math.max(1, Math.floor(v.max || 0)); return Math.ceil(v.hp - 1e-9) >= max ? 'Full' : CAN_TAKE + ' ' + max; };
/* The card states after a loss: held (lost) or Auto playing back up to try again. */
export const lossAlert = a => a === 'lost' || a === 'retry' || a === 'retrying';
/* "a, b and c" */
const list = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];
const goodsLower = gs => list(gs.map(g => GOODS[g].name.toLowerCase()));
// a wave's number stays on its word's line, as the goal strip keeps it (`keepNames` in play.js): the map card broke
// "Back to wave / 18." (Polish list 5 item 1, kept for 1.0 by Polish judgment part 1)
const NB = String.fromCharCode(160);
export const keepWaves = s => s.replace(/(wave|Wave) (?=[0-9])/g, '$1' + NB);
/* A town card's line for an outpost that tops it up (outpostFeeds). */
// It names the town (fresh-eyes read of 2026.11.27-9: "this town" read as the outpost), and only goods the outpost makes
// now. With none yet, it names the building there that would make the first (fix 3c item 1); one line either way, so
// the card keeps its height (rule 18).
export const feedLine = (f, id) => f.goods.length
  ? shortOf(f.from) + ' sends ' + goodsLower(f.goods) + ' when ' + shortOf(id) + ' runs low.'
  : shortOf(f.from) + ' sends ' + goodsLower([f.later[0].good]) + ' once you build the ' + BUILDINGS[f.later[0].plot].name + ' in ' + shortOf(f.from) + '.';
/* A town card's trade in two lines at most: what it sends and where, then what it gets and from where, the outposts that
   top it up among them (Words theme 2 part 2c: a line a route and a line an outpost, each saying "when Copper Gulch runs
   low", read as a rule book). An outpost that makes none of its goods for this town yet keeps its own line, which names
   the building to build there. Groups are joined with a comma before the last "and", since a group can hold an "and". */
export function tradeLines(game, id) {
  const join = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ', and ' + xs[xs.length - 1];
  const feeds = outpostFeeds(game, id), fed = new Set(feeds.map(f => f.from)), out = [], inn = [], later = [];
  for (const l of mapRoutes(game)) {
    if (l.from === id) out.push(goodsLower(l.goods) + ' to ' + shortOf(l.to));
    if (l.to === id && !fed.has(l.from)) inn.push(goodsLower(l.goods) + ' from ' + shortOf(l.from));
  }
  // a good the town makes itself comes as "more" (the fresh-eyes read of part 2c: "Makes ... copper ore" above "Gets copper
  // ore from Dry Creek" read as a mistake, once the outpost's "when Copper Gulch runs low" was gone)
  const own = new Set(makesOf(id)), name = g => GOODS[g].name.toLowerCase();
  const fedWords = gs => { const mine = gs.filter(g => own.has(g)); return list([...gs.filter(g => !own.has(g)).map(name), ...(mine.length ? ['more ' + list(mine.map(name))] : [])]); };
  for (const f of feeds) if (f.goods.length) inn.push(fedWords(f.goods) + ' from ' + shortOf(f.from)); else later.push(feedLine(f, id));
  return [out.length && 'Sends ' + join(out) + '.', inn.length && 'Gets ' + join(inn) + '.', ...later].filter(Boolean);
}
/* What a place makes, in the same words on its card before and after it opens: its top goods, or every good it makes. */
export const makesWords = id => TOWNS[id].makesText || goodsLower(makesOf(id));

/* A rule a town not open yet has, in words; the badge gets the short form. */
function ruleText(game, r, short = false) {
  if (r.kind === 'wave') return (short ? 'Opens at wave ' : 'Beat wave ') + r.wave + ' in ' + shortOf(r.town);
  if (r.kind === 'coins') return fmt(r.coins) + ' coins';
  if (r.kind === 'deeds') return short ? 'Needs ' + r.deeds + ' deeds' : r.deeds + ' deeds';
  if (r.kind === 'nodes') return short ? 'Needs the ' + r.name : r.name + ' upgrades';
  if (r.kind === 'with') return short ? 'Needs ' + shortOf(r.town) : 'It opens when you start ' + nameOf(r.town) + '.';
  if (r.kind === 'win') return short ? 'Win ' + shortOf(r.town) : 'It opens when you win ' + nameOf(r.town) + '.';
  return short ? 'Coming later' : 'The Capital will be built here.';
}

/* A locked town's deeds line, under its deeds row while short: the town whose charter the strip asks for
   (charterAsk, the strip's own charter step), so the card and the strip name one town (clarity fix 8ao: Radium's "22
   deeds" said nothing of a charter in Thunder Mesa while What's new said to sign one). */
export function deedsLine(game, id) {
  const f = id === 'capital' ? CAPITAL_DEF.found : foundRule(game, id), p = f ? charterAsk(game, { f, name: nameOf(id) }) : null;
  if (!p) return 'Tap Perks in a town to sign a charter. That town starts over at wave 1 and you get deeds.'; // says what a charter does (review of 2026.11.20-14)
  const nm = TOWNS[p.town.id].name; // the button's own name, and the town that starts over named (fresh-eyes read of 2026.12.01-3: "sign its charter" and "It starts over")
  return 'Tap Perks in ' + nm + ', then tap Sign the charter. ' + nm + ' starts over at wave 1 and you get deeds.';
}
/* A Capital building's upgrades row says where that building stands and, once it is built, what the next upgrade
   takes, inside the row (clarity fix 8ao: "University upgrades 2 / 4" never said the Capital, and "Next upgrade 239 /
   25 Influence" in a row of its own read as one more thing the town needs). next: { have, need } or null.
   The cost shows only while the Influence is short, in red beside the row's red count (clarity fix 8av item 4: a green
   "239 / 25 Influence" beside a red "2 / 4" read as the game contradicting itself; the third flag on this line, so by the
   twice-flagged rule the paid-for cost leaves the row, and the Capital's own label and card say what to buy). */
export function nodesRow(game, r) {
  const nc = !r.done && capitalOpen(game) && instFounded(game, r.inst) ? nodeCost(game, r.inst) : null;
  const short = nc !== null && influence(game) + 1e-9 < nc;
  return { where: 'In the Capital', next: short ? { have: Math.floor(influence(game)), need: nc, ok: false } : null };
}
/* The Start button of a place that can be founded, there from the first look (clarity fix 8ao: a card with only Close
   never said a Start button comes). One state, one source, lockedRules' ready: until then a small gray Start (short)
   sits in the card's head beside Close, where "Not open yet" was, so the card is no taller than before (a pinned gray
   bar made the phone's card 60 px taller, and the map's view moved up and hid every other label in falls-sight); once
   ready, the big Start pinned at the card's foot, as before. */
export const foundButton = (id, ready) => ({ text: id === 'capital' ? 'Build the Capital' : 'Start ' + TOWNS[id].name, short: id === 'capital' ? 'Build' : 'Start', on: !!ready });

/* Badges as { x (center), y (bottom), w, h }: the lowest keeps its place (or `first`, the open card's site, so its
   label stays over its own town), and each one after it that would cover a badge already placed moves the least it can:
   lifted until its bottom sits 2 px over that badge's top, or slid sideways beside it (at most 60% of its width, so it
   stays over its town, review of 2026.11.19-11: labels round the Capital covered the towns), or below as a last resort.
   `bar` is the top bar's boxes as [{ l, r, b }] (left, right, bottom): a badge whose town is under one of them sits just
   below it, and no badge moves under one. `W` is the screen width a slid badge stays inside. Changes x and y in place;
   returns them. */
/* The room between two labels: wide enough that a label's red dot never sits on the next one (review of 2026.11.20-5). */
export const BADGE_GAP = 8;
/* The top bar's boxes as places a label may not take, with the gap the lift keeps under them: without it the placer put
   Tar Seep's label 5 px under the bar, the lift moved it down 3 px into Mesa's label's gap and on 70 px more, and it hid
   (2026.11.30-5, half of smoke's landscape map runs). One source for the placer, the trial and the lift. */
export const barAvoid = (bar, gap = BADGE_GAP) => bar.map(q => ({ l: q.l, t: 0, r: q.r, b: q.b + gap }));
export function liftBadges(rs, bar = [], gap = 2, { W = Infinity, first = null } = {}) {
  const done = [];
  const topAt = (x, w) => Math.max(gap, ...bar.filter(q => q.l < x + w / 2 && q.r > x - w / 2).map(q => q.b + gap));
  const hit = (r, x, y) => done.find(o => Math.abs(x - o.x) < (r.w + o.w) / 2 + gap && y > o.y - o.h - gap && y - r.h < o.y + gap); // side by side keeps the same room as above and below (review of 2026.11.20-12: labels touching round the Capital)
  const settle = (r, x, y, up) => {
    for (let o, n = 0; (o = hit(r, x, y)) && n < 20; n++) y = up ? o.y - o.h - gap : o.y + r.h + gap;
    return y;
  };
  for (const r of rs) r.y = Math.max(r.y, topAt(r.x, r.w) + r.h); // never under the top bar's boxes
  const order = rs.slice().sort((a, b) => (b === first) - (a === first) || b.y - a.y);
  for (const r of order) {
    // how far the lift moved it off its spot, beside the top bar's push (a quiet label moved far hides, clarity fix 8ad)
    r.shift = 0;
    if (hit(r, r.x, r.y)) {
      const tries = [], x0 = r.x, y0 = r.y;
      const up = settle(r, x0, y0, true);
      if (up - r.h >= topAt(x0, r.w)) tries.push({ x: x0, y: up, cost: y0 - up });
      for (const o of done) for (const side of [-1, 1]) {
        const x = o.x + side * ((r.w + o.w) / 2 + gap);
        if (Math.abs(x - x0) > r.w * .6 || x - r.w / 2 < 4 || x + r.w / 2 > W - 4 || y0 - r.h < topAt(x, r.w) || hit(r, x, y0)) continue;
        tries.push({ x, y: y0, cost: Math.abs(x - x0) * 1.2 }); // a slide costs a little more than a lift of the same size
      }
      if (!tries.length) tries.push({ x: x0, y: settle(r, x0, y0, false), cost: 0 });
      const best = tries.reduce((p, q) => (q.cost < p.cost ? q : p));
      r.shift = Math.hypot(best.x - x0, best.y - y0);
      r.x = best.x; r.y = best.y;
    }
    done.push(r);
  }
  return rs;
}

/* Boxes are { l, t, r, b } in screen pixels. */
const area = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
const clip = (q, W, H) => ({ l: Math.max(0, q.l), t: Math.max(0, q.t), r: Math.min(W, q.r), b: Math.min(H, q.b) });
/* The gap in pixels between two boxes (0 when they touch or overlap). */
export const gapTo = (a, b) => Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));
/* The gap in pixels between a box and a convex outline ([[x, y]] in turn): 0 when they touch or overlap. */
const ptGap = (x, y, a) => Math.hypot(Math.max(0, a.l - x, x - a.r), Math.max(0, a.t - y, y - a.b));
const segPt = (x, y, p, q) => {
  const dx = q[0] - p[0], dy = q[1] - p[1], n = dx * dx + dy * dy, k = n > 0 ? Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / n)) : 0;
  return Math.hypot(x - p[0] - k * dx, y - p[1] - k * dy);
};
// whether a segment crosses a box (Liang-Barsky)
const segHits = (p, q, a) => {
  let t0 = 0, t1 = 1;
  const dx = q[0] - p[0], dy = q[1] - p[1];
  for (const [pp, qq] of [[-dx, p[0] - a.l], [dx, a.r - p[0]], [-dy, p[1] - a.t], [dy, a.b - p[1]]]) {
    if (pp === 0) { if (qq < 0) return false; continue; }
    const t = qq / pp;
    if (pp < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
};
const inPoly = (x, y, poly) => {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], c = (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
    if (c !== 0) { if (s && Math.sign(c) !== s) return false; s = Math.sign(c); }
  }
  return true;
};
export function polyGap(a, poly, box = null) {
  // apart from the box that holds the outline, the label can neither cross it nor lie in it (their tests cost)
  const apart = !!box && gapTo(a, box) > 0;
  if (!poly || poly.length < 3) return poly && poly.length ? Math.min(...poly.map(p => ptGap(p[0], p[1], a))) : Infinity;
  if (!apart && inPoly(a.l, a.t, poly)) return 0;
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    if (!apart && segHits(p, q, a)) return 0;
    d = Math.min(d, ptGap(p[0], p[1], a), segPt(a.l, a.t, p, q), segPt(a.r, a.t, p, q), segPt(a.l, a.b, p, q), segPt(a.r, a.b, p, q));
  }
  return d;
}
/* The gap between a label and a place as the eye sees it: to the place's outline on screen when it has one (a board
   turned on the ring fills only part of its box), else to its box (clarity fix 8au). */
export const placeGap = (me, q) => (q.hull && q.hull.length > 2 ? polyGap(me, q.hull, q) : gapTo(me, q));
/* The area of a box that lies on a convex outline (the outline clipped to the box, Sutherland-Hodgman). */
export function polyArea(a, poly) {
  let p = poly;
  const cut = (inside, at) => {
    const out = [];
    for (let i = 0; i < p.length; i++) {
      const u = p[i], v = p[(i + 1) % p.length], iu = inside(u), iv = inside(v);
      if (iu) out.push(u);
      if (iu !== iv) out.push(at(u, v));
    }
    p = out;
  };
  const X = k => (u, v) => [k, u[1] + (v[1] - u[1]) * (k - u[0]) / (v[0] - u[0])], Y = k => (u, v) => [u[0] + (v[0] - u[0]) * (k - u[1]) / (v[1] - u[1]), k];
  cut(u => u[0] >= a.l, X(a.l)); if (p.length) cut(u => u[0] <= a.r, X(a.r));
  if (p.length) cut(u => u[1] >= a.t, Y(a.t)); if (p.length) cut(u => u[1] <= a.b, Y(a.b));
  let s = 0;
  for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; s += u[0] * v[1] - v[0] * u[1]; }
  return Math.abs(s) / 2;
}
/* How much of a label lies on a place: on its outline when it has one, else on its box. */
export const placeArea = (me, q, c = q) => (q.hull && q.hull.length > 2 ? polyArea(me, q.hull) : area(me, c));
/* Whether a label reads as another place's name: nearer that place's outline than its own, or, lying on both, more of it
   on the other (clarity fix 8au; fresh-eyes read: Thunder Mesa's full label on the Gulch's road loop and its own corner,
   glowrock-map-desk, a tie of two gaps of 0). own: the label's own place's box, or null. */
export function nearerOther(me, own, q) {
  // a place's box holds its outline, so the gap to the box is never more than the gap to the outline: a box farther off
  // than the label's own outline settles it without the outline's sums (the map's script part, 8 ms to 26 ms without)
  const o = own ? placeGap(me, own) : Infinity;
  if (gapTo(me, q) > o) return false;
  const g = placeGap(me, q);
  return g < o || (g === 0 && o === 0 && placeArea(me, q) > placeArea(me, own));
}
/* A label reads best over its town's far side, as all of them did before (review of 2026.11.21-6: Copper Gulch was
   clearer at its top); the other sides cost a little more, so they win only when the far side is covered. */
const SIDE_COST = { far: 0, above: 0, aboveleft: 100, aboveright: 100, below: 300, belowleft: 400, belowright: 400, left: 250, right: 250 };
/* The share (0-1) of a site's box on screen that a label covers. */
export function coverShare(label, box, W = Infinity, H = Infinity) {
  const c = clip(box, W, H), A = Math.max(0, c.r - c.l) * Math.max(0, c.b - c.t);
  return A > 0 ? area(label, c) / A : 0;
}
/* The share (0-1) of a place that a label covers, by the place's outline when it has one (as smoke's cover() measures, rule
   123), else by its box. The outline's area is kept per outline array, the only thing it is worked out from. */
const hullAreas = new WeakMap();
const hullArea = h => {
  let a = hullAreas.get(h);
  if (a === undefined) { a = 0; for (let i = 0; i < h.length; i++) { const u = h[i], v = h[(i + 1) % h.length]; a += u[0] * v[1] - v[0] * u[1]; } a = Math.abs(a) / 2; hullAreas.set(h, a); }
  return a;
};
export function placeShare(label, q) {
  if (!(area(label, q) > 0)) return 0;
  if (!(q.hull && q.hull.length > 2)) return coverShare(label, q);
  const A = hullArea(q.hull);
  return A > 0 ? polyArea(label, q.hull) / A : 0;
}
/* Whether a label lies on the open place more than at a corner of its box (OPEN_EDGE of the box). Any touch at all hid
   the Capital's label beside the open Silver Falls for 1% of the Falls' box (clarity fix 8ah, falls-map in landscape);
   the trial and the real labels both judge by this one rule. */
export const OPEN_EDGE = .04;
export const onOpenEdge = (label, box) => coverShare(label, box) > OPEN_EDGE;
/* The share (0-1) of a place's box on the screen and not under the open card or the top bar's boxes (cover: a box, a
   list of boxes that do not overlap each other, or null; a top bar box with no top starts at the screen's top).
   Theme 3b (2026-12-04): a place under the top bar's buttons counted as in view, so its label was owed and pushed below
   the bar onto the next place, where it hid (Glowrock under the Map and back buttons with the Capital's card open,
   radium-capital-phone, 16% of it in sight). */
export function inView(box, W, H, cover = null) {
  const A = Math.max(0, box.r - box.l) * Math.max(0, box.b - box.t);
  if (!(A > 0)) return 0;
  const on = clip(box, W, H), covers = !cover ? [] : Array.isArray(cover) ? cover : [cover];
  const under = covers.reduce((s, c) => s + area(on, { t: 0, ...c }), 0);
  return Math.max(0, area(box, { l: 0, t: 0, r: W, b: H }) - under) / A;
}
/* A badge (x center, y bottom, w, h) as a box. */
export const badgeBox = r => ({ l: r.x - r.w / 2, t: r.y - r.h, r: r.x + r.w / 2, b: r.y });
/* Where each label sits beside its town, so it covers as little of the towns as it can (two fresh-eyes reviews of
   2026.11.21-5: on a phone the labels covered the Capital, the falls and most of Iron Ridge). Each label tries above
   and below its own town's box (straight or slid a little) and its old place over the town's far side, and takes the one that covers
   the least town, never a town's middle or the Capital's dome, never a label already placed, the top bar or the open
   card, and near its town. The open card's label goes first, then the nearer towns (lower on screen). A label keeps its
   last side unless another is clearly better, so labels do not flip as the map moves.
   rs: [{ id, x, y, w, h }] (x, y: its old place); boxes: { id: { l, t, r, b, x, y } } (x, y: the middle); last: { id:
   side }, updated. Sets x, y and side on each label and returns rs. */
/* How much a label on the Capital's side of its town costs at most: on the ring the middle is where every spoke meets,
   so labels there piled up and read as the Capital's (the ring, part 1c, 2026-11-24). Sideways or outward costs
   nothing. */
export const INWARD_COST = 1400;
/* What a label spot costs when it lies in another label's gap at all: the lift moves one of the two from there. */
export const TOUCH_COST = 3000;
/* The share (-1 to 1) of a label's way from its town's middle that points at the hub (the Capital on screen): over .5
   the label sits on the Capital's side of its town. */
export function inwardness(label, mid, hub) {
  const ux = label.x - mid.x, uy = label.y - mid.y, vx = hub.x - mid.x, vy = hub.y - mid.y, n = Math.hypot(ux, uy) * Math.hypot(vx, vy);
  return n > 1e-6 ? (ux * vx + uy * vy) / n : 0;
}
export function spotBadges(rs, boxes, { W = 400, H = 800, gap = BADGE_GAP, avoid = [], first = null, last = {}, passes = 3, hub = null, bar = [], open = null, pin = {} } = {}) {
  const on = Object.values(boxes).filter(Boolean).map(q => ({ q, c: clip(q, W, H) })), openBox = open ? boxes[open] : null;
  const order = rs.slice().sort((a, b) => (b === first) - (a === first) || b.y - a.y);
  // each label's places to try, worked out once from its old place and its town's box
  const spots = new Map(order.map(r => {
    const B = boxes[r.id], cx = B ? (B.l + B.r) / 2 : r.x, cy = B ? (B.t + B.b) / 2 : r.y - r.h / 2, tries = { far: [r.x, r.y] };
    if (B) {
      // above or below, straight or slid a quarter of the town's width: a label beside a town floated off it and read as
      // the next place's name (second review of 2026.11.21-6: Copper Gulch out on the land by Silver Falls)
      const T = B.t - 2, D = B.b + r.h + 2, k = (B.r - B.l) / 4;
      Object.assign(tries, { above: [cx, T], below: [cx, D], aboveleft: [cx - k, T], aboveright: [cx + k, T], belowleft: [cx - k, D], belowright: [cx + k, D] });
      // right beside it, its middle level with the town's: on the ring a town's own entrance runs out past it, so above
      // can cover its canyon (2026-11-24, the Gulch on a phone)
      Object.assign(tries, { left: [B.l - r.w / 2 - 2, cy + r.h / 2], right: [B.r + r.w / 2 + 2, cy + r.h / 2] });
    }
    return [r, { B, cx, cy, tries, ownGap: {} }];
  }));
  const pick = (r, others) => {
    const { B, cx, cy, tries, ownGap } = spots.get(r);
    let best = null;
    // a pinned label tries only its pinned side (trialLabels' search below)
    for (const [side, [x0, y0]] of Object.entries(tries)) {
      if (pin[r.id] && pin[r.id] !== side && tries[pin[r.id]]) continue;
      const x = Math.max(r.w / 2 + 4, Math.min(x0, W - r.w / 2 - 4));
      // judged where the lift will put it: a spot under the top bar (bar, as liftBadges takes it) moves down below it with
      // the lift's gap (2026.11.30-5: Tar Seep's left spot was free 5 px under the bar, and the push took it into Mesa's gap)
      const y = Math.max(r.h + 4, Math.min(y0, H - 4), ...bar.filter(q => q.l < x + r.w / 2 && q.r > x - r.w / 2).map(q => q.b + gap + r.h));
      const me = badgeBox({ x, y, w: r.w, h: r.h }), pad = { l: me.l - gap, t: me.t - gap, r: me.r + gap, b: me.b + gap };
      let cost = Math.hypot(x - cx, y - r.h / 2 - cy) * 4 + (SIDE_COST[side] || 0);
      // judged by each place's outline (clarity fix 8au): a board turned on the ring leaves its box's corners empty, so the
      // box called every spot round the ring near some place, and the cost told the spots apart no more
      // a side's spot is the same on every pass of one placing, so its gap to its own place is worked out once
      const own = B ? (ownGap[side] ??= placeGap(me, B)) : 0;
      for (const { q, c } of on) {
        // the outline's overlap only where the box on screen overlaps at all (its sums cost)
        if (area(me, c) > 0) cost += placeArea(me, q, c) * (q === B ? 1.5 : 1);
        if (q.x > me.l - 6 && q.x < me.r + 6 && q.y > me.t - 6 && q.y < me.b + 6) cost += 2e4; // a town's middle, the dome
        // the open place past a corner of its box, where a label hides, costs as much as a middle (clarity fix 8al: the
        // Gulch's label below it on the open Radium Springs, cheap here and trouble in the trial, so it hid in radium-map)
        if (q === openBox && q !== B && onOpenEdge(me, q)) cost += 2e4;
        // a label nearer another place than its own reads as that place's name (review of 2026.11.21-6: Silver Falls
        // over the Gulch's loop, the Capital inside Iron Ridge's ring, Copper Gulch on Dry Creek)
        if (q !== B && gapTo(me, q) < own + 14) { const d = placeGap(me, q); if (d < own + 14) cost += 4000 + (own + 14 - d) * 150; }
      }
      // outside the ring: a label on the Capital's side of its town costs more, the more it points at the Capital
      if (hub && B && r.id !== 'capital') cost += Math.max(0, inwardness({ x, y: y - r.h / 2 }, B, hub)) * INWARD_COST;
      // a spot in another label's gap costs what the lift will do there, move one of them a label's height or more, not just
      // the few pixels of the gap (2026.11.30-5: Sandy Bend above its place left Tar Seep's label only spots 3 px from
      // Mesa's or Sandy Bend's, the lift pushed it 70 px down onto the Falls, and it hid on half of smoke's landscape runs)
      let touch = false;
      for (const o of others) { const a = area(pad, badgeBox(o)); if (a > 0) { cost += TOUCH_COST + a * 40; touch = true; } }
      for (const a of avoid) cost += area(me, a) * 40;
      // a label keeps its last side while that spot is free; one in another label's gap gets no pull to stay, or two labels
      // that took touching sides early (Sandy Bend above, Tar Seep left of its place) held each other there for good
      if (last[r.id] === side && !touch) cost = cost * .8 - 600;
      if (!best || cost < best.cost) best = { cost, x, y, side };
    }
    r.x = best.x; r.y = best.y; r.side = best.side;
  };
  // first in order, each against those already placed; then a few passes where each label picks again against all the
  // others, so a label placed early moves aside when it boxed in one placed later (review of 2026.11.21-6: the Capital's
  // label took the spot over Copper Gulch, which then went below onto Dry Creek)
  const done = [];
  for (const r of order) { pick(r, done); done.push(r); }
  for (let p = 0; p < passes; p++) for (const r of order) pick(r, order.filter(o => o !== r));
  for (const r of order) last[r.id] = r.side;
  return rs;
}

/* Whether a label placed at full size in a trial (spotBadges) lands on trouble: another label (with the gap between),
   another place's middle or a fifth of another place, or a box to avoid (the top bar, the open card). r and the others
   are { id, x, y, w, h }; boxes: { id: { l, t, r, b, x, y } }. open: the place whose card is open, whose box no other
   label may touch at all (the real labels hide there, so the trial judges by the same rule). */
export function trialClash(r, all, boxes, avoid = [], gap = BADGE_GAP, open = null) {
  const me = badgeBox(r), pad = { l: me.l - gap, t: me.t - gap, r: me.r + gap, b: me.b + gap };
  for (const o of all) if (o !== r && area(pad, badgeBox(o)) > 0) return true;
  // at home (no card open), over a third of its own place, smoke's line (clarity fix 8au: placed by outline, the Capital's
  // label lay on 39% of the Capital in landscape with nothing in the trial to say so)
  // Only at home: with a card open on a phone, five louder places can share the strip above the card, and a label kept off
  // its own place cost a fighting town its only spot (clarity fix 8az item 2: Tar Seep's label off Tar Seep in mesa-map,
  // phone, and Silver Falls had no label), so there a label on its own place still says what that place is doing
  if (!open && boxes[r.id] && placeShare(me, boxes[r.id]) > 1 / 3) return true;
  for (const [id, q] of Object.entries(boxes)) {
    if (!q || id === r.id) continue;
    // a fifth of another place by its outline, as smoke measures (clarity fix 8av2: Iron Ridge's full label lay on 29-40% of
    // Silver Falls' box and none of its board, every side, so a fighting Ridge showed its name alone at a desktop)
    if ((q.x > me.l && q.x < me.r && q.y > me.t && q.y < me.b) || placeShare(me, q) > .2 || (id === open && onOpenEdge(me, q))) return true;
    // nearer another place's outline than its own: it reads as that place's name (clarity fix 8au). Only by an outline:
    // a box's corner is often empty ground, and touching the open place's corner is allowed (8ah)
    if (q.hull && nearerOther(me, boxes[r.id], q)) return true;
  }
  return avoid.some(a => area(me, a) > 0);
}
/* How much a label has to say, so a louder one keeps its full size before a quieter one (clarity fix 8ad: Silver Falls
   showed "Fighting" alone while Pine Hollow, a won outpost waiting for its next raid, kept its full label beside it).
   3 needs you, 2 fighting or ready to build, 1 a countdown or a contract, 0 a won outpost between raids or a locked place.
   s: the place's state (siteState), or null for the Capital and locked places. */
export function labelRank({ s = null, needs = false, ready = false, locked = false } = {}) {
  if (needs) return 3;
  if (locked) return 0;
  if (ready) return 2;
  if (!s) return 1;
  if (s.won) return s.state === 'fight' ? 1 : 0;
  return s.state === 'fight' ? 2 : 1;
}
/* Which crowded labels show their name alone. One label at a time gives way: of the labels that land on trouble at
   full size, the quietest (labelRank), and before it any quieter crowded label beside one of them, so a fighting town
   never shrinks while a quiet outpost next to it keeps its full label. The rest are placed again after each, since a
   smaller label can free the room the others needed.
   cand: the crowded indexes; ranks[i]; ys[i]: each town's height on screen; near(i, j): two labels' towns are close;
   shrink(i): makes label i small in the trial; clash(): places the trial and returns the indexes on trouble.
   Returns a Set of the indexes that show their name alone. */
export function pickSmall(cand, ranks, ys, near, shrink, clash, grow = null) {
  const out = new Set(), rank = i => ranks[i] || 0;
  const giveWay = () => {
    for (let k = 0; k <= cand.length; k++) {
      const hit = clash().filter(i => cand.includes(i) && !out.has(i));
      if (!hit.length) break;
      const low = Math.min(...hit.map(rank));
      const quiet = cand.filter(i => !out.has(i) && rank(i) < low && hit.some(j => near(i, j)));
      const pool = quiet.length ? quiet : hit.filter(i => rank(i) === low);
      // the quietest first, then the farther town (higher on screen), as the lift lets the nearer one keep its place
      const i = pool.reduce((a, b) => (rank(b) < rank(a) || (rank(b) === rank(a) && ys[b] < ys[a]) ? b : a));
      out.add(i); shrink(i);
    }
  };
  giveWay();
  // a label that gave way and freed nothing gets its full size back: the loudest and nearest first, kept full when no
  // full label lands on trouble with it (8ad: the Capital and Sandy Bend shrank for Silver Falls, which still had no room)
  if (grow && out.size) {
    const back = [...out].sort((a, b) => rank(b) - rank(a) || ys[b] - ys[a]);
    for (const i of back) {
      out.delete(i); grow(i);
      if (clash().some(j => cand.includes(j) && !out.has(j))) { out.add(i); shrink(i); }
    }
    // the trial placed again at the final sizes, and judged there: the placer keeps each label's last side, so this
    // placing can differ from the one each grow was judged by, and a full label landed on trouble no one judged (clarity
    // fix 8al: the Gulch's full label on the open Radium Springs in radium-map, landscape)
    giveWay();
  }
  return out;
}
/* The full-size trial (clarity fixes 8c, 8ad, 8al): which labels show their name alone, and where each label goes at its
   final size, judged where the lift puts it and by the open card's rule. Pure, so a test replays a map captured from a
   shot (`CG.mapui.trial().input`).
   rs: [{ id, x, y, full: [w, h], small: [w, h], rank }]; cand: the indexes that may give way; first: the open place's
   index or -1; open: its id; sides: the trial's last sides (updated); keep: a Set of ids already worked out to be small
   (places them without the search). Returns { small: Set of ids, trial, judged } (judged: the trial after the lift). */
/* How many times the trial places the labels again at most, waiting for their sides to settle. */
export const SETTLE = 5;
export function trialLabels(rs, cand, { boxes, W, H, avoid = [], bar = [], hub = null, first = -1, open = null, sides = {}, keep = null, pins = null, room = false }) {
  const trial = rs.map(r => ({ id: r.id, x: r.x, y: r.y, w: r.full[0], h: r.full[1] }));
  // the sides it starts from, for a second search from no pins (at its end)
  const sides0 = keep ? null : { ...sides };
  let pin = { ...(pins || {}) };
  const pts = rs.map(r => ({ x: r.x, y: r.y, w: r.full[0], h: r.full[1] }));
  let judged = trial;
  const clash = () => {
    // placed again until no label changes side: the placer keeps each label's last side, so one placing is not where the
    // next frame lands, and the search judged a layout no frame drew (clarity fix 8al: the Gulch clear in the search and
    // on trouble, so hidden, in every frame after it, radium-map and radium-sight in landscape)
    // Each placing starts from the towns' own points, as every frame does: the placer tries a label's current spot as its
    // far side, so a trial that kept the last placing's spots judged places no frame could reach (8al, the same shots)
    for (let n = 0; n < SETTLE; n++) {
      const was = trial.map(r => sides[r.id]);
      trial.forEach((r, i) => { r.x = rs[i].x; r.y = rs[i].y; });
      spotBadges(trial, boxes, { W, H, gap: BADGE_GAP, avoid, first: first >= 0 ? trial[first] : null, last: sides, hub, bar, open, pin });
      if (trial.every((r, i) => r.side === was[i])) break;
    }
    judged = trial.map(r => ({ ...r }));
    liftBadges(judged, bar, BADGE_GAP, { W, first: first >= 0 ? judged[first] : null });
    return judged.map((r, i) => i).filter(i => trialClash(judged[i], judged, boxes, avoid, BADGE_GAP, open));
  };
  const shrink = i => { trial[i].w = rs[i].small[0]; trial[i].h = rs[i].small[1]; };
  if (keep) {
    rs.forEach((r, i) => { if (keep.has(r.id)) shrink(i); });
    clash();
    return { small: keep, pins: pin, trial, judged };
  }
  // a quieter label gives way to a louder one when their towns are close, or when its label lies in the louder place's
  // room, within a full label's height of it (clarity fix 8al: the Mesa's and the Capital's labels took the Gulch's spots
  // above and below it in radium-sight, landscape, and the Gulch, which needs you, had none)
  const inRoom = (i, j) => { const q = boxes[rs[j].id]; return !!q && gapTo(badgeBox(judged[i]), clip(q, W, H)) < rs[j].full[1]; };
  const got = pickSmall(cand, rs.map(r => r.rank), rs.map(r => r.y), (i, j) => closeBadges(pts[i], pts[j]) || inRoom(i, j), shrink, clash,
    i => { trial[i].w = rs[i].full[0]; trial[i].h = rs[i].full[1]; });
  // A louder label that gave way (fighting or needs you) is tried at full size pinned to each of its sides before it keeps
  // its name alone: pickSmall judges a label only where the placer first puts it, and the side search below looks only at
  // full labels (clarity fix 8av2: a fighting Silver Falls showed its name alone at a desktop beside two quiet outposts'
  // full labels, and fit whole over its far side). The loudest first, then the nearer town.
  // It may add no trouble to any full label, the open place's too (that one is never a candidate, and a first try let a
  // grown Thunder Mesa push the open Tar Seep's label onto trouble in tarseep-map, phone).
  {
    const trouble = () => clash().filter(j => !got.has(j)).reduce((a, j) => a + 10 ** rs[j].rank, 0);
    for (const i of [...got].filter(i => rs[i].rank >= 2).sort((a, b) => rs[b].rank - rs[a].rank || rs[b].y - rs[a].y)) {
      const was = pin, id = rs[i].id, before = trouble();
      got.delete(i); trial[i].w = rs[i].full[0]; trial[i].h = rs[i].full[1];
      const ok = () => trouble() <= before;
      let fits = ok();
      for (const side of PIN_SIDES) { if (fits) break; pin = { ...was, [id]: side }; fits = ok(); }
      if (!fits) { pin = was; got.add(i); shrink(i); }
    }
  }
  // A label that is fighting or needs you and still lands on trouble: the placer takes each label's cheapest side in turn,
  // so a label placed first can take the only spot of a louder one beside it. Each label in its room (and the label
  // itself) is tried pinned to each of its other sides, and a pin stays when it leaves less trouble, louder trouble
  // counting more (clarity fix 8al: the Mesa's label on the Gulch's only spot in radium-map, landscape, the Gulch hidden)
  const score = bad => bad.reduce((a, i) => a + 10 ** rs[i].rank, 0);
  let bad = clash(), now = score(bad);
  // the last search's pins are where this one starts (the sweep below took 4 ms of the 5 in radium-map, four times a
  // second), and they go as soon as they stop helping: placed without them, the labels are no worse off
  if (Object.keys(pin).length) {
    for (const id of Object.keys(pin)) {
      const was = pin; pin = { ...pin }; delete pin[id];
      const sc = score(clash());
      if (sc <= now) now = sc; else pin = was;
    }
    bad = clash(); now = score(bad);
  }
  for (let round = 0; round < 2; round++) {
    const loud = bad.filter(i => cand.includes(i) && rs[i].rank >= 2);
    if (!loud.length) break;
    let best = null;
    // the first pin that leaves no loud label on trouble ends the search: it runs four times a second, and a full sweep
    // took 10 ms on a desktop (40 on a phone slowed 4 times) in radium-map
    const clear = 100;
    search: for (const i of loud) for (let j = 0; j < rs.length; j++) {
      if (j === first || (j !== i && !inRoom(j, i)) || pin[rs[j].id]) continue;
      const at = judged[j].side;
      for (const side of PIN_SIDES) {
        if (side === at) continue;
        const was = pin; pin = { ...pin, [rs[j].id]: side };
        const sc = score(clash());
        if (sc < now && (!best || sc < best.sc)) best = { sc, pin };
        pin = was;
        if (best && best.sc < clear) break search;
      }
    }
    // nothing better: placed again with the pins it keeps, since the trial still holds the last pin it tried (clarity fix
    // 8au: the real labels took that layout, and Silver Falls hid in radium-map-land while the search judged it clear)
    if (!best) { bad = clash(); now = score(bad); break; }
    pin = best.pin; bad = clash(); now = score(bad);
  }
  // A full label the pin search left on trouble gives way after all, the quietest first, then the farther town, as in
  // pickSmall: the search moves labels after pickSmall judged them, and nothing shrank one it moved onto trouble (the map
  // shots' near check: from the pins of the frames before, the Capital's full "Ready to build" lay between Iron Ridge and
  // Silver Falls in falls-map-phone, 3 runs of 4, while from others it showed its name alone, clear)
  const late = [];
  for (let k = 0; k < cand.length; k++) {
    const hit = bad.filter(i => cand.includes(i) && !got.has(i));
    if (!hit.length) break;
    const low = Math.min(...hit.map(i => rs[i].rank));
    const i = hit.filter(i => rs[i].rank === low).reduce((a, b) => (rs[b].y < rs[a].y ? b : a));
    got.add(i); shrink(i); late.push(i); bad = clash(); now = score(bad);
  }
  // and a label that gave way for it earlier gets its full size back where that adds no trouble, the loudest first (the
  // same shot: with the Capital's label its name alone, the Gulch, which needs you, kept its name alone from one start
  // and its full label from the other)
  if (late.length) for (const i of [...got].filter(i => !late.includes(i)).sort((a, b) => rs[b].rank - rs[a].rank || rs[b].y - rs[a].y)) {
    got.delete(i); trial[i].w = rs[i].full[0]; trial[i].h = rs[i].full[1];
    const b2 = clash();
    if (b2.some(j => cand.includes(j) && !got.has(j)) || score(b2) > now) { got.add(i); shrink(i); bad = clash(); } else { bad = b2; now = score(bad); }
  }
  // A label that is fighting or needs you and still has no spot, even with its name alone: a full label in its room shows
  // its name and state alone too, louder or not, where that clears it, so both still say what their places are doing
  // (theme 3b part 2: with the Mesa's card a line taller on a phone, Tar Seep's full label held the only spot right of a
  // fighting Silver Falls, and the Falls had no label). Its own sides are tried with each, the nearer town first.
  // Only as a last resort (room, trialStep's last phase): in a search halfway it shrank labels a later search had room
  // for (falls-map-phone settled with three names alone where the Capital's alone was enough)
  for (let k = 0; room && k < 2; k++) {
    const i = bad.find(x => cand.includes(x) && rs[x].rank >= 2 && got.has(x));
    if (i === undefined) break;
    const room = rs.map((r, j) => j).filter(j => j !== i && j !== first && cand.includes(j) && !got.has(j) && (inRoom(j, i) || closeBadges(pts[i], pts[j])))
      .sort((a, b) => Math.hypot(pts[a].x - pts[i].x, pts[a].y - pts[i].y) - Math.hypot(pts[b].x - pts[i].x, pts[b].y - pts[i].y));
    let best = null;
    const was = pin;
    room: for (const j of room) {
      got.add(j); shrink(j);
      for (const side of [null, ...PIN_SIDES]) {
        pin = side ? { ...was, [rs[i].id]: side } : was;
        const sc = score(clash());
        if (sc < now && (!best || sc < best.sc)) best = { sc, pin, j };
        if (best && !clash().some(x => cand.includes(x) && rs[x].rank >= 2)) { got.delete(j); break room; }
      }
      got.delete(j); trial[j].w = rs[j].full[0]; trial[j].h = rs[j].full[1];
    }
    if (room.length && best) for (const j of room) if (j !== best.j) { trial[j].w = rs[j].full[0]; trial[j].h = rs[j].full[1]; }
    pin = was;
    if (!best) { bad = clash(); now = score(bad); break; }
    got.add(best.j); shrink(best.j); pin = best.pin; bad = clash(); now = score(bad);
  }
  const out ={ small: new Set([...got].map(i => rs[i].id)), pins: pin, trial, judged };
  // A search that started from the last search's pins and still leaves a label that is fighting or needs you on trouble
  // searches once more from no pins and from the sides it started from, and the better one stays: which labels give way
  // is decided under those pins, and a pin the last state needed can keep a louder label from any room (clarity fix 8au:
  // with the Gulch's label pinned left, the Gulch and the Mesa kept full labels and Silver Falls hid in radium-map-land,
  // two of four runs; from no pins both show their names alone and the Falls keeps its full label)
  if (pins && Object.keys(pins).length && bad.some(i => cand.includes(i) && rs[i].rank >= 2)) {
    const was = { ...sides }, set = o => { for (const k of Object.keys(sides)) delete sides[k]; Object.assign(sides, o); };
    set(sides0);
    const fresh = trialLabels(rs, cand, { boxes, W, H, avoid, bar, hub, first, open, sides, pins: null, room });
    const after = fresh.judged.map((r, i) => i).filter(i => trialClash(fresh.judged[i], fresh.judged, boxes, avoid, BADGE_GAP, open));
    if (score(after) < now) return fresh;
    set(was);
    clash();
  }
  return out;
}
/* The label search as the map runs it: a function of its input alone (the placer box of 2026.12.03). Three times a
   search's own history decided what the screen drew (8al, 8au, the near check): each search started from the last
   one's pins and sides, kept across a change of state, so the same map gave other labels after other maps before it
   (falls-map-phone shrank the Gulch, Iron Ridge and Sandy Bend from no pins, and the Capital alone from the pins of the
   frames before). Now any change of input starts from no pins and no sides, and the search runs again from its own
   result until that result repeats: the labels shown are where the input alone settles.
   st: { key, pins, sides, n, seen, done } kept by the caller ({} at first); rs and o as trialLabels takes them (the
   caller rounds the points first, so the key and the search see the same numbers). Returns trialLabels' result. */
export const SETTLE_SEARCHES = 12;
export function trialKey(rs, cand, o) {
  return JSON.stringify([rs.map(r => [r.id, r.rank, r.full, r.small, r.x, r.y]), cand, o.W, o.H, o.open, o.first, o.avoid, o.bar, o.hub]);
}
/* A result's score, lower is better: each label on trouble counts 10 to the power of its rank, and each label that gave
   way a hundredth of that. loud: the labels that may give way, are fighting or need you, and lie on trouble. */
export function trialScore(rs, cand, o, res) {
  const bad = res.judged.map((r, i) => i).filter(i => trialClash(res.judged[i], res.judged, o.boxes, o.avoid, BADGE_GAP, o.open));
  const rank = Object.fromEntries(rs.map(r => [r.id, r.rank]));
  // a label nearer another place on screen than its own reads as that place's name (the shots' and smoke's near check):
  // trouble too, at its rank (2026.12.03-3: from no pins the locked Thunder Mesa's name lay nearer the Capital in smoke's
  // home map at phone size, where the old search's history had kept it off)
  const B = o.boxes || {}, on = q => q && q.r > 0 && q.l < o.W && q.b > 0 && q.t < o.H;
  const near = res.judged.map((r, i) => i).filter(i => !bad.includes(i) && B[rs[i].id] && Object.entries(B).some(([id, q]) => id !== rs[i].id && on(q) && nearerOther(badgeBox(res.judged[i]), B[rs[i].id], q)));
  return { loud: bad.filter(i => cand.includes(i) && rs[i].rank >= 2), bad, near, sc: [...bad, ...near].reduce((a, i) => a + 10 ** rs[i].rank, 0) + [...res.small].reduce((a, id) => a + 10 ** rank[id] / 100, 0) };
}
export function trialStep(st, rs, cand, o) {
  const key = trialKey(rs, cand, o);
  if (key !== st.key) Object.assign(st, { key, pins: null, sides: {}, n: 0, seen: [], done: false, tries: null, best: null, last: null, restarted: false });
  st.n++;
  // A settled result that leaves a loud label on trouble is a place the search got stuck from no pins: it starts again
  // with each such label pinned to each of its other sides, one start a frame, and the best start by trialScore (the
  // first on a tie) settles in its place if it beats the result (radium-map-land, 2026.12.03: from no pins the Mesa,
  // which is fighting, and the Capital lay on trouble and the Mesa hid; pinned to most other sides it had room)
  if (st.tries && st.tries.length) {
    const pins = st.tries.shift(), sides = {};
    const res = trialLabels(rs, cand, { ...o, sides, pins, keep: null });
    const sc = trialScore(rs, cand, o, res).sc;
    if (sc < st.best.sc) st.best = { sc, pins: res.pins, sides };
    if (!st.tries.length && st.best.sides) Object.assign(st, { pins: st.best.pins, sides: st.best.sides, seen: [] });
    // nothing beat it: one more search from its own pins, now with room (below)
    else if (!st.tries.length) st.seen = [];
    return st.last;
  }
  // once the restarts are over, a label that is fighting or needs you and still has no spot may take a full label's room
  // (trialLabels' room, theme 3b part 2)
  const res = trialLabels(rs, cand, { ...o, sides: st.sides, pins: st.pins, keep: null, room: st.restarted && !(st.tries && st.tries.length) });
  const sig = JSON.stringify(res.pins) + '|' + [...res.small].sort().join();
  st.done = st.seen.includes(sig) || st.n >= SETTLE_SEARCHES * 2;
  st.seen.push(sig); st.pins = res.pins; st.last = res;
  if (st.done && !st.restarted) {
    st.restarted = true;
    // the loud ones first, then any other label on trouble or nearer another place, louder first
    const { loud, bad, near, sc } = trialScore(rs, cand, o, res);
    const rest = [...bad, ...near].filter(i => !loud.includes(i)).sort((x, y) => rs[y].rank - rs[x].rank || x - y);
    st.tries = [...loud, ...rest].flatMap(i => PIN_SIDES.filter(s => s !== res.judged[i].side).map(s => ({ [rs[i].id]: s })));
    if (st.tries.length) { st.best = { sc }; st.done = false; }
  }
  return res;
}
/* Where trialStep settles for one input, as the map reaches it over its frames (for tests and probes). */
export function settleTrial(rs, cand, o, st = {}) {
  let res;
  do res = trialStep(st, rs, cand, o); while (!st.done);
  return { ...res, st };
}
/* The sides a label can be pinned to (spotBadges' tries). */
const PIN_SIDES = ['far', 'above', 'below', 'aboveleft', 'aboveright', 'belowleft', 'belowright', 'left', 'right'];
/* Whether a label (x center, y bottom, w, h) lies on its own place: over its middle or over a fifth of its box on screen. */
export function onOwn(r, box, W = Infinity, H = Infinity) {
  if (!box) return false;
  const me = badgeBox(r);
  return (box.x > me.l && box.x < me.r && box.y > me.t && box.y < me.b) || coverShare(me, box, W, H) > .2;
}
/* Which badges are crowded: those whose town sits within a full-size badge of another shown badge's town. They show only
   their name, so they cover less of the map. rs: [{ x, y, w, h, keep }] at full size (keep: the open card's place,
   never shrunk). Returns a Set of indexes. Decided from the towns' points, not from where the badges land, so a badge
   does not flip size as it moves. */
export const closeBadges = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < Math.max(a.h, b.h) * 1.5;
export function crowdedBadges(rs) {
  const out = new Set();
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
    const a = rs[i], b = rs[j];
    if (closeBadges(a, b)) { if (!a.keep) out.add(i); if (!b.keep) out.add(j); }
  }
  return out;
}

/* shell: { meter, play(id) (fly into a town), back() (fly into the town in play), toast(text) } */
export function mountMap(root, game, view, shell) {
  // a town that loses while the player is on the map holds its waves: say so here too (owner rule, 2026-11-17)
  // a tap on the toast opens the town's card, which says what happened (fix 3g item 2: an open card can cover its label),
  // and its words follow the card opened or closed while it shows
  const offLost = game.bus.on('breach', e => { if (e.held && !game.catching && game.towns[e.town] && shell.toast) shell.toast(lostToast(game.towns[e.town], false, game, true, openId), 6000, { onTap: () => openSite(e.town), words: () => lostToast(game.towns[e.town], false, game, true, openId) }); });
  const offDone = game.bus.on('contract:done', e => { if (!game.catching && shell.toast) shell.toast(contractDone(e), 5000); });
  const offMiss = game.bus.on('contract:miss', e => { if (!game.catching && shell.toast) shell.toast(contractMissed(e), 5000); });
  // news on a town's shares (Market depth part 3b)
  const offNews = game.bus.on('shares:news', e => { if (!game.catching && shell.toast) shell.toast(newsToast(e), 4000); });
  // a later pair of laws opens (M7, the top layer part 1)
  const offLaw = game.bus.on('laws:open', e => { const w = lawOpenToast(e, true); if (w && !game.catching && shell.toast) shell.toast(w, 5000); });
  const ui = el('section', 'play mapui'); ui.id = 'map-ui';
  const hud = el('header', 'hud');
  const title = el('div', 'townname', 'Map');
  const ctl = el('div', 'hudrow');
  const back = el('button', 'btn small backbtn', ''); back.id = 'mapBack';
  const pause = el('button', 'btn small', 'Pause'); pause.id = 'pauseBtn';
  ctl.append(back, pause);
  const left = el('div', 'hudleft'); left.append(title, ctl);
  const coins = el('div', 'coins'); coins.id = 'coins'; coins.setAttribute('role', 'button'); coins.tabIndex = 0;
  const coinNum = el('b'), inc = el('span', 'inc'); coins.append(el('span', 'coin'), coinNum, inc);
  // the Influence you hold, under the coins once the Capital stands, as every resource you spend is always on screen
  // (review of 2026.11.20-10: it showed only inside the Capital's card)
  const infl = el('div', 'infl'), inflNum = el('b'); infl.id = 'influence'; infl.append(el('span', null, 'Influence'), inflNum); infl.hidden = true;
  const right = el('div', 'hudright'); right.append(coins, infl);
  hud.append(left, right);
  const banner = el('div', 'pausedbanner', 'Paused'); banner.id = 'pausedBanner'; banner.hidden = true;
  const badges = el('div', 'tags'); badges.id = 'mapBadges';
  const card = el('div', 'card'); card.id = 'mapCard'; card.hidden = true;
  // the capitol's place on screen, for toasts to keep off (placeToast in src/ui/play.js); never takes a touch
  const keep = el('div', 'mapkeep'); keep.setAttribute('aria-hidden', 'true');
  ui.append(badges, hud, card, banner, keep);
  // more below the pinned Play: a shade above it, and the card stops at a row's edge (clarity fix 8ai)
  const foot = cardFoot(card, ':scope > .row:has(> #mapPlay, > #mapFound)');
  root.append(ui);

  back.addEventListener('click', () => shell.back());
  const paintPause = () => { const p = view.holds.has('player'); setText(pause, p ? 'Resume' : 'Pause'); pause.setAttribute('aria-pressed', String(p)); banner.hidden = !p; };
  pause.addEventListener('click', () => { view.pause('player', !view.holds.has('player')); paintPause(); });

  // a badge per site
  const badge = {};
  for (const s of view.sites) {
    const b = el('button', 'mapbadge'); b.dataset.site = s.id;
    const nm = el('b', '', shortOf(s.id)), won = markEl('smark mwon'), line = el('span', 'mline'), vault = el('span', 'mvault'), fill = el('span', 'vnum'), extra = el('span', 'minc');
    vault.append(el('span', '', '·'), heart(), fill); // the wave bar's heart and count, "♥ 12" (review of 2026.11.20-14; review of 2026.11.20-13: a bar with no word)
    // the waves' state on its own row: a mark, a word in a fixed cell and a thin bar (owner, 2026-11-20: "In map view it's
    // hard to see the status of the waves in each city"); a crowded label keeps the mark beside its name
    const st = el('span', 'mstate'), mark = markEl(), word = el('span', 'sword'), bar = el('i', 'sbar'), barFill = el('i');
    bar.append(barFill); st.append(mark, word);
    b.append(nm, line, st, bar); line.append(extra); // the wave and what it earns on one line: two lines tall, so a label covers less of the town above it (review of 2026.11.20-13: Iron Ridge's label over Pine Hollow)
    b.addEventListener('click', () => openSite(s.id));
    badges.append(b);
    // a won outpost's gold star before its name: the word Won beside Raid now was flagged twice, and with no word the
    // label read as a town under attack (clarity fix 8ai), so a picture says it
    setMark(won, 'star'); won.hidden = true; nm.prepend(won);
    // a plane after the name of the place the Airfield's planes patrol (clarity fix 8ag)
    const plane = planeMark(); plane.hidden = true; nm.append(plane);
    badge[s.id] = { plane, won, b, line, vault, fill, extra, wave: el('span'), st, mark, word, bar, barFill };
    badge[s.id].line.prepend(badge[s.id].wave, vault);
  }

  let openId = null, acc = 1, lastTap = { id: null, t: 0 }, cap = null;
  function openSite(id) {
    if (!id) { close(); return; }
    const now = performance.now();
    // a second tap on the same open town flies in
    if (lastTap.id === id && now - lastTap.t < 450 && game.towns[id]) { lastTap.id = null; shell.play(id); return; }
    lastTap = { id, t: now };
    // another place's card starts at its top, never at the last card's scroll (fix 3g's read: a tap on a loss toast over
    // the Capital's scrolled Laws card opened Thunder Mesa's card with its loss line above the fold)
    if (openId !== id) card.scrollTop = 0;
    openId = id; card.hidden = false; card.dataset.site = id; paintCard();
    view.select(id === 'income' ? null : id); acc = 1;
  }
  function close() { foot.reset(); cardBox = null; view.select(null); openId = null; cap = null; card.hidden = true; card.replaceChildren(); delete card.dataset.site; delete card.dataset.sig; }
  const head = (text, sub) => { const h = el('div', 'cardhead'), x = el('button', 'btn small', 'Close'); x.id = 'mapClose'; x.addEventListener('click', close); h.append(el('h2', '', text)); if (sub) h.append(el('span', 'lv', sub)); h.append(x); return h; };
  const stat = (label, value, cls = '') => { const r = el('div', 'stat static ' + cls); r.append(el('span', '', label), el('b', '', value)); return r; };
  function paintCard() {
    const id = openId;
    if (!id) return;
    if (id === 'capital' && capitalOpen(game)) { paintCapital(); return; }
    cap = null;
    const kids = [];
    if (id === 'income') {
      kids.push(head('Income', 'Coins a second'));
      const cm = coins1(), rows = Object.keys(game.towns).map(t => [t, cm.income[t] || 0]).sort((a, b) => b[1] - a[1]);
      const box = el('div', 'explain why'), sp = splitLive(cm.total, rows.map(r => r[1])); // rows add up as written
      for (const [i, [t]] of rows.entries()) { const r = el('div'); r.append(el('span', '', nameOf(t)), el('b', '', sp.rows[i] || '0')); box.append(r); }
      const tot = el('div', 'total'); tot.append(el('span', '', 'All your towns'), el('b', '', sp.total)); box.append(tot);
      kids.push(box);
    } else if (game.towns[id]) {
      const t = game.towns[id], info = siteInfo(game, id, coins1()), d = TOWNS[id];
      kids.push(head(d.name, '')); // no "Playing now": its label's yellow border marks it, and Play beside it read as a second answer (review of 2026.11.20-13)
      const store = d.store === 'stockpile' ? 'Stockpile' : 'Vault';
      const grid = el('div', 'statgrid');
      const ss = siteState(game, id);
      for (const line of stateLines(ss, { lost: info.alert === 'lost' || info.alert === 'retry' })) kids.push(el('p', 'note state', line)); // the waves now, in words, as its label shows them
      // a loss is the town's state: its line leads the card where the others say Fighting or Wave in (clarity fix 8c: at
      // the foot under the routes, a lost town's card read as one with no state)
      if (info.alert === 'lost') kids.push(el('p', (atWall(t) ? 'note' : 'warn') + ' state', keepWaves(retryState(game, t) === 'stuck' ? retryLine(game, t) : lostLine(t))));
      else if (info.alert === 'retry' || info.alert === 'retrying') { const rl = retryLine(game, t); if (rl) kids.push(el('p', 'uses state', rl)); }
      // raiders that got through while away lead the card too, under the waves' line: the label's red dot says only that
      // something is wrong (clarity fix 8ab: the dot beside "Wave in 0:20" with its cause at the card's foot)
      else if (info.alert === 'raided') kids.push(el('p', 'warn state', 'Raiders got through to the ' + store.toLowerCase() + ' here while you were away.'));
      // a low vault leads it too, as the red heart number above says (theme 3a: at the card's foot it sat far from the red 10)
      else if (info.alert === 'vault') kids.push(el('p', 'warn state', 'The ' + store.toLowerCase() + ' has less than half its hits left.'));
      const vs = stat(HITS_LEFT, vaultHits(t), info.alert === 'vault' ? 'low' : ''); vs.querySelector('b').prepend(heart(), ' '); // the wave bar's heart (review of 2026.11.20-15)
      // after a loss the count alone could not be checked against "was rebuilt" (fix 3h item 4: "Hits left 16" with no
      // most), so the box says Full under it, or the most it can take, as the Vault sheet's Can take row
      if (lossAlert(info.alert)) vs.append(el('small', 'sub', vaultSub(t)));
      grid.append(vs, sendsOnly(info) ? stat('Goods', 'Sent to ' + shortOf(game.active)) : stat('Coins', coinsCard(rates, id)));
      // a town playing back up to try a lost wave again: the wave and when, as a third box (retryStat, clarity fix 8av)
      { const rs = (info.alert === 'retry' || info.alert === 'retrying') && retryStat(game, t); if (rs) { const b = stat(rs.label, rs.value); b.id = 'mapRetry'; b.append(el('small', 'sub', rs.sub)); grid.append(b); } }
      // the vault in hits, as its sheet in the town counts them, and the coins as the label under the town writes them
      // (review of 2026.11.19-9: 100% here beside a sheet of hits, "under 1 a second" beside "under 1/s")
      kids.push(grid);
      kids.push(el('p', 'uses', whatIs(id) + makesWords(id) + '.')); // the same words as its card before it opened (review 2026-11-18)
      // its trade: one Sends line and one Gets line, an outpost that tops it up named among the Gets before any goods
      // have moved (outpostFeeds, clarity fix 8z; tradeLines, Words theme 2 part 2c)
      for (const line of tradeLines(game, id)) kids.push(el('p', 'uses', line));
      { const n = patrolHere(game, id); if (n) kids.push(el('p', 'uses airline', patrolLine(n))); }
      if (info.alert === 'lost' || info.alert === 'retry' || info.alert === 'retrying') { /* its line leads the card */ }
      else if (info.alert === 'raided') { /* its line leads the card */ }
      else if (info.alert === 'vault') { /* its line leads the card */ }
      else if (info.alert === 'short') {
        // a good shipped in from another town: say which building there to build or upgrade
        const g = info.needs, home = g && GOODS[g].town !== id && game.towns[GOODS[g].town], mk = home && home.def.buildings.find(b => BUILDINGS[b].makes === g);
        const wheel = g && GOODS[g].grid && TOWNS[id].buildings.find(b => BUILDINGS[b].makes === g); // the power grid: upgrade the Water Wheel there
        // and a good made in this same town names its maker here, unless that maker is short itself (theme 3b part 2's
        // fresh eyes: "needs more tires" under "Makes ... tires" read as a contradiction, with nothing to do)
        const here = g && !home && !wheel && TOWNS[id].buildings.find(b => BUILDINGS[b].makes === g && b !== info.short && !(game.towns[id].starved || {})[b]), ht = game.towns[id];
        const fix = wheel ? ' Upgrade the ' + BUILDINGS[wheel].name + '.' : mk ? ' ' + (home.level(mk) ? 'Upgrade the ' + BUILDINGS[mk].name : 'Build ' + aName(BUILDINGS[mk].name)) + ' in ' + shortOf(home.id) + '.' : here ? ' ' + (ht.level(here) ? 'Upgrade the ' + BUILDINGS[here].name : 'Build ' + aName(BUILDINGS[here].name)) + '.' : '';
        kids.push(el('p', 'warn', 'The ' + BUILDINGS[info.short].name + (g ? ' needs more ' + GOODS[g].name.toLowerCase() + '.' + fix : ' is short of goods.')));
      }
      const row = el('div', 'row'), go = el('button', 'btn primary buy', 'Play ' + shortOf(id)); go.id = 'mapPlay'; // the same on every card (review of 2026.11.20-10: "Back to" repeated the top button)
      go.addEventListener('click', () => shell.play(id));
      row.append(go); kids.push(row);
    } else {
      const lr = lockedRules(game, id);
      // a place that can be founded shows its Start button from the first look, gray until every row is Done, and the
      // button says it is not open yet (clarity fix 8ao); an outpost that opens by itself keeps the word
      const founds = id === 'capital' || !!TOWNS[id].found, fb = foundButton(id, lr.ready), h = head(nameOf(id), lr.ready || founds ? '' : LOCKED_WORD);
      if (founds && !fb.on) { const g = el('button', 'btn small', fb.short); g.id = 'mapFoundLater'; g.disabled = true; g.setAttribute('aria-label', fb.text); h.insertBefore(g, h.lastChild); }
      kids.push(h);
      if (id === 'capital') kids.push(el('p', 'uses', CAPITAL_ABOUT));
      else kids.push(el('p', 'uses', whatIs(id) + makesWords(id) + '.'));
      for (const r of lr.rules) {
        if (r.kind === 'deeds') {
          // where deeds are, as the Rail Office row says "In the Capital" (Words theme 2 part 2a, 8ba item 4: "12 deeds"
          // with no deeds counter on screen); only on a Done row, since a short row's line under it already names Perks
          // (falls-sight: "In Perks" over "Tap Perks in Iron Ridge" said one fact twice)
          const s = stat(ruleText(game, r), r.done ? 'Done' : r.have + ' / ' + r.deeds, r.done ? 'done' : 'short');
          if (r.done) { s.firstChild.append(el('small', 'sub', 'In Perks')); s.classList.add('two'); }
          kids.push(s);
          if (!r.done) kids.push(el('p', 'uses', deedsLine(game, id)));
        }
        else if (r.kind === 'nodes') {
          const s = stat(ruleText(game, r), r.done ? 'Done' : r.have + ' / ' + r.nodes, r.done ? 'done' : 'short'), nr = nodesRow(game, r);
          // where the building is and what its next upgrade costs, as have / need, inside the row (clarity fix 8q
          // said an upgrade takes Influence; 8ao folded its own row in here)
          const sub = el('small', 'sub', nr.where);
          if (nr.next) sub.append(' · Next upgrade ', el('span', nr.next.ok ? 'have ok' : 'have low', fmt(nr.next.have) + ' / ' + fmt(nr.next.need) + ' Influence'));
          s.firstChild.append(sub); s.classList.add('two');
          kids.push(s);
          // no line of how-to here: the Capital's own label on this map says "Upgrade the Rail Office" while the strip asks for
          // it (fresh-eyes read of 2026.11.26-8: the line read as a manual and repeated the strip)
        }
        else if (r.kind === 'wave' || r.kind === 'coins') {
          const from = game.towns[id === 'capital' ? CAPITAL_DEF.found.from : (TOWNS[id].found || {}).from];
          // the wave the town's own label shows, out of the one it needs ("Best wave 9" beside its "Wave 10" label read as
          // wrong, and "21 waves to go" did not match 30 minus 10, review of 2026.11.19-5); coins as the top bar writes them
          const have = r.kind === 'coins' ? fmtLive(from ? from.coins : 0) + ' / ' + fmt(r.coins) : 'Wave ' + (from ? from.wave : 1) + ' / ' + r.wave;
          kids.push(stat(ruleText(game, r), r.done ? 'Done' : have, r.done ? 'done' : 'short'));
        } else kids.push(el('p', 'uses', ruleText(game, r)));
      }
      if (founds && fb.on) {
        const row = el('div', 'row'), go = el('button', 'btn primary buy', fb.text); go.id = 'mapFound';
        go.addEventListener('click', () => {
          if (id === 'capital') { if (foundCapital(game)) paintCard(); return; } // the card itself shows it is built, no toast
          const from = game.towns[TOWNS[id].found.from], held = !!(from && from.waves && from.waves.hold && !from.waves.autoHold);
          if (foundTown(game, id)) { shell.toast(TOWNS[id].name + ' is open.' + (held ? ' The waves in ' + from.def.name + ' start again.' : '')); shell.play(id); }
        });
        row.append(go); kids.push(row);
      }
    }
    // only rebuild when something on it changed, so a tap on its button is never lost to a repaint
    const sig = kids.map(k => k.textContent).join('|');
    if (sig !== card.dataset.sig) { card.dataset.sig = sig; card.replaceChildren(...kids); }
  }
  // the Capital's card: built once for each set of contracts, then only its words and bars change (src/ui/capital.js)
  function paintCapital() {
    if (!cap || card.dataset.sig !== 'capital|' + cap.sig()) {
      cap = capitalPanel(game, { changed: () => { cap = null; paintCard(); }, toast: (s, ms) => shell.toast && shell.toast(s, ms, { kind: 'capital' }) }); // dropped when the map flies into a town
      card.dataset.sig = 'capital|' + cap.sig(); card.replaceChildren(head(CAPITAL_DEF.name), cap.el);
    }
    cap.paint();
  }
  coins.addEventListener('click', () => openSite('income'));
  coins.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openSite('income'); });

  // each label's rate is its share of the top bar's +N/s, so the labels add up to it (review of 2026.11.19-6); a town on
  // hold still earns from its buildings, so it shows its rate too and says On hold after its wave
  let rates = { words: {}, nums: {} };
  // coins a second: the town's minute of income (windowRates), the one meter in a town and here (clarity fix 8c)
  const coins1 = () => { const w = windowRates(game); return { income: w.towns, total: w.total }; };
  // each countdown's full length, seen when it starts, so the bar fills as the time runs out
  const spans = {};
  function paintState(id, B, ss) {
    B.st.hidden = B.bar.hidden = !ss;
    if (!ss) return;
    const sp = spans[id] || (spans[id] = { state: null, span: 0, last: 0 });
    if (ss.state === 'next' || ss.state === 'raids') {
      if (sp.state !== ss.state || ss.timer > sp.last + .5) sp.span = Math.max(ss.timer, 1);
      sp.last = ss.timer;
    }
    sp.state = ss.state;
    setMark(B.mark, stateMark(ss)); setText(B.word, stateWord(ss));
    const k = ss.state, needs = stateNeeds(ss);
    if (B.st.dataset.state !== k) B.st.dataset.state = k;
    B.st.classList.toggle('needs', needs);
    const f = stateBar(ss, sp.span), w = f === null ? '0%' : (f * 100).toFixed(1) + '%';
    if (B.barFill.style.width !== w) B.barFill.style.width = w;
    B.bar.dataset.state = k;
  }
  function paintBadges() {
    const infos = {}, cm = coins1(); for (const s of view.sites) infos[s.id] = siteInfo(game, s.id, cm);
    rates = badgeRates(cm.total, infos);
    for (const s of view.sites) {
      const B = badge[s.id], info = infos[s.id];
      // the yellow border marks the place whose card is open, as its ring on the ground does (review of 2026.11.19-11: it
      // stayed on Pine Hollow, the town in play, while Iron Ridge's card was open). With no card open no label has it:
      // on the town in play it read as a selection with no ring and no card (clarity fix 8av item 6, map-phone), and the
      // back button already names that town
      B.b.classList.toggle('on', !!(openId && badge[openId]) && openId === s.id);
      // a place ready to build or start is not locked (review of 2026.11.20-9: a lock on "Capital · Ready to build")
      B.b.classList.toggle('locked', !info && !(s.id === 'capital' && capitalOpen(game)) && !lockedRules(game, s.id).ready);
      if (info) {
        const ss = siteState(game, s.id), st = !!ss && ss.state === 'hold'; // the state row says On hold (owner, 2026-11-20)
        // a won outpost's label has no word for it: its flag and "Raid in" say it, and "Won" beside "Raid now" was flagged
        // twice (clarity fix 8ai, after 8ab and 8af), so by the twice-flagged rule the word went; its card still says Won
        setText(B.wave, wonLabel(info) ? '' : 'Wave ' + info.wave); B.line.classList.toggle('nowave', wonLabel(info)); if (B.won.hidden !== !wonLabel(info)) B.won.hidden = !wonLabel(info);
        { const n = patrolHere(game, s.id); if (B.plane.hidden !== !n) B.plane.hidden = !n; if (n) setPlanes(B.plane, n, patrolLine(n)); }
        paintState(s.id, B, ss);
        // a town on hold shows its status in place of the vault bar, which refilled when it dropped back (review of
        // 2026.11.20-9: the bar poked out of "Wave 18 · Tries again soon")
        // the vault only once it took hits: a full one says nothing (labels are quiet by default, games/CLAUDE.md)
        const tv = game.towns[s.id] && game.towns[s.id].vault, hit = !!tv && tv.hp < tv.max - 1e-9;
        if (B.vault.hidden !== (!!st || !hit)) B.vault.hidden = !!st || !hit; B.line.hidden = false;
        if (hit) setText(B.fill, vaultCount(tv));
        B.fill.classList.toggle('low', info.alert === 'vault');
        setText(B.extra, rates.words[s.id]);
        // a red dot: the place needs you and its state word does not say so in red (needsYou, the Map button's own
        // source, clarity fix 5). A low vault shows in its red count and a short workshop on the card, since Map shows
        // no dot for them (review of 2026.11.20-18: one dot meant three things)
        B.needs = !!needsYou(game, s.id) || stateNeeds(ss); // kept on a phone with a card open (clarity fix 8t)
        B.rank = labelRank({ s: ss, needs: B.needs }); B.locked = false;
        B.b.classList.toggle('dot', !!needsYou(game, s.id) && !stateNeeds(ss));
        B.b.classList.remove('gold');
      } else if (s.id === 'capital' && capitalOpen(game)) {
        // the Capital's label is its name alone, the same at every size, with a gold dot when a contract or the tree waits
        // for the player; what it asks for is on its card (clarity fix 8av2: after "Sent", "Contract", "Delivering" and a
        // good's picture with an arrow, read as a riddle, and "Capital" at a phone beside "Upgrade the University" elsewhere
        // at one moment, the twice-flagged rule dropped the line)
        setText(B.wave, ''); B.vault.hidden = true; B.st.hidden = true; B.bar.hidden = true; B.line.hidden = true; setText(B.extra, '');
        const call = capitalCall(game); // one source with the card's tab dots (capitalCalls, theme 3a)
        B.b.classList.toggle('dot', call); B.b.classList.add('gold'); // gold: something ready to take, not a problem
        B.rank = labelRank({ ready: call }); B.locked = false;
      } else {
        const lr = lockedRules(game, s.id);
        setText(B.wave, lr.ready ? (s.id === 'capital' ? 'Ready to build' : 'Ready to start') : '');
        B.st.hidden = B.bar.hidden = true;
        B.line.hidden = !lr.ready; // a locked place is just its name: what it needs is on its card (review of 2026.11.19-11: long locked labels covered the towns)
        B.vault.hidden = true; setText(B.extra, '');
        B.b.classList.toggle('dot', lr.ready); B.b.classList.add('gold');
        B.rank = labelRank({ ready: lr.ready, locked: !lr.ready }); B.locked = !lr.ready;
      }
    }
  }
  // badges sit above their towns, kept inside the screen (their sizes are measured with the 4-a-second paint). Two
  // badges never cover each other: the one lower on screen (the nearer town) keeps its place and the other is lifted
  // just above it (the 2026.11.18-15 screenshots had the labels round the Capital piled on top of each other).
  const widths = {}, heights = {}, full = {}, sides = {}, trialSt = {}; let bar = [], cardBox = null, boxes = {}, placed = [], hub = null, lastTrial = null;
  // a label's full size, measured once with small off when it was small from the start (it had none to judge by)
  const fullOf = r => {
    if (!full[r.id]) { const b = r.B.b, was = b.classList.contains('small'); if (was) b.classList.remove('small'); full[r.id] = [b.offsetWidth, b.offsetHeight]; if (was) b.classList.add('small'); }
    return full[r.id];
  };
  // and its size with its name alone, for the trial (clarity fix 8ad: a label that gives way frees only that much room)
  const smallSz = {};
  // the labels that last gave way (pickSmall), what they were worked out for, and whether to work them out again
  let smallIds = null, smallPins = null, retrial = true, searches = 0, resets = 0, placeMemo = null, memoOn = true;
  const smallOf = r => {
    if (!smallSz[r.id]) { const b = r.B.b, was = b.classList.contains('small'); if (!was) b.classList.add('small'); smallSz[r.id] = [b.offsetWidth, b.offsetHeight]; if (!was) b.classList.remove('small'); }
    return smallSz[r.id];
  };
  // with a card open, a label that found no place off another place's middle hides until the card closes (the ring,
  // part 1c: Pine Hollow's label on Iron Ridge with the Ridge's card open in landscape)
  // It also hides when it touches the open place at all, or covers a fifth of any other place (fresh-eyes read of
  // 2026.11.24-6: Pine Hollow's name on the lower part of the tapped Iron Ridge read as the Ridge's name)
  const overMiddle = (r, bx) => { const m = badgeBox(r); return Object.entries(bx).some(([id, q]) => id !== r.id && q && ((q.x > m.l && q.x < m.r && q.y > m.t && q.y < m.b) || (id === openId ? onOpenEdge(m, q) : coverShare(m, q) > .2))); };
  // a quiet label (labelRank 0: locked, or a won outpost between raids) that the lift pushed more than its own height
  // off its spot, to where it lies nearer another place than its own, hides: it read as that place's name (clarity fix
  // 8ad: the locked Thunder Mesa's name under the Capital's, south of the railroad, in landscape with the Capital's card)
  const pushedOff = (r, W, H) => {
    if ((r.B.rank || 0) > 0 || !(r.shift > r.h) || !boxes[r.id]) return false;
    const me = badgeBox(r);
    return Object.entries(boxes).some(([id, q]) => id !== r.id && q && q.r > 0 && q.l < W && q.b > 0 && q.t < H && nearerOther(me, boxes[r.id], q));
  };
  // with a card open, a label nearer another place's outline than its own hides when it is the open place's (its card
  // names it) or a quiet one (labelRank 1 or less): it read as that place's name (clarity fix 8au; Pine Hollow's on Iron
  // Ridge with the Ridge's card open, the Capital's on Radium Springs' camp with its own card open)
  const readsElse = (r, W, H) => {
    if (!boxes[r.id] || ((r.B.rank || 0) > 1 && r.B !== badge[openId])) return false;
    const me = badgeBox(r);
    return Object.entries(boxes).some(([id, q]) => id !== r.id && q && q.hull && q.r > 0 && q.l < W && q.b > 0 && q.t < H && nearerOther(me, boxes[r.id], q));
  };
  function placeBadges() {
    const W = innerWidth, H = innerHeight, shown = [];
    let kept = false;
    boxes = {}; for (const s of view.sites) boxes[s.id] = view.siteBox ? view.siteBox(s.id) : null;
    for (const s of view.sites) {
      const B = badge[s.id], p = view.badgePoint(s.id), m = boxes[s.id];
      // a place with less than half of it in view (off the screen, under the open card or under the top bar) has no label: pushed in from the
      // edge or out from under the card, it sat on the next town and read as that town's name (the ring, part 1c: Pine
      // Hollow's label on Iron Ridge with the Ridge's card open, the Gulch's on the Capital with Pine Hollow's)
      if (s.id !== openId && m && inView(m, W, H, [...bar, ...(cardBox ? [cardBox] : [])]) < .5) { B.b.hidden = true; continue; }
      // a close frame round the open place (a crowded map with a card open) is about the player's places: a locked place's
      // name steps aside there (clarity fix 8ah: the locked Thunder Mesa's name took the Capital's only spot in map-retry)
      if (view.focus && B.locked && s.id !== openId) { B.b.hidden = true; continue; }
      // a card across the bottom (a phone held upright) leaves the map a small strip above it: only the open place keeps its
      // label there, and the others come back when the card closes (the ring, part 1c: Silver Falls' label on Iron Ridge
      // and Sandy Bend's on Silver Falls with the Gulch's card open)
      // Across the bottom means most of the screen's width: a desktop's card sits low in the middle, a third of the width,
      // and read as across, so every other label hid with room all round it (clarity fix 8g)
      // A place that needs you keeps its label even then (clarity fix 8t: with a card open on a phone no town showed that
      // it was on hold or had lost, against the map rule in games/CLAUDE.md); it still hides where it would sit on another
      // So does one that is fighting (clarity fix 8ad: on a phone with a card open no fighting town had a label)
      if (cardBox && s.id !== openId && openId && badge[openId] && cardBox.r - cardBox.l > W * .7 && (B.rank || 0) < 2) { B.b.hidden = true; continue; }
      // a town off the screen has no label: clamped to the edge, they piled up under the coins (review of 2026.11.20-3, the
      // Capital close-up)
      if (!p || p.x < 0 || p.x > W || p.y < 0 || p.y > H + 40) { B.b.hidden = true; continue; }
      B.b.hidden = false;
      // a label shown for the first time is measured now, not at the next 0.25 s measure: placed with a guessed width,
      // one by the screen's edge stuck out past it (smoke, rotate, Dry Creek and Sandy Bend, 2026.11.22-1 and -2)
      if (!widths[s.id]) { widths[s.id] = B.b.offsetWidth; heights[s.id] = B.b.offsetHeight; }
      const w = widths[s.id] || 80;
      // a town left of a side card keeps its label left of the card, never pushed under it (review of 2026.11.20-4: the
      // open card's own town lost its label in landscape)
      const R = cardBox && cardBox.l > W * .35 && p.x < cardBox.l ? cardBox.l - 4 : W;
      // and a town right of a side card keeps its label right of it (Market depth part 3b: the Capital's Shares card grew a
      // news line at a desktop, and Thunder Mesa's label, centered on its point just right of the card, lay on the card's
      // top and hid, with room to its right; a desktop card sits in the middle, its right edge past 65% of the screen)
      const L = cardBox && cardBox.r < W * .7 && p.x > cardBox.r ? cardBox.r + 4 : 0;
      shown.push({ B, id: s.id, w, h: heights[s.id] || 40, x: Math.max(L + w / 2 + 4, Math.min(p.x, R - w / 2 - 4)), y: p.y, px: p.x, R, L });
    }
    // crowded labels show only their name, judged at full size so a label does not flip between the two
    let crowd = crowdedBadges(shown.map(r => ({ x: r.x, y: r.y, w: fullOf(r)[0], h: fullOf(r)[1], keep: r.B === badge[openId] || r.B.b.classList.contains('dot') })));
    const first = shown.find(r => r.B === badge[openId]), avoid = barAvoid(bar);
    if (cardBox) avoid.push(cardBox);
    // the Capital on screen: each label keeps to the outside of the ring, off the middle where the spokes meet
    hub = boxes.capital ? { x: boxes.capital.x, y: boxes.capital.y } : null;
    // towns near each other on screen keep their full labels when the placer finds each a free place at full size: a
    // trial at full size, and only a label that lands on another label, another place's middle or a fifth of another
    // place, or under the top bar, shows its name alone (clarity fix 8c: in landscape Iron Ridge and Pine Hollow showed
    // no wave or coins with room to spare). The trial keeps its own sides, so it does not flip as the real labels move.
    // Clarity fix 8ad: the louder label keeps its full size (pickSmall, labelRank), and each label is judged where the
    // real lift would put it (a label the lift settles 8 px off another is not on it: Iron Ridge's full label was judged
    // 7 px under the Capital's), and by the open card's own rule (touching the open place hides a label, so it shrinks).
    // With a card open a label on trouble hides, so every label but the open place's is tried: it shows its name alone
    // where the full one has no room, not nothing (8ad: Iron Ridge fighting, with no label at a desktop, the Gulch's card open)
    const cand = cardBox ? shown.map((r, i) => i).filter(i => shown[i] !== first) : [...crowd];
    // the search runs with no label to shrink too, so the labels' sides never come from the frames before (2026.12.03-3:
    // with nothing crowded the placer took each label's last side, and smoke's home map at phone size left the locked
    // Thunder Mesa's name nearer the Capital, where the restarts would have moved it)
    if (shown.length) {
      // the points to half a pixel, so the search and its key (trialStep) see the same numbers
      const half = v => Math.round(v * 2) / 2, halfBox = q => q && Object.fromEntries(Object.entries(q).map(([k, v]) => [k, typeof v === 'number' ? half(v) : v]));
      // kept inside the screen by the label's full width, not the width it shows now: a label the search made small came
      // back wider, moved its point by the screen's edge, and made a new input that searched again from the start
      const rs = shown.map(r => { const f = fullOf(r); return { id: r.id, x: half(Math.max(r.L + f[0] / 2 + 4, Math.min(r.px, r.R - f[0] / 2 - 4))), y: half(r.y), full: f, small: smallOf(r), rank: r.B.rank || 0 }; });
      // which labels give way is worked out when the input changes, then again from its own result each frame until that
      // result repeats (trialStep), and not again until the input changes; each frame between places the labels at those
      // sizes from the search's own sides, so the frames between never change what the next search starts from
      const opts = { boxes, W, H, avoid: avoid.map(halfBox), bar: bar.map(halfBox), hub: halfBox(hub), first: first ? shown.indexOf(first) : -1, open: openId };
      const key = trialKey(rs, cand, opts);
      if (key !== trialSt.key) resets++;
      const search = key !== trialSt.key || !trialSt.done || !smallIds;
      const input = search ? JSON.parse(JSON.stringify({ rs, cand, ...opts, sides: key === trialSt.key ? trialSt.sides : {}, pins: key === trialSt.key ? trialSt.pins : null, keep: null })) : null; // for probes, as it was before the search (with the pins it starts from, 8au)
      // a settled search on the same input (its key and every place's outline on screen) places the labels where the frame
      // before did, so that placing is kept, not worked out again each frame (the map's perf headroom, 2026-12-04: the
      // placing took most of the map frame's script with the map standing still). Only a search changes the sizes, pins
      // or sides it starts from, so a search clears it.
      const held = search ? null : key + JSON.stringify(boxes);
      if (search || !memoOn) placeMemo = null;
      kept = !!placeMemo && placeMemo.held === held;
      const res = search ? trialStep(trialSt, rs, cand, opts) : kept ? placeMemo.res : trialLabels(rs, cand, { ...opts, sides: { ...trialSt.sides }, keep: smallIds, pins: smallPins });
      if (!search && !kept && memoOn) placeMemo = { held, res, under: {} };
      const { small, pins, trial, judged } = res;
      if (search) { smallIds = small; smallPins = pins; searches++; }
      crowd = new Set(shown.map((r, i) => i).filter(i => smallIds.has(shown[i].id)));
      lastTrial = { trial: judged, crowd: [...crowd].map(i => trial[i].id), ranks: Object.fromEntries(shown.map(r => [r.id, r.B.rank || 0])), boxes, avoid, input: input || (lastTrial && lastTrial.input) };
      // the trial's last placing has every label at its final size, so the real labels take its spots: placed again on
      // their own they could land elsewhere, on trouble the trial had cleared (8ad: Iron Ridge hid at a desktop). They take
      // its sizes too: a hidden label is never measured again, so the size it had when it hid (full) kept it hidden
      shown.forEach((r, i) => { r.x = trial[i].x; r.y = trial[i].y; r.w = trial[i].w; r.h = trial[i].h; r.side = sides[r.id] = trial[i].side; });
    } else {
      smallIds = null;
      // nothing to search: settled, and the next trial starts from no pins and no sides
      trialSt.key = ''; trialSt.done = true;
      // no trial: the labels as the placer takes them, kept for probes as a trial's input with no label to shrink
      if (retrial) retrial = false, lastTrial = { trial: [], crowd: [], ranks: {}, boxes, avoid, input: JSON.parse(JSON.stringify({ rs: shown.map(r => ({ id: r.id, x: r.x, y: r.y, full: fullOf(r), small: smallOf(r), rank: r.B.rank || 0 })), cand: [], boxes, W, H, avoid, bar, hub, first: first ? shown.indexOf(first) : -1, open: openId, sides: {} })) };
    }
    // with a card open the full-size trial above decides too, as with none open: every other label showed only its name
    // (the ring, part 1c, when full labels piled onto each other and the Capital), and in landscape that hid the wave and
    // coins of labels with room round them (clarity fix 8g; the trial came later, in clarity fix 8c)
    shown.forEach((r, i) => { const c = crowd.has(i); if (r.B.b.classList.contains('small') !== c) r.B.b.classList.toggle('small', c); });
    // each label beside its town, off the towns' middles and the Capital's dome (reviews of 2026.11.21-5)
    placed = shown;
    for (const r of liftBadges(shown, bar, BADGE_GAP, { W, first })) {
      // a label the open card would cut in half hides under it (review of 2026.11.19-5: Dry Creek and Sandy Bend cut off)
      // and the open place's own label hides where its only room is on its own town: its card names it and its ring marks
      // it, as a building's tag hides while its card is open (clarity fix 8g: on a phone Iron Ridge's label lay over 60% of
      // the Ridge, its middle too, with its card open)
      // which labels hide reads the same input as the placing (the card, the bar, the outlines, the ranks), so it is kept
      // with it
      const c = cardBox, under = kept && r.id in placeMemo.under ? placeMemo.under[r.id] : (c && r.x - r.w / 2 < c.r && r.x + r.w / 2 > c.l && r.y - r.h < c.b && r.y > c.t) || (c && r.B !== badge[openId] && overMiddle(r, boxes)) || (c && r.B === badge[openId] && Object.values(boxes).some(q => onOwn(r, q, W, H))) || pushedOff(r, W, H) || (c && readsElse(r, W, H)); // or on another place (Pine Hollow's on 42% of Iron Ridge)
      if (placeMemo && !kept) placeMemo.under[r.id] = !!under;
      if (r.B.b.hidden !== !!under) r.B.b.hidden = !!under;
      if (under) continue;
      const tr = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px) translate(-50%, -100%)`;
      if (r.B.b.style.transform !== tr) r.B.b.style.transform = tr;
    }
  }
  paintBadges(); paintPause(); setText(back, shortOf(game.active)); back.setAttribute('aria-label', 'Back to ' + shortOf(game.active)); // one back button form, the arrow as on the play screen (review of 2026.11.20-10)
  return {
    el: ui, openSite, close,
    get current() { return openId; },
    /* For probes: the last full-size trial, the labels it shrank and the boxes it judged them by. */
    trial: () => lastTrial,
    /* For perf's A/B and smoke: off, every frame places the labels again from the same input (the kept placing is off). */
    set memo(v) { memoOn = !!v; if (!v) placeMemo = null; },
    get memo() { return memoOn; },
    /* For probes: how many label searches ran, and whether the last input has settled (trialStep). */
    searches: () => ({ n: searches, resets, settled: !!trialSt.done }),
    /* For the shots' check (clarity fix 8ad): each place's labelRank, whether its label is hidden or small, and whether
       half of its place is on screen and clear of the open card (a label is owed there). */
    labels() {
      const W = innerWidth, H = innerHeight, out = {};
      for (const s of view.sites) {
        const B = badge[s.id], m = boxes[s.id], q = B.b.hidden ? null : B.b.getBoundingClientRect();
        out[s.id] = { rank: B.rank || 0, hidden: !!B.b.hidden, small: B.b.classList.contains('small'), open: s.id === openId, owed: s.id !== openId && !!m && inView(m, W, H, [...bar, ...(cardBox ? [cardBox] : [])]) >= .5, town: !!game.towns[s.id], label: q && { l: q.left, t: q.top, r: q.right, b: q.bottom }, place: m && clip(m, W, H) };
      }
      return out;
    },
    /* For the smoke test: the share of each place on screen that labels cover (its own and the others' added up), and the
       places whose middle a label covers (the Capital's dome for the Capital). */
    cover() {
      const W = innerWidth, H = innerHeight, out = { share: {}, mids: [] }, rects = placed.filter(r => !r.B.b.hidden).map(r => ({ id: r.id, q: r.B.b.getBoundingClientRect() }));
      // the share of each place's outline on screen that labels cover (by outline since clarity fix 8au, as the placer
      // judges: by box a label in the empty corner of the Capital's plaza box counted as on the Capital); out.boxShare keeps
      // the old measure for a probe
      out.boxShare = {};
      const scr = { l: 0, t: 0, r: W, b: H };
      for (const [id, m] of Object.entries(boxes)) if (m && m.r > 0 && m.l < W && m.b > 0 && m.t < H) {
        const lab = rects.map(({ q }) => ({ l: q.left, t: q.top, r: q.right, b: q.bottom })), A = m.hull && m.hull.length > 2 ? polyArea(scr, m.hull) : 0;
        out.share[id] = +(A > 0 ? lab.reduce((a, q) => a + polyArea(q, m.hull), 0) / A : lab.reduce((a, q) => a + coverShare(q, m, W, H), 0)).toFixed(2);
        out.boxShare[id] = +lab.reduce((a, q) => a + coverShare(q, m, W, H), 0).toFixed(2);
      }
      for (const [id, m] of Object.entries(boxes)) if (m && m.x > 0 && m.x < W && m.y > 0 && m.y < H) for (const { id: o, q } of rects) if (m.x > q.left && m.x < q.right && m.y > q.top && m.y < q.bottom) out.mids.push(id + ' under ' + o);
      // labels nearer another place's outline on screen than their own (it reads as that place's name), with the two gaps
      // in pixels (own/other). By outline since clarity fix 8au: by box, a label touched a turned board's empty corner
      out.near = [];
      for (const { id, q } of rects) {
        const me = { l: q.left, t: q.top, r: q.right, b: q.bottom }, own = boxes[id] ? placeGap(me, boxes[id]) : 0;
        for (const [o, m] of Object.entries(boxes)) if (o !== id && m && m.r > 0 && m.l < W && m.b > 0 && m.t < H) { const g = placeGap(me, m); if (nearerOther(me, boxes[id], m)) out.near.push(id + ' nearer ' + o + ' ' + Math.round(own) + '/' + Math.round(g)); }
      }
      // town labels on the Capital's side of their own town (the ring, part 1c): over .5 points at the middle
      out.inward = [];
      if (hub) for (const { id, q } of rects) if (id !== 'capital' && boxes[id]) { const k = inwardness({ x: (q.left + q.right) / 2, y: (q.top + q.bottom) / 2 }, boxes[id], hub); if (k > .5) out.inward.push(id + ' ' + k.toFixed(2)); }
      // the open card's town: its middle in the free part of the screen, not under the top bar or the card (review of
      // 2026.11.24-4: Silver Falls under the top bar as its card opened on a phone)
      out.hid = '';
      out.onOpen = openId && boxes[openId] ? rects.filter(({ id, q }) => id !== openId && area({ l: q.left, t: q.top, r: q.right, b: q.bottom }, boxes[openId]) > 0).map(x => x.id) : [];
      { const m = openId && boxes[openId], hb = hud.getBoundingClientRect().bottom, c = cardBox;
        if (m) { if (m.y < hb) out.hid = openId + ' under the top bar'; else if (m.y > H || m.x < 0 || m.x > W) out.hid = openId + ' off the screen'; else if (c && m.x > c.l && m.x < c.r && m.y > c.t && m.y < c.b) out.hid = openId + ' under its card'; } }
      return out;
    },
    frame(dt) {
      placeBadges();
      if ((acc += dt) >= .25) {
        acc = 0; paintBadges(); paintPause(); retrial = true;
        for (const s of view.sites) if (!badge[s.id].b.hidden) {
          const b = badge[s.id].b; widths[s.id] = b.offsetWidth; heights[s.id] = b.offsetHeight;
          if (!b.classList.contains('small')) full[s.id] = [b.offsetWidth, b.offsetHeight]; // its full size, for crowdedBadges
          else smallSz[s.id] = [b.offsetWidth, b.offsetHeight];
        }
        const c = card.hidden ? null : card.getBoundingClientRect();
        cardBox = c && c.height ? { l: c.left, t: c.top, r: c.right, b: c.bottom } : null;
        bar = [left, right].map(e => e.getBoundingClientRect()).map(q => ({ l: q.left, r: q.right, b: q.bottom }));
        { const k = view.capitolBox ? view.capitolBox() : null; keep.hidden = !k; if (k) Object.assign(keep.style, { left: Math.round(k.l) + 'px', top: Math.round(k.t) + 'px', width: Math.round(k.r - k.l) + 'px', height: Math.round(k.b - k.t) + 'px' }); }
        view.setView(hud.getBoundingClientRect().bottom, c && { l: c.left, t: c.top, r: c.right, b: c.bottom });
        { const cap = capitalOpen(game) ? capitalOf(game) : null; if (infl.hidden !== !cap) { infl.hidden = !cap; ui.classList.toggle('hasinfl', !!cap); } if (cap) setText(inflNum, fmtLive(Math.floor(cap.influence))); }
        // the play screen's minute of income keeps counting on the map (clarity fix 10), and the top bar reads it as the town's does
        setText(coinNum, fmtLive(game.town.coins)); setText(inc, '+' + fmtLive(coins1().total) + '/s');
      }
      if (openId && acc === 0) { paintCard(); foot.tick(openId); } // with the badges, so a card and its label read the same rate (review of 2026.11.19-5: 2.5 beside +1.9/s)
    },
    destroy() { offLost(); offDone(); offMiss(); offNews(); offLaw(); ui.remove(); },
  };
}
