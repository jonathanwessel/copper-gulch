/* The Airfield's sheet (src/core/air.js), opened by a tap on it in Thunder Mesa. Before it is built: what it does and its
   price, each part over what you have, red when short, and Build. Built: each plane's job, Patrol or Freight, as two
   buttons with what each does (the airfield, part 2), the last load the freight planes flew, then a button for every
   place you have, the one the patrol flies over picked, each with that place's wave state in the map label's own word
   (stateWord, one state one source), the Auto patrol switch, and the upgrades (the airfield, part 3): each with what it
   does, its next level and its price over what you have, and while one is under way the goods Thunder Mesa has sent
   for it over what it needs. Words follow the writing rule in PLAN.md. */
import { AIR, AIR_UPS, UP_ORDER } from '../data/air.js';
import { GOODS } from '../data/goods.js';
import { TOWNS, TOWN_ORDER } from '../data/towns/index.js';
import { airBlock, buildAirfield, setPatrol, patrolOf, airBuilt, airCost, jobsOf, setJob, jobCount, planeCount, upLevel, upCost, upBlock, startUp, upWork, autoPatrolOn, setAutoPatrol } from '../core/air.js';
import { siteState } from '../core/map.js';
import { stateWord } from './state.js';
import { fmt, fmtLive, haveWords } from './format.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const setText = (n, s) => { if (n.textContent !== s) n.textContent = s; };
const show = (n, on) => { const d = on ? '' : 'none'; if (n.style.display !== d) n.style.display = d; };
const press = (b, on) => { const v = String(!!on); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); };
// named for where it stands; the list of every place under it says where its planes can go (fresh-eyes read of
// 2026.11.28-3: "All your towns" over "one of your towns" read as planes over every town)
export const AIR_TITLE = 'Airfield · Thunder Mesa';
export const AIR_WHAT = AIR.planes + ' planes fly over one of your towns. They shoot raiders on the road and in the sky.';
export const AIR_GO = 'Build the Airfield';
// each side of a plane's choice says what it does, once (games/CLAUDE.md, choices say what they do)
export const JOB_WORDS = { patrol: ['Patrol', 'Shoots raiders over one town'], freight: ['Freight', 'Brings goods that run out. Can cost coins'] };
// the Freight side says it can cost coins on the choice itself, not only on the card's last trip (clarity fix 8ag)
// "Patrol over" read as "the patrol is over" (fresh-eyes read of 2026.11.30-1)
export const PATROL_HEAD = 'Where to patrol';
/* How many planes patrol a place now, 0 when none: the plane mark on its map label and the line on its map card, from
   patrolOf as the sheet's gold pick (clarity fix 8ag: the place the planes flew over said nothing of them on the map). */
export const patrolHere = (game, id) => (patrolOf(game) === id ? jobCount(game, 'patrol') : 0);
export const patrolLine = n => (n === 1 ? 'A plane from the Airfield patrols here.' : n + ' planes from the Airfield patrol here.');
// Auto patrol acts on every town you have, and says so (games/CLAUDE.md, say where a thing applies)
// what happens to the vault, not a number (fresh-eyes read of 2026.11.30-1: "the lowest vault" read as coins or health;
// Auto picks by the share left, so not "the fewest hits", which counts; clarity fix 8ap: "closest to falling" beside the
// town card's Hits left; flagged twice, so the rule changed to the count the cards show, and the words name it)
export const AUTO_WORDS = ['Auto patrol', 'Moves the patrol to whichever of your towns has the fewest Hits left.'];
export const UPS_HEAD = 'Upgrades';
export const UP_GO = 'Upgrade';
/* (clarity fix 8as: "Thunder Mesa is sending the goods" on the Mesa's own Airfield sheet read as the town sending to
   itself) */
export const UP_SENDING = ''; // and then "Fills up as the goods are made" read as a manual: the parts' counts ("1 of 12") say it, so no line

/* What Thunder Mesa has sent for the upgrade under way, of what it needs: "4 of 12", a count that grows, never red
   (fresh-eyes read of 2026.11.30-1: "12" over "sent 1" in red read as a shortage). One source for the sheet and its test. */
