/* The Airfield's sheet (src/core/air.js), opened by a tap on it in Thunder Mesa. Before it is built: what it does and its
   price, each part over what you have, red when short, and Build. Built: each plane's job, Patrol or Freight, as two
   buttons with what each does (the airfield, part 2), the last load the freight planes flew, then a button for every
   place you have, the one the patrol flies over picked, each with that place's wave state in the map label's own word
   (stateWord, one state one source). Words follow the writing rule in PLAN.md. */
import { AIR } from '../data/air.js';
import { GOODS } from '../data/goods.js';
import { TOWNS, TOWN_ORDER } from '../data/towns/index.js';
import { airBlock, buildAirfield, setPatrol, patrolOf, airBuilt, airCost, jobsOf, setJob, jobCount } from '../core/air.js';
import { siteState } from '../core/map.js';
import { stateWord } from './state.js';
import { fmt, haveWords } from './format.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const setText = (n, s) => { if (n.textContent !== s) n.textContent = s; };
// named for where it stands; the list of every place under it says where its planes can go (fresh-eyes read of
// 2026.11.28-3: "All your towns" over "one of your towns" read as planes over every town)
export const AIR_TITLE = 'Airfield · Thunder Mesa';
export const AIR_WHAT = AIR.planes + ' planes fly over one of your towns. They shoot raiders on the road and in the sky.';
export const AIR_GO = 'Build the Airfield';
// each side of a plane's choice says what it does, once (games/CLAUDE.md, choices say what they do)
export const JOB_WORDS = { patrol: ['Patrol', 'Shoots raiders over one town'], freight: ['Freight', 'Brings goods to buildings that run out'] };
export const PATROL_HEAD = 'Patrol over';
/* The freight line: the last load, or why nothing flies. One source for the sheet and its test. */
export function freightWords(game) {
  if (!jobCount(game, 'freight')) return '';
  const L = game.shared.air.last;
  if (!L) return 'No building has run out yet.';
  const what = 'Last trip brought ' + fmt(L.n) + ' ' + GOODS[L.good].name.toLowerCase() + ' to ' + placeName(L.town);
  return L.from ? what + ' from ' + placeName(L.from) + '.' : what + '. It cost ' + fmt(L.coins) + ' coins.';
}
const placeName = id => TOWNS[id].short || TOWNS[id].name;

export function airSheet(game, onChange = () => {}) {
  return body => {
    let built = null, paint = () => {};
    const draw = () => {
      body.replaceChildren(); built = airBuilt(game);
      if (!built) body.append(el('p', 'note', AIR_WHAT));
      if (!built) {
        const c = airCost(), m = game.towns[AIR.town], what = el('div', 'explain airprice');
        // each part of the price once: its name on the left, the amount over what you have on the right, red when short
        const row = (name, node) => { const r = el('div'); r.append(el('span', null, name), node); what.append(r); return node; };
        const over = (node, need, have) => { const top = fmt(need), low = haveWords(Math.floor(have)); if (node.dataset.p !== top + low) { node.dataset.p = top + low; node.classList.add('pover'); node.replaceChildren(el('b', null, top), el('small', null, low)); } node.classList.toggle('short', have + 1e-9 < need); };
        const coins = row('Coins', el('span')), goods = Object.keys(c.goods).map(g => [g, row(GOODS[g].name, el('span'))]);
        const foot = el('div', 'sheetfoot'), go = el('button', 'btn primary buy', AIR_GO); go.id = 'buildAir';
        go.addEventListener('click', () => { if (buildAirfield(game)) { onChange(); draw(); } });
        foot.append(go); body.append(what, foot);
        paint = () => {
          over(coins, c.coins, game.shared.purse.coins);
          for (const [g, n] of goods) over(n, c.goods[g], Math.floor(((m && m.goods[g]) || 0) + 1e-9));
          go.disabled = !!airBlock(game);
        };
      } else {
        const jobs = [];
        for (let k = 0; k < AIR.planes; k++) {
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
        body.append(el('h3', null, PATROL_HEAD));
        const list = el('div', 'seg stockseg airseg'), rows = [];
        for (const id of TOWN_ORDER.filter(t => game.towns[t])) {
          const b = el('button', 'btn'), word = el('small');
          b.dataset.town = id; b.append(el('span', null, placeName(id)), word);
          b.addEventListener('click', () => { if (setPatrol(game, id)) onChange(); paint(); });
          list.append(b); rows.push([id, b, word]);
        }
        body.append(list);
        paint = () => {
          const js = jobsOf(game);
          for (const [k, job, b] of jobs) { const on = String(js[k] === job); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); }
          const fw = freightWords(game); setText(fl, fw); { const d = fw ? '' : 'none'; if (fl.style.display !== d) fl.style.display = d; }
          const at = patrolOf(game);
          for (const [id, b, word] of rows) { { const on = String(id === at); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); } setText(word, stateWord(siteState(game, id))); }
        };
      }
      paint();
    };
    draw();
    // painted every frame, as the goods strip is, so a count never reads one less than the strip (fresh-eyes read of
    // 2026.11.28-3: Motors have 1 beside the strip's 2); each cell is written only when its words change
    return () => { if (airBuilt(game) !== built) draw(); else paint(); };
  };
}