export const sentWords = (n, need) => fmtLive(Math.max(0, Math.floor(n + 1e-9))) + ' of ' + fmt(need);
/* An upgrade's level line: the level being built, the level its button buys (after the one under way, by name), or
   that it has them all (fresh-eyes read of 2026.11.30-1: "Level 1" did not say whether it was built or under way).
   One source for the sheet and its test. */
export function upLine(game, id) {
  const w = upWork(game);
  // (clarity fix 8as: "Building level 1" read as the Airfield at level 1, in the same gold as the line of one waiting;
  // the one under way stays gold, the waiting one is gray, airwait)
  if (w && w.id === id) return 'Level ' + w.level + ' under way';
  if (!upCost(game, id)) return 'Top level';
  return 'Level ' + (upLevel(game, id) + 1) + (w ? ' after ' + AIR_UPS[w.id].name : '');
}
/* The freight line: the last load, or why nothing flies. One source for the sheet and its test. */
export function freightWords(game) {
  if (!jobCount(game, 'freight')) return '';
  const L = game.shared.air.last;
  if (!L) return 'No building has run out yet.';
  const what = 'Last trip brought ' + fmt(L.n) + ' ' + GOODS[L.good].name.toLowerCase() + ' to ' + placeName(L.town);
  return L.from ? what + ' from ' + placeName(L.from) + '.' : what + '. It cost ' + fmt(L.coins) + ' coins.';
}
const placeName = id => TOWNS[id].short || TOWNS[id].name;
/* A price part: the amount over what you have, red when short (one form with the Airfield's own price). */
const over = (node, need, have, sent = false) => {
  // the goods sent so far for an upgrade under way read as a count that grows, "4 of 12", never "have" (one name, one
  // meaning: "have" is a stock) and never red (it is under way, not short)
  if (sent) { const s = sentWords(have, need); if (node.dataset.p !== s) { node.dataset.p = s; node.classList.remove('pover', 'short'); node.replaceChildren(el('b', null, s)); } return; }
  const top = fmt(need), low = haveWords(Math.floor(have + 1e-9));
  if (node.dataset.p !== top + low) { node.dataset.p = top + low; node.classList.add('pover'); node.replaceChildren(el('b', null, top), el('small', null, low)); }
  node.classList.toggle('short', have + 1e-9 < need);
};

export function airSheet(game, onChange = () => {}) {
  return body => {
    let built = null, planes = 0, paint = () => {};
    const draw = () => {
      body.replaceChildren(); built = airBuilt(game); planes = planeCount(game);
      if (!built) body.append(el('p', 'note', AIR_WHAT));
      if (!built) {
        const c = airCost(), m = game.towns[AIR.town], what = el('div', 'explain airprice');
        // each part of the price once: its name on the left, the amount over what you have on the right, red when short
        const row = (name, node) => { const r = el('div'); r.append(el('span', null, name), node); what.append(r); return node; };
        const coins = row('Coins', el('span')), goods = Object.keys(c.goods).map(g => [g, row(GOODS[g].name, el('span'))]);
        const foot = el('div', 'sheetfoot'), go = el('button', 'btn primary buy', AIR_GO); go.id = 'buildAir';
        go.addEventListener('click', () => { if (buildAirfield(game)) { onChange(); draw(); } });
        foot.append(go); body.append(what, foot);
        paint = () => {
          over(coins, c.coins, game.shared.purse.coins);
          for (const [g, n] of goods) over(n, c.goods[g], ((m && m.goods[g]) || 0));
          go.disabled = !!airBlock(game);
        };
      } else {
        const jobs = [];
        for (let k = 0; k < planes; k++) {
          const row = el('div', 'airjob'), seg = el('div', 'seg stockseg airjobs');
          row.append(el('span', null, 'Plane ' + (k + 1)), seg);
          for (const job of ['patrol', 'freight']) {
            const b = el('button', 'btn'); b.dataset.plane = k; b.dataset.job = job;
            b.append(el('span', null, JOB_WORDS[job][0]), el('small', null, JOB_WORDS[job][1]));
            b.addEventListener('click', () => { if (setJob(game, k, job)) onChange(); paint(); });
            seg.append(b); jobs.push([k, job, b]);
          }
          body.append(row);
        }
        const fl = el('p', 'note airfreight'); body.append(fl);
        body.append(el('h3', 'airhead', PATROL_HEAD));
        const list = el('div', 'seg stockseg airseg'), rows = [];
        for (const id of TOWN_ORDER.filter(t => game.towns[t])) {
          const b = el('button', 'btn'), word = el('small');
          b.dataset.town = id; b.append(el('span', null, placeName(id)), word);
          b.addEventListener('click', () => { if (setPatrol(game, id)) onChange(); paint(); });
          list.append(b); rows.push([id, b, word]);
        }
        body.append(list);
        // Auto patrol: off until the player turns it on (players stay in control)
        const auto = el('div', 'option airauto'), at = el('div'), sw = el('button', 'btn small'); sw.id = 'airAuto';
        at.append(el('b', null, AUTO_WORDS[0]), el('span', null, AUTO_WORDS[1])); auto.append(at, sw);
        sw.addEventListener('click', () => { if (setAutoPatrol(game, !autoPatrolOn(game))) onChange(); paint(); });
        body.append(auto);
        // the upgrades: one card each, its price over what you have, or the goods sent for the one under way
        body.append(el('h3', 'airhead', UPS_HEAD));
        const ups = UP_ORDER.map(id => {
          const card = el('div', 'option airup'), txt = el('div'), lvl = el('small'), price = el('div', 'explain airprice'), go = el('button', 'btn small', UP_GO), sending = el('small', 'airsending', UP_SENDING);
          card.dataset.up = id; go.dataset.up = id;
          txt.append(el('b', null, AIR_UPS[id].name), el('span', null, AIR_UPS[id].about), lvl, price, sending); card.append(txt, go);
          go.addEventListener('click', () => { if (startUp(game, id)) onChange(); paint(); });
          body.append(card);
          return { id, lvl, price, go, sending, key: '' };
        });
        paint = () => {
          const js = jobsOf(game);
          for (const [k, job, b] of jobs) press(b, js[k] === job);
          const fw = freightWords(game); setText(fl, fw); show(fl, !!fw);
          const at = patrolOf(game);
          for (const [id, b, word] of rows) { press(b, id === at); setText(word, stateWord(siteState(game, id))); }
          const on = autoPatrolOn(game); setText(sw, on ? 'Turn off' : 'Turn on'); press(sw, on); sw.classList.toggle('on', on);
          const w = upWork(game), m = game.towns[AIR.town];
          for (const u of ups) {
            setText(u.lvl, upLine(game, u.id));
            const mine = w && w.id === u.id, c = upCost(game, u.id);
            if (u.lvl.classList.contains('airwait') !== !!(w && !mine)) u.lvl.classList.toggle('airwait', !!(w && !mine));
            // the parts: while it runs, the goods sent over what it needs; else its next price over what you have
            const parts = mine ? Object.keys(w.need).map(g => [GOODS[g].name, w.need[g], w.got[g] || 0]) : c ? [['Coins', c.coins, game.shared.purse.coins], ...Object.keys(c.goods).map(g => [GOODS[g].name, c.goods[g], (m && m.goods[g]) || 0])] : [];
            const key = (mine ? 'w' : 'c') + parts.map(p => p[0]).join(',');
            if (u.key !== key) { u.key = key; u.price.replaceChildren(...parts.map(([name]) => { const r = el('div'); r.append(el('span', null, name), el('span')); return r; })); }
            parts.forEach(([, need, have], i) => over(u.price.children[i].lastChild, need, have, !!mine));
            // no Upgrade button while another upgrade runs: its line says it comes after that one (clarity fix 8ap: a
            // gray Upgrade under a red price read as one to press)
            show(u.price, parts.length > 0); show(u.sending, !!mine && !!UP_SENDING); show(u.go, !w && !!c);
            u.go.disabled = !!upBlock(game, u.id);
          }
        };
      }
      paint();
    };
    draw();
    // painted every frame, as the goods strip is, so a count never reads one less than the strip (fresh-eyes read of
    // 2026.11.28-3: Motors have 1 beside the strip's 2); each cell is written only when its words change. A new plane
    // (More planes) draws the sheet again with its row.
    return () => { if (airBuilt(game) !== built || planeCount(game) !== planes) draw(); else paint(); };
  };
}
