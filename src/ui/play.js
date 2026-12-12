/* The play screen over the board: the coin bar, a tag over every plot, and the building card that slides up when a
   plot is tapped (build, upgrade, what it makes and why, and whether its good is sold). The phone shell box grows
   this into the full HUD with tabs and sheets. */
import { BUILDINGS, aName } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { build, cost, output, missing, unlocked, uses, gridOf, onGrid, isGrid } from '../core/economy.js';
import { boomNow, sellMode, setSellMode, saturation } from '../core/market.js';
import { explainMade, explainTower, explainWindow, incomeWindow, paysEach, usedBy } from '../core/explain.js';
import { stallOf, stallFix, shortInput, makerOf as stallMaker } from '../core/stall.js';
import { explainBox, incomeSheet, vaultSheet, reachWord, shotsWord, blastWord, foremanLine } from './explain.js';
import { TOWERS, PATHS, PATH_LEVEL, FORKS, SELL_BACK, EATS_ARMOR, eatWords, hurtWords } from '../data/towers.js';
import { vaultMax, forkNext, buildTower, upgradeTower, sellTower, towerCost, towerStats, towerAt, canPay, callEarly, canCall, setHold, isPit, fitsSpot, towerOpen, towerIn, setReserve, shortfall, bossWave, oldGround, normalTowers, crowdOf, jamLeft } from '../core/defense.js';
import { WAVE_TYPES, FOES, STAGE_LINES } from '../data/foes.js';
import { TOWNS } from '../data/towns/index.js';
import { nextTowns } from '../core/empire.js';
import { mapOpen, needsYou, mapDot } from '../core/map.js';
import { isOutpost } from '../core/economy.js';
import { orderDone, orderMissed } from './sheets.js';
import { airSheet, AIR_TITLE } from './air.js';
import { createSheets, goodsSheet, menuSheet, researchSheet, perksSheet, foundSheet, placesSheet, autoSheet, armsSheet, clock, leftWord, armsClock, STOCK_LABEL, ARMS_NAME } from './sheets.js';
import { charterOffered } from '../core/charter.js';
import { researchOpen, labsRunning } from '../core/research.js';
import { FOREMAN_LEVEL, SHARE, canHire, hasForeman, foremanOn, hireCost, hireForeman, setForeman, foremanWait } from '../core/foremen.js';
import { autoOn, retryState } from '../core/automation.js';
import { RESEARCH } from '../data/research.js';
import { tabs, dots, look, lookGoods, lookPerks, stripGoods, stripFit } from '../core/reveal.js';
/* How many chips the goods strip holds in two rows: its columns (the stylesheet's, or as many 84 px chips as fit beside
   a side card) times 2. */
/* A phone turned sideways (the stylesheet's landscape max-height 500px): the strip keeps to one row there (review of
   2026.11.19-13: two rows of up to 10 goods covered a quarter of a 400 px high screen). */
const shortLand = () => innerHeight <= 500 && innerWidth >= innerHeight;
/* Beside a side card the strip takes a third row when the goods need it, so none hides behind a more box while a card
   is open (clarity fix 8c: the Ridge in landscape showed "3 more" in place of three counts). */
/* Not on a phone turned sideways: there a third row (a fourth with Power) covered a third of the map and the Mortar's
   ring beside its card (clarity fixes 8j and 8l: path-land, falls-power-land), so it keeps two rows and the more box. */
const stripRoom = strip => (strip.classList.contains('oneline') ? 1 : strip.classList.contains('beside') && !shortLand() ? 3 : 2) * (strip.classList.contains('narrow') ? Math.max(3, Math.floor((parseInt(strip.style.width) || innerWidth - 24) / 84)) : innerWidth < 600 ? 3 : innerWidth < 1100 ? 6 : 8);
import { goalNow, goalContext, goalsOf, goalText, doneWords, sendsAway, meterWords, readyIn, readyWords } from '../core/goals.js';
import { lostToast, lostCard, bossName } from './lost.js';
import { setSwitch } from './switch.js';
import { waveSheet, waveBar, waveTitle, barTitle } from './wave.js';
import { shortLines, buyState, namedPlots } from './short.js';
import { trimBy } from './cardfoot.js';
import { foeCard, jamWords } from './foe.js';
import { bossBar } from './boss.js';
import { workerCard } from './worker.js';
import { contractDone, contractMissed, capitalSheet, capitalReadyWords, newsToast, lawOpenToast } from './capital.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
import { fmt, fmtDmg, fmtLive, sellsFor, perSecond, madeWords, oneOf, vaultCount, haveWords, modeState, darkGood, sellsNow } from './format.js';
import { heart } from './heart.js';
import { BADGE } from '../data/badges.js';
import { badgeBanner } from '../core/badges.js';
import { Flights, burst, stopBursts } from './coinburst.js';
import { calmMotion } from '../render/motion.js';
import { forInput } from './input-words.js';
import { padNow } from './gamepad.js';
const cap = s => s[0].toUpperCase() + s.slice(1);
/* Pixels the goal's tag stands above its building, on a stem, so its frame never covers the building it names. */
const GOAL_LIFT = 18;
export { fmt };
export { fmtLive };
const rate = n => fmtLive(n) + '/s';
/* On a stone pad's card once the town has its list-price towers: why a new one costs more (src/core/defense.js, crowdFactor). */
export const crowdLine = town => { const n = normalTowers(town); return n >= crowdOf(town) ? 'You have ' + n + ' towers here. Each new tower costs more.' : ''; };
/* A good's square, in its color (GOODS[g].color). */
const goodIcon = g => { const i = el('i', 'gicon' + (darkGood(GOODS[g].color) ? ' dark' : '')); i.style.background = GOODS[g].color || '#888'; return i; };

/* The toast when a research item ends: its name and level, and the vault's new heart count when it adds hearts. */
export function researchDoneWords(town, e) {
  const R = RESEARCH[e.id], walls = (R.effects || []).some(x => x.stat === 'vault');
  // hits, the Vault sheet's word for the count (clarity fix 8i: hearts, hits and breaks were three names), and "full",
  // since the heart beside it counts the hits left now (Evaluation 3 fix 3b item 2: "can take 31 hits now" beside a 26)
  return R.name + ' level ' + e.level + ' is done.' + (walls ? ' A full ' + ((town.def && town.def.store) || 'vault') + ' takes ' + vaultMax(town) + ' hits now.' : '');
}

export function mountPlay(root, game, viewApi, shell = {}) {
  const town = game.town, ui = el('section', 'play'); ui.id = 'play-ui';
  // the coin bar
  const hud = el('header', 'hud');
  const coins = el('div', 'coins'); coins.id = 'coins';
  const coinIcon = el('span', 'coin'), coinNum = el('b'), inc = el('span', 'inc');
  coins.append(coinIcon, coinNum, inc);
  coins.setAttribute('role', 'button'); coins.tabIndex = 0; // tap the coins: where they come from
  // a lump of coins flies to the counter, which shows the purse less the coins still in flight (Juice part 3)
  const flights = new Flights(), pageNow = () => performance.now() / 1000;
  const paintCoins = () => setText(coinNum, fmtLive(Math.max(0, town.coins - flights.pending(pageNow()))));
  const bump = () => coinIcon.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 180 });
  const coinsFrom = (amount, x, y) => {
    if (!(amount > 0) || game.catching || document.hidden || calmMotion() || !ui.isConnected) return;
    const to = coinIcon.getBoundingClientRect();
    if (burst(flights, amount, x, y, to, pageNow(), bump)) paintCoins();
  };
  // the place bar (owner rule: the top bar never grows with the towns): the town's name, Map (every town, alerts, towns
  // to start) and one back button to the last place in play, so two places are one tap apart
  const place = el('div', 'place'); place.id = 'placeBar';
  const name = el('div', 'townname', town.def.name);
  const mapBtn = el('button', 'btn small', 'Map'); mapBtn.id = 'mapBtn'; mapBtn.hidden = true;
  // no 3D view: no map to fly over, so Map lists the places instead
  mapBtn.addEventListener('click', () => { if (shell.map && shell.view) shell.map(); else openPlaces(); });
  const backBtn = el('button', 'btn small backbtn'); backBtn.id = 'backBtn'; backBtn.hidden = true;
  // its name clips in a span of its own, so the button can show its dot on its corner as every button does (clarity fix
  // 8aj: the dot sat inside the button, since the whole button clipped its name)
  const backName = el('span', 'bname'); backBtn.append(backName);
  backBtn.addEventListener('click', () => { const b = game.back; if (b && shell.go) shell.go(b); });
  place.append(name, mapBtn, backBtn);
  const paintPlace = () => {
    const b = game.back, next = nextTowns(game);
    if (backBtn.hidden !== !b) backBtn.hidden = !b;
    setText(name, town.def.short || town.def.name); // the short name, as the map and the back button say it (review of 2026.11.19-4), so all three fit on a phone
    if (b) { const s = TOWNS[b].short || TOWNS[b].name; setText(backName, s); if (backBtn.dataset.town !== b) { backBtn.dataset.town = b; backBtn.setAttribute('aria-label', 'Back to ' + s); } backBtn.classList.toggle('dot', !!needsYou(game, b)); }
    const show = mapOpen(game); if (mapBtn.hidden !== !show) mapBtn.hidden = !show;
    // one source with the map's labels and the goal strip (needsYou, clarity fix 5)
    mapBtn.classList.toggle('dot', mapDot(game, town.id));
  };
  /* Two long names ("Thunder Mesa" beside "Copper Gulch") cut short on a phone: the place bar drops to a smaller type
     first, and clips only if that is not enough (clarity fix 8p). Decided once per name pair and width, with the small
     type off while it measures, so it never flips back and forth. */
  let placeSig = '';
  const fitPlace = () => {
    const sig = name.textContent + '|' + (backBtn.hidden ? '' : backBtn.textContent + backBtn.className) + '|' + mapBtn.hidden + '|' + left.clientWidth;
    if (sig === placeSig) return; placeSig = sig;
    place.classList.remove('tight');
    if ((!name.hidden && name.scrollWidth > name.clientWidth + 1) || (!backBtn.hidden && backName.scrollWidth > backName.clientWidth + 1)) place.classList.add('tight');
  };
  const store = town.def.store || 'vault'; // what raiders ride for here: the vault, or an outpost's stockpile
  // the wave: its number, the vault's strength, and the countdown with a button to call it early
  const wave = el('div', 'wave'); wave.id = 'wave';
  // the wave number opens the raiders card (the next wave's raiders left the bar, owner 2026-11-19), the vault bar its strength
  const waveNum = el('b'), vault = el('span', 'vnum'), waveInfo = el('span', 'winfo'); // the vault as hits left of its full strength, "20/20" (review of 2026.11.20-13: the bar read as a countdown)
  const waveBtn = el('button', 'wavebtn'); waveBtn.id = 'waveBtn'; waveBtn.append(waveNum);
  const vaultBtn = el('button', 'vaultbtn'); vaultBtn.id = 'vaultBtn'; vaultBtn.append(heart(), vault); // a heart and the hits it can take, the same at every place (review of 2026.11.20-14: the small "Vault" and "Stock" read as gold) // tap it: the vault's strength explained. Its name over the bar says what the bar is (review of 2026.11.20-12: a strongbox icon and a green bar with no word read as nothing; review of 2026.11.19-14 had added the icon)
  vaultBtn.setAttribute('aria-label', 'Hits the ' + store + ' can take');
  const call = el('button', 'btn small call', 'Call now'); call.id = 'callWave';
  call.addEventListener('click', () => {
    const r = call.getBoundingClientRect(), b = callEarly(game, town);
    if (b > 0) { coinsFrom(b, r.left + r.width / 2, r.top + r.height / 2); toast('Wave called early. You got ' + fmt(b) + ' bonus coins.', 2500); }
  });
  // the vault's heart first at every place, so the timer sits right after the wave it counts down to (clarity fix 8an:
  // "Wave 4 ♥ 25 in 0:49" read as 25 raiders in 49 seconds; 8af did this for a won outpost)
  wave.append(vaultBtn, waveBtn, waveInfo, call);
  // Pause stops the whole game; Hold waves keeps the town working but the next wave waits
  const ctl = el('div', 'hudrow');
  const pause = el('button', 'btn small', 'Pause'); pause.id = 'pauseBtn';
  const hold = el('button', 'btn small', 'Hold waves'); hold.id = 'holdWaves';
  // only touch the page when something changed (rewriting the same text still costs a layout)
  const setText = (n, s) => { if (n.textContent !== s) n.textContent = s; };
  let ctlSig = '';
  const paintCtl = () => {
    const p = viewApi.paused(), bar = waveBar(town.waves, town.won), h = bar.hold, sig = p + ',' + h + ',' + !!town.won;
    if (sig === ctlSig) return; ctlSig = sig;
    setText(pause, p ? 'Resume' : 'Pause'); pause.setAttribute('aria-pressed', String(p)); banner.hidden = !p;
    setText(hold, bar.button); hold.setAttribute('aria-pressed', String(h)); hold.classList.toggle('on', h);
  };
  pause.addEventListener('click', () => { viewApi.pause(!viewApi.paused()); paintCtl(); });
  hold.addEventListener('click', () => { setHold(game, town, !town.waves.hold); paintCtl(); });
  ctl.append(pause, hold);
  const banner = el('div', 'pausedbanner', 'Paused'); banner.id = 'pausedBanner'; banner.hidden = true;
  // the goal strip (src/core/goals.js): one short goal at a time through the first half hour; tap it to point again
  const goal = el('button', 'goal'); goal.id = 'goal'; goal.hidden = true;
  const goalTag = el('span', 'glabel', 'Goal'), goalWords = el('span', 'gtext');
  // a save that holds the waves carries its own small Hold waves button (clarity fix 8x; holdStep in src/core/goals.js).
  // A part of the strip's button, so a tap on it holds instead of pointing
  const goalHold = el('span', 'ghold', 'Hold waves'); goalHold.id = 'goalHold'; goalHold.setAttribute('role', 'button'); goalHold.hidden = true;
  goal.append(goalTag, goalWords, goalHold);
  const mark = el('div', 'goalmark'); mark.id = 'goalMark'; mark.hidden = true;
  // a goal on the board opens the card of what it names, so an upgrade's price shows as have / need there (clarity fix
  // 3b part 2: "Tap the Rolling Mill and upgrade it to level 5" had no count, and a count beside the level was read as one
  // number in two reviews); a goal on a button only points at it again
  // What the goal names on the board: its lot ({ plot }) or its pad ({ spot }), else null. A tap on the strip opens it,
  // and a controller's box starts on it (Controller hints item 2: the goal said "Pick the Lumber Camp" while the box
  // started on the pad nearest the middle, far from it).
  const goalThing = () => {
    const at = goalCur && typeof goalCur.at === 'function' && doneFor <= 0 ? goalCur.at(goalContext(game, town)) || {} : {}, s = at.spot ?? at.tower;
    if (at.plot && BUILDINGS[at.plot] && town.def.buildings.includes(at.plot)) return { plot: at.plot };
    if (s !== null && s !== undefined && !at.el) return { spot: s };
    return null;
  };
  goal.addEventListener('click', e => {
    if (e.target && e.target.closest && e.target.closest('#goalHold')) { if (!town.waves.hold) hold.click(); return; }
    const g = goalThing();
    if (g && g.plot) { open(g.plot); return; }
    if (g) { openSpot(g.spot); return; }
    mark.classList.remove('ping'); void mark.offsetWidth; mark.classList.add('ping');
  });
  // the boss bar (src/ui/boss.js) at the foot of the column, so showing it moves nothing above it; a tap opens the boss's card
  const boss = bossBar(town, { store, onTap: id => openFoe(id) });
  const left = el('div', 'hudleft'); left.append(place, wave, ctl, goal, boss.el); paintPlace();
  // side buttons under the coins: Goods and Menu open slide-up sheets
  const side = el('div', 'side');
  const goodsBtn = el('button', 'btn small', 'Goods'); goodsBtn.id = 'goodsBtn'; goodsBtn.hidden = true;
  const menuBtn = el('button', 'btn small', 'Menu'); menuBtn.id = 'menuBtn';
  const labBtn = el('button', 'btn small', 'Research'); labBtn.id = 'researchBtn'; labBtn.hidden = true;
  // the time left sits on a small second line, so the side column keeps its width (the 2026.11.20-2 screenshots:
  // "Research · 13 sec" pushed the column over Call now on a phone)
  const labLeft = el('small', 'btime'); labLeft.hidden = true; labBtn.append(labLeft);
  const perksBtn = el('button', 'btn small', 'Perks'); perksBtn.id = 'perksBtn'; perksBtn.hidden = true;
  const autoBtn = el('button', 'btn small', 'Auto'); autoBtn.id = 'autoBtn'; autoBtn.hidden = true;
  // Call to arms: its fight or its wait on a small fixed-width second line, like Research's time
  const armsBtn = el('button', 'btn small', ARMS_NAME); armsBtn.id = 'armsBtn'; armsBtn.hidden = true;
  const armsLeft = el('small', 'btime'); armsLeft.hidden = true; armsBtn.append(armsLeft);
  const paintArms = () => {
    if (armsBtn.hidden) return;
    const a = town.arms || { t: 0, cd: 0 }, s = armsClock(town);
    setText(armsLeft, s); if (armsLeft.hidden !== !s) armsLeft.hidden = !s;
    if (armsBtn.classList.contains('on') !== a.t > 0) armsBtn.classList.toggle('on', a.t > 0);
  };
  side.append(goodsBtn, labBtn, perksBtn, autoBtn, armsBtn, menuBtn);
  const right = el('div', 'hudright'); right.append(coins, side);
  hud.append(left, right);
  // the goods strip along the bottom (owner rule: you can always see how much of each good you have); tap one for Goods
  const strip = el('div', 'goodstrip'); strip.id = 'goodsStrip'; strip.hidden = true;
  let stripSig = '', stripNums = {}, room = 0, viewW = innerWidth, powerNum = null, powerChip = null;
  /* Power on the strip once the town makes it (review of 2026.11.20-11: power was never on the strip): what the grid
     makes, red when the workshops want more. Tap it for the building that makes it. */
  const gridMaker = () => Object.keys(BUILDINGS).find(id => BUILDINGS[id].town === town.id && isGrid(BUILDINGS[id].makes) && town.level(id) > 0) || null;
  const tagTr = new WeakMap(); // the transform each level tag was last given, so a still tag is not written again
  const paintStrip = () => {
    const gm = gridMaker(), { list, more } = stripFit(town, (room || (room = stripRoom(strip))) - (gm ? 1 : 0)), s = list.join() + '+' + more + '/' + room + (gm || ''); // room: kept by measure(). The tower goods always show, and the more box only fits in a free place
    if (s !== stripSig) {
      stripSig = s; stripNums = {}; strip.hidden = !list.length && !gm; powerNum = powerChip = null;
      strip.replaceChildren(...list.map(g => {
        const b = el('button', 'goodchip'); b.dataset.good = g; b.title = GOODS[g].name;
        const n = el('b'); b.append(goodIcon(g), el('span', 'gname', GOODS[g].name), n); stripNums[g] = n;
        b.addEventListener('click', () => openGoods(g));
        return b;
      }));
      // no free place (the tower goods fill the room): the more box sits on the strip's top edge, so no good is hidden
      // without a way to it (review of 2026.11.19-14: six tower goods on a phone hid Tools with no more box). In one row
      // (a phone turned sideways) it stays inline.
      if (gm) {
        const g = BUILDINGS[gm].makes; powerChip = el('button', 'goodchip powerchip'); powerChip.dataset.good = g; powerChip.id = 'stripPower'; powerChip.title = GOODS[g].name;
        powerChip.append(goodIcon(g), el('span', 'gname', GOODS[g].name), powerNum = el('b'));
        powerChip.addEventListener('click', () => open(gm)); strip.append(powerChip);
      }
      // it names what it opens (clarity fix 8bb: "1 more" did not say more of what)
      if (more) { const m = el('button', 'morechip', more + (more === 1 ? ' more good' : ' more goods')); m.id = 'stripMore'; m.addEventListener('click', () => openGoods()); strip.append(m); }
    }
    if (powerNum) { const gr = gridOf(town); setText(powerNum, fmtLive(Math.floor(gr.made + 1e-9))); const low = gr.share < .999; if (powerChip.classList.contains('low') !== low) { powerChip.classList.toggle('low', low); powerChip.title = GOODS[BUILDINGS[gm].makes].name + (low ? ', short' : ''); } }
    // the red count says it is short (review of 2026.11.23-9), and the chip keeps the name the cards use, Power (clarity fix 8i: "Low power 6" beside "Town power 6 / 9")
    for (const [g, n] of Object.entries(stripNums)) setText(n, fmtLive(Math.floor((town.goods[g] || 0) + 1e-9)));
    // a boom or bust (src/core/market.js): a small arrow in the chip's corner, so the chip keeps its size
    // the arrow points the way the price is now, as the Goods row's line does (clarity fix 8k: a boom over a good sold
    // low showed an up arrow on the strip beside "Price still down")
    const bm = boomNow(game);
    for (const [g, n] of Object.entries(stripNums)) {
      const c = n.parentNode, want = bm && bm.good === g ? (saturation(game, g) * bm.f >= 1 ? 'boom' : 'bust') : '';
      if ((c.dataset.ev || '') === want) continue;
      c.dataset.ev = want; c.classList.toggle('boom', want === 'boom'); c.classList.toggle('bust', want === 'bust');
      c.title = GOODS[g].name + (want === 'boom' ? ', boom' : want === 'bust' ? ', bust' : '');
    }
  };
  // tags over the plots
  const tags = el('div', 'tags'), tag = {};
  for (const id of Object.keys(town.def.board.plots)) { const t = el('button', 'tag'); t.append(el('span', 'tl')); t.dataset.plot = id; t.addEventListener('click', () => open(id)); tags.append(t); tag[id] = t; }
  // tower spots get tags only in the list view (no 3D); on the board their stone pads are tapped
  const spotTags = town.def.board.spots.map((_, i) => { const t = el('button', 'tag spot'); t.hidden = true; t.addEventListener('click', () => openSpot(i)); tags.append(t); return t; });
  // the building card
  const card = el('div', 'card'); card.id = 'card'; card.hidden = true;
  // a card with more below its edge darkens its foot, as a sheet does (clarity fix 8l: the Glassworks card's last switch
  // sat half under its foot with nothing to say there was more); read on a scroll and four times a second
  // a pinned buy bar at the foot takes the shade above it; one higher up (rows below it, as on the Glassworks card) leaves
  // the shade at the foot, where the cut row is
  const cardMore = () => {
    const m = !card.hidden && card.scrollHeight - card.scrollTop - card.clientHeight > 4;
    // (a tower's upgrade choice is never pinned, so its card shades its foot: clarity fix 8u, the pick card on a short screen)
    const pin = m && card.querySelector(':scope > .buybar:not(.pathbar), :scope > .row:has(> #buy)');
    const atFoot = !!pin && pin.getBoundingClientRect().bottom >= card.getBoundingClientRect().bottom - 4;
    if (card.classList.contains('more') !== (m && !atFoot)) card.classList.toggle('more', m && !atFoot);
    if (card.classList.contains('morepin') !== (m && atFoot)) card.classList.toggle('morepin', m && atFoot);
  };
  card.addEventListener('scroll', cardMore, { passive: true });
  // a card whose rows run past its room is made a little shorter, so it stops at a row's edge and no row rests half under
  // its pinned price bar (clarity fix 8v: Hire foreman and Makes sat half under it on short screens). Once a card, size
  // and content; a card the player has scrolled is left alone
  let trimKey = '';
  const trimCard = () => {
    const pin = !card.hidden && card.querySelector(':scope > .buybar:not(.pathbar), :scope > .row:has(> #buy)');
    const sig = () => !card.hidden ? openId + ':' + innerWidth + 'x' + innerHeight + ':' + card.scrollHeight + ':' + card.childElementCount + ':' + hudTop + ',' + hudTopL + ',' + sideBot : '';
    if (sig() === trimKey) return;
    // measured untrimmed (a card that runs past its room has the same scroll height either way, so the key holds)
    if (card.style.maxHeight) card.style.maxHeight = '';
    trimKey = sig();
    if (card.hidden || card.scrollTop > 2 || card.scrollHeight - card.clientHeight <= 4) return;
    // with no pinned bar (a tower's upgrade pick) the card stops at a line's edge at its own foot (clarity fix 8af)
    const c = card.getBoundingClientRect(), line = pin ? pin.getBoundingClientRect().top : c.bottom - parseFloat(getComputedStyle(card).borderBottomWidth);
    // the lines shift down by the cut, so the bar's top lands in the gap between the line it cut and the one before
    // at a card's own foot a tappable row or switch is one line, box and all (clarity fix 8an)
    const cut = trimBy(card, pin, line, !pin, pin ? null : 'button, .switch');
    if (cut > 0 && c.height - cut >= 140) card.style.maxHeight = Math.round(c.height - cut) + 'px';
  };
  ui.append(tags, hud, strip, card, mark, banner);
  root.append(ui);
  requestAnimationFrame(placeToasts); // a toast from the switch here came before this top bar
  const sheets = createSheets(ui, { onOpen: () => { close(); requestAnimationFrame(placeToasts); } });
  const openGoods = (focus = null) => { lookGoods(town, game); goodsBtn.classList.remove('dot'); sheets.open('goods', titled('Goods'), goodsSheet(game, town, typeof focus === 'string' ? focus : null)); };
  const menuCtx = { game, audio: shell.audio || null, view: shell.view || null, toast, leave: shell.leave || (() => {}), onHelp: shell.onHelp || (() => {}), reopen: () => openMenu() };
  const openMenu = () => sheets.open('menu', 'Menu', menuSheet(menuCtx));
  // every sheet that acts on one place names it (owner, 2026-11-22: "is research empire wide or town specific?")
  const here = () => (town.def && (town.def.short || town.def.name)) || town.id;
  const titled = name => name + ' · ' + here();
  const researchIn = id => { sheets.close(); if (shell.go && shell.go(id) && window.CG && window.CG.play) window.CG.play.openResearch(); };
  const openResearch = () => sheets.open('research', titled('Research'), researchSheet(game, town, researchIn));
  const openAuto = () => { (game.shared.seen ||= {})['auto:sheet'] = true; autoBtn.classList.remove('dot'); sheets.open('auto', titled('Auto'), autoSheet(game, town, () => openResearch())); };
  const openArms = () => sheets.open('arms', titled(ARMS_NAME), armsSheet(game, town));
  const openPerks = () => { lookPerks(town); perksBtn.classList.remove('dot'); sheets.open('perks', titled('Perks'), perksSheet({ game, town, leave: shell.leave || (() => {}) })); };
  const openIncome = () => sheets.open('income', 'Income · All your towns', incomeSheet(income)); // one purse: the sheet names its scope (clarity fix 8b) // its rows say a second or a minute (fresh-eyes read of 2026.11.24-11)
  const openFound = id => sheets.open('found', TOWNS[id].name, foundSheet(game, id, to => { sheets.close(); toast(TOWNS[to].name + ' is open.', 3000); if (shell.go) shell.go(to); }));
  const openCapital = () => sheets.open('capital', 'The Capital', capitalSheet(game, toast));
  const openPlaces = () => sheets.open('places', 'Map', placesSheet(game, { go: id => { sheets.close(); if (shell.go) shell.go(id); }, found: id => openFound(id), capital: openCapital }));
  // the Airfield (Thunder Mesa): its sheet, with the highlight on it while the sheet is open (cleared in frame)
  const openAirfield = () => { sheets.open('airfield', AIR_TITLE, airSheet(game)); viewApi.select({ air: true }); };
  const openVault = () => sheets.open('vault', titled(store === 'vault' ? 'Vault' : 'Stockpile'), vaultSheet(town)); // names its place (review of 2026.11.23-11)
  coins.addEventListener('click', openIncome); coins.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') openIncome(); });
  vaultBtn.addEventListener('click', openVault);
  // the card's title is the bar's own wave name, kept up while it is open (one state, one source; clarity fix 8i)
  const openWave = () => sheets.open('wave', () => waveTitle(town), waveSheet(town));
  waveBtn.addEventListener('click', openWave);
  goodsBtn.addEventListener('click', () => openGoods()); menuBtn.addEventListener('click', openMenu); labBtn.addEventListener('click', openResearch); autoBtn.addEventListener('click', openAuto); armsBtn.addEventListener('click', openArms); perksBtn.addEventListener('click', openPerks);

  let openId = null, why = false, whyStat = null; // the number tapped on the open card, explained under it
  let showWhy = false; // set by a tap that opens a breakdown: the card scrolls it into view once, above the pinned row
  /* Bring a breakdown just opened into view above the card's pinned Upgrade row (review of 2026.11.19-11: in landscape
     the Damage breakdown opened under the cost row). Its top stays in view when it is taller than the room. */
  function showAbovePin(first, last = first) {
    showWhy = false;
    requestAnimationFrame(() => {
      if (!first.isConnected) return;
      const box = card.getBoundingClientRect(), pin = card.querySelector(':scope > .buybar:not(.pathbar), :scope > .row:has(> #buy)');
      const bottom = pin ? Math.min(box.bottom, pin.getBoundingClientRect().top) : box.bottom;
      // the top stays below the card's sticky title row (review of 2026.11.20-5: the Damage row sliced under it)
      const head = card.querySelector(':scope > .cardhead'), roof = head ? Math.max(box.top, head.getBoundingClientRect().bottom) : box.top;
      let top = first.getBoundingClientRect().top; const end = last.getBoundingClientRect().bottom;
      // the row and its breakdown do not both fit: the breakdown whole, down to its Total, the row above it under the
      // title (review of 2026.11.20-7: in landscape the Total sat under the cost bar)
      if (last !== first && end - top > bottom - roof - 4) top = Math.max(top, last.getBoundingClientRect().top);
      // taller than the room even so: its Total sits on the pinned bar and the first rows go under the title, since the
      // Total is the answer (clarity fix 8m: on a phone the Total sat half under the pinned cost)
      if (last !== first && end - top > bottom - roof - 4) { card.scrollTop += end - bottom; return; }
      let down = Math.min(end - bottom, top - roof - 4);
      // the breakdown whole with the row it opened from cut in half under the title: that row goes under the title whole,
      // since the breakdown and its Total say its number (Words theme 2 part 1b, 8bg item 1: "216 a hit" sliced in
      // why-old-land, over a breakdown that fit its room)
      if (last !== first && down > 0) {
        const f = first.getBoundingClientRect();
        if (f.top - down < roof && f.bottom - down > roof + 1) down = Math.max(down, Math.min(f.bottom - roof, top - roof));
      }
      if (down < 0 && top < roof) { card.scrollTop += top - roof - 4; return; } // already scrolled past it: back up to it
      if (down > 0) card.scrollTop += down;
    });
  }
  let foeUi = null; // the raider card while it is open (src/ui/foe.js)
  function open(id) {
    if (sheets.current) sheets.close();
    if (foeUi) { foeUi = null; card.classList.remove('foecard', 'gonefoe', 'workercard'); }
    openId = id; why = false; whyStat = null; card.hidden = false; paintCard();
    viewApi.select(id.startsWith('spot:') ? { spot: +id.slice(5) } : { plot: id }); // highlight it on the board while the card is open
  }
  function openSpot(i) { open('spot:' + i); }
  /* A raider's card (owner, 2026-11-22): it follows the raider live, with the ring on it, while the game runs. */
  function openFoe(id) {
    const f = town.waves.foes.find(x => x.id === id && x.hp > 0);
    if (!f) return false;
    if (sheets.current) sheets.close();
    openId = 'foe:' + id; why = false; whyStat = null; card.hidden = false;
    foeUi = foeCard(card, town, f, { store, onClose: () => close() });
    viewApi.select({ foe: id });
    return true;
  }
  /* A building's workers called to arms (the card follows the call and closes a moment after it ends). */
  function openWorker(id) {
    if (!(town.arms && town.arms.t > 0)) return false;
    if (sheets.current) sheets.close();
    openId = 'worker:' + id; why = false; whyStat = null; card.hidden = false;
    foeUi = workerCard(card, town, id, { onClose: () => close() });
    viewApi.select({ worker: id });
    return true;
  }
  function close() { openId = null; foeUi = null; card.hidden = true; card.classList.remove('foecard', 'gonefoe', 'workercard'); viewApi.select(null); }
  viewApi.onTap = hit => { if (hit && hit.worker !== undefined) { if (!openWorker(hit.worker)) close(); } else if (hit && hit.foe !== undefined) { if (!openFoe(hit.foe)) close(); } else if (hit && hit.air) openAirfield(); else if (hit && hit.plot) open(hit.plot); else if (hit && hit.spot !== undefined) openSpot(hit.spot); else close(); };

  // the card is rebuilt only when something on it changes, so a button is never swapped under a finger
  let sig = '', madeEl = null, usedEl = null;
  function paintCard(force = true) {
    if (!openId) return;
    if (foeUi) return; // painted from the frame (foeAcc)
    if (openId.startsWith('spot:')) return paintSpot(+openId.slice(5), force);
    const id = openId, b = BUILDINGS[id], L = town.level(id), g = GOODS[b.makes];
    const kept = Math.ceil((town.keep || {})[b.makes] || 0), keepOn = !(town.reserveOff || {})[b.makes];
    const wait = foremanOn(town, id) ? foremanWait(game, town, id) : null;
    const grid = gridOf(town), gridShort = L > 0 && (onGrid(id) || isGrid(b.makes)) && grid.share < .999;
    // a short workshop that makes none says so (review of 2026.11.19-8: "Makes 0 boilers a second")
    const made = L ? explainMade(town, id) : null, madeText = madeWords(made, b.rate, g, isGrid(b.makes)); // power as the workshops count it (review of 2026.11.20-4: "6 power a second" beside "need 9 power")
    if (madeEl && !why) setText(madeEl, madeText); // the rate moves as wagons come in: written in place, the card is not rebuilt for it
    // where the good goes in this town (review of 2026.11.20-12: "Makes 36 timber a second" beside a Timber count that
    // stayed at 84, the Sawmill used it), written in place like the rate
    const used = L && !isGrid(b.makes) ? usedBy(town, b.makes) : { ids: [] };
    const usedText = usedLine(used, g);
    if (usedEl) setText(usedEl, usedText);
    const now = [id, L, why, why ? madeText : !!(made && made.lacking), used.ids.join(), wait && wait.why + wait.good + downBy(wait), Math.round(grid.made * 10), Math.round(grid.want * 10), cost(town, id), town.coins >= cost(town, id), String(town.starved[id] || ''), missing(town, id).length, town.sell[b.makes], kept, keepOn, (town.goods[b.makes] || 0) + 1e-9 <= kept, hasForeman(town, id), foremanOn(town, id), canHire(town, id) && town.coins >= hireCost(town, id)].join();
    if (!force && now === sig) return;
    sig = now;
    card.replaceChildren();
    const head = el('div', 'cardhead');
    head.append(el('h2', null, b.name), el('span', 'lv', L ? 'Level ' + L : unlocked(town, id) ? 'Not built' : 'Locked'));
    const x = el('button', 'btn small close', 'Close'); x.addEventListener('click', close); head.append(x);
    card.append(head);
    const line = el('button', 'stat');
    line.append(el('span', null, L ? 'Makes' : 'Makes at level 1'), madeEl = el('b', null, madeText)); // what it really makes: less when short
    line.addEventListener('click', () => { why = !why; showWhy = why; paintCard(); });
    card.append(line);
    line.setAttribute('aria-expanded', String(why && !!L));
    if (why && L) card.append(explainBox(made));
    const ins = Object.entries(b.inputs), goodsIn = ins.filter(([k]) => !isGrid(k)); // power is not used up by each one, so it has its own line (review of 2026.11.20-12: "Each glass uses 2 sand and 1 power")
    if (goodsIn.length) card.append(el('p', 'uses', 'Each ' + oneOf(g) + ' uses ' + goodsIn.map(([k]) => fmt(uses(town, id, k)) + ' ' + GOODS[k].name.toLowerCase()).reduce((s, x, i, a) => s + (i ? (i === a.length - 1 ? ' and ' : ', ') : '') + x, '') + '.')); // "1 fuel, 1 aluminum and 1 wire" (fresh-eyes read of 2026.11.26-5)
    usedEl = null; if (usedText) card.append(usedEl = el('p', 'uses', usedText)); // what goes in, then where it goes
    // the tapped row stays in view above the pinned price, down to the line of where its goods go (review of
    // 2026.11.23-9: that last line sat under the pinned bar)
    if (why && L && showWhy) showAbovePin(line, card.lastElementChild);
    // goods shipped in from another town (src/core/economy.js, ship): where they come from, and what to do when short
    const imp = ins.map(([k]) => k).filter(k => ((town.def && town.def.imports) || []).includes(k));
    const fromName = g => { const t = TOWNS[GOODS[g].town]; return t ? t.short || t.name : 'another town'; };
    const makerOf = g => Object.values(BUILDINGS).find(x => x.makes === g && x.town === GOODS[g].town);
    // the power grid (Silver Falls): the Water Wheel says how much of its power the workshops use
    // power as have / need in whole numbers, one short line (review of 2026.11.19-14: four sentences and "8.4 power"),
    // red when short (review of 2026.11.19-7: power was named but never counted)
    if ((isGrid(b.makes) || onGrid(id)) && L) {
      const want = Math.ceil(grid.want - 1e-9), pr = el('p', 'uses powerline'), n = el('span', 'need' + (gridShort ? ' low' : ''), isGrid(b.makes) ? want + ' power' : Math.floor(grid.made + 1e-9) + ' / ' + want);
      pr.append(isGrid(b.makes) ? 'Buildings here need ' : 'Power ', n); card.append(pr); // the Wheel's Makes row shows what it makes
    }
    // the line above shows the shortage, so the warning only says what it does and what to upgrade
    // said for this card, not as a rule (review of 2026.11.20-12: the same sentence on every card read like a manual)
    if (gridShort) card.append(el('p', 'warn', isGrid(b.makes) ? 'Upgrade it so they run at full speed.' : 'Not enough power, so it works slower. Upgrade the ' + BUILDINGS[town.def.buildings.find(x => isGrid(BUILDINGS[x].makes))].name + '.'));
    const shortImp = imp.filter(g => (town.goods[g] || 0) < uses(town, id, g));
    // where shipped goods come from, unless the short warning below says it (review of 2026.11.20-11: "Bricks come by
    // wagon" beside "Not enough bricks" on the Boiler Shop)
    if (imp.length && !(town.starved[id] && L && shortImp.length && !gridShort && town.starved[id] !== 'towers')) card.append(el('p', 'uses', 'Gets ' + imp.map(g => GOODS[g].name.toLowerCase()).join(' and ') + ' from ' + fromName(imp[0]) + '.')); // what it does (clarity fix 8w: "Wire comes by wagon from Silver Falls" narrated, and "Wire from Silver Falls" read as a fragment)
    if (gridShort) { /* said above */ }
    else if (town.starved[id] === 'towers' && L) {
      // held back by the tower reserve (src/core/economy.js, WORKSHOP): the yard has the input, the towers come first
      const g0 = Object.keys(b.inputs).find(g => (town.goods[g] || 0) - ((town.keepUse || {})[g] || 0) < uses(town, id, g)) || Object.keys(b.inputs)[0];
      // a long stall names the building that would make more (clarity fix 6: the Ridge's Steel Mill was held for its
      // pig iron behind a Blast Furnace at level 3)
      const st = stallOf(game, town, id), fix = st && st.good === g0 ? stallFix(game, town, st) : '';
      card.append(el('p', 'warn', 'Your towers get the ' + GOODS[g0].name.toLowerCase() + ' first. ' + (fix ? fix + ' to make more.' : 'This runs again when there is more.')));
    }
    else if (town.starved[id] && L && shortImp.length) {
      // the town that makes it may not have built its maker yet: then the line says to build it
      const g0 = shortImp[0], mk = makerOf(g0), src = game.towns[GOODS[g0].town], mid = mk && Object.keys(BUILDINGS).find(k => BUILDINGS[k] === mk);
      const mkName = (mk || { name: 'workshop' }).name, act = src && mid && !src.level(mid) ? 'Build ' + aName(mkName) : 'Upgrade the ' + mkName;
      card.append(el('p', 'warn', 'Not enough ' + GOODS[g0].name.toLowerCase() + '. ' + act + ' in ' + fromName(g0) + '.'));
    }
    else if (town.starved[id] && L) {
      // named, from the same place as the strip and the Goods sheet (clarity fix 6: "It ran out of materials" named nothing)
      const g0 = shortInput(town, id), mk = g0 && stallMaker(game, town, g0), fix = mk ? stallFix(game, town, { good: g0, maker: mk }) : '';
      card.append(el('p', 'warn', g0 ? 'Not enough ' + GOODS[g0].name.toLowerCase() + '. ' + (fix ? fix + '.' : '') : 'It ran out of materials.'));
    }
    const miss = missing(town, id);
    if (miss.length) card.append(el('p', 'warn', 'Unlocks when ' + miss.map(m => 'the ' + BUILDINGS[m.id].name + ' reaches level ' + m.level).join(' and ') + '.'));
    const row = el('div', 'row sellrow');
    const c = cost(town, id), buy = el('button', 'btn primary buy');
    buy.id = 'buy'; buy.textContent = L ? 'Upgrade' : 'Build';
    const bcost = el('div', 'buybar'); bcost.append(costRow({ coins: c, goods: {} }));
    buy.disabled = !!miss.length || town.coins < c;
    buy.addEventListener('click', () => { if (build(game, town, id)) paintCard(); });
    row.append(buy);
    const mode = sellMode(town, b.makes), selling = mode !== 'off', sell = setSwitch(el('button', 'btn small'), 'Sell spare ' + g.name.toLowerCase(), modeState(mode), selling); // one line, under Upgrade when both do not fit (.sellrow); the Goods sheet picks Skip busts or Booms only
    sell.id = 'sell';
    sell.title = cap(sellsFor(paysEach(game, town, b.makes)));
    sell.addEventListener('click', () => { setSellMode(town, b.makes, selling ? 'off' : 'always'); paintCard(); });
    bcost.append(row); card.append(bcost);
    // the Sell switch sits under the pinned bar, away from the price, so the price reads as Upgrade's alone (review of
    // 2026.11.19-13: "401 / 12 coins" sat above both Upgrade and Sell), with the tower reserve's switch beside it
    const kr = el('div', 'row keeprow switchrow');
    if (!isGrid(b.makes)) kr.append(sell); // power is never sold
    if (L && selling && Object.entries(TOWERS).some(([k, t]) => towerIn(town, k) && (t.goods[town.id] || {})[b.makes])) {
      const ks = setSwitch(el('button', 'btn small'), 'Save ' + g.name.toLowerCase() + ' for towers', keepOn ? 'On' : 'Off', keepOn); // its good named, since the Goods sheet's Save for towers picks how much for the whole town (clarity fix 8a) // one name with the Goods sheet (review of 2026.11.20-15)
      ks.id = 'keepTowers';
      ks.addEventListener('click', () => { setReserve(town, b.makes, !keepOn); paintCard(); });
      kr.append(ks);
    }
    if (kr.children.length) card.append(kr);
    // what the two switches do together now, in one line under them (fix 3c item 5, sellsNow)
    if (kr.querySelector('#keepTowers')) { const sn = el('p', 'uses sellsnow', sellsNow({ mode, have: town.goods[b.makes] || 0, kept, keepOn })); sn.id = 'sellsNow'; card.append(sn); }
    // a foreman: hired once the building reaches level 10, then it buys levels by itself until switched off
    if (L >= FOREMAN_LEVEL || hasForeman(town, id)) {
      const fr = el('div', 'row keeprow');
      if (!hasForeman(town, id)) {
        const h = el('button', 'btn small', 'Hire foreman'); h.id = 'hireForeman'; // its price as have / need beside it (review of 2026.11.19-13)
        // what a foreman does, in a few words (review of 2026.11.20-7: Hire foreman alone did not say)
        // its own line, never wrapped beside the price; "Hire" first, so it never reads as one already working
        // (Evaluation 3 fix 3b item 3: "A foreman upgrades this building for you." above Hire foreman). The button's row
        // comes first and the line after it, so a card cut at its fold never shows the line without the button (fix 3g
        // item 3: "Hire a foreman..." stood last above a phone's fold, its button under it)
        fr.append(costRow({ coins: hireCost(town, id), goods: {} }));
        h.disabled = town.coins < hireCost(town, id);
        h.addEventListener('click', () => { if (hireForeman(game, town, id)) paintCard(); });
        fr.append(h);
        card.append(fr, el('p', 'uses', 'Once hired, a foreman upgrades this building for you.'));
      } else {
        const on = foremanOn(town, id);
        fr.append(el('span', 'uses', !on ? '' : wait ? waitText(wait) : 'Upgrades to level ' + (L + 1) + ' when you have ' + fmt(cost(town, id) / SHARE) + ' coins.'));
        const sw = setSwitch(el('button', 'btn small'), 'Foreman upgrades', on ? 'On' : 'Off', on); sw.id = 'foremanSwitch'; // says what it does (review of 2026.11.20-3: "Foreman · On" said nothing)
        sw.addEventListener('click', () => { setForeman(town, id, !on); paintCard(); });
        fr.append(sw);
        card.append(fr);
      }
    }
  }

  /* Why a working foreman is not buying (src/core/foremen.js, foremanWait), in plain words (foremanLine, src/ui/explain.js). */
  const downBy = w => (w && w.why === 'flooded' ? Math.min(99, Math.max(1, Math.round((1 - saturation(game, w.good)) * 100))) + '%' : '');
  const waitText = w => foremanLine(w.why, GOODS[w.good].name.toLowerCase(), downBy(w));

  let armed = null; // a path tapped once, waiting for the second tap
  /* A cost as a row: the coins, then each good with its square, each "have / need", red when short (review 2026-11-18:
     coins showed only a price). The coins cell keeps up with the purse 5 times a second (paintCoinCosts), so the card is
     not rebuilt for it. */
  const coinCost = need => fmt(need) + ' coins'; // the price first, what you have under it (review of 2026.11.20-14: "400 / 12 coins" read as 400 out of 12) // one have / need form on every card, the path bar too (review of 2026.11.20-9: the path bar's price-first form was the odd one out) // lead: the price first, after "Each path costs" (review of 2026.11.20-8: it read as a 9.99M price) // the purse as the top bar writes it
  const costRow = (c, lead = false) => {
    const r = el('span', 'costrow'), cc = el('span', 'need coinneed' + (town.coins + 1e-9 < c.coins ? ' low' : ''));
    const ct = el('span', 'nd', coinCost(c.coins)), ch = el('small', 'hv', haveWords(town.coins)); cc.append(ct, ch);
    cc.dataset.need = c.coins; if (lead) cc.dataset.lead = '1'; r.append(cc);
    for (const [g, n] of Object.entries(c.goods)) {
      const have = Math.floor((town.goods[g] || 0) + 1e-9), p = el('span', 'need goodneed' + (have < n ? ' low' : ''));
      p.dataset.good = g; p.dataset.need = n;
      const top = el('span', 'nd'); top.append(goodIcon(g), el('span', 'gname', fmt(n) + ' ' + GOODS[g].name.toLowerCase()));
      p.title = GOODS[g].name; p.append(top, el('small', 'hv hn', haveWords(have))); // the count as the goods strip writes it, kept up in place (paintCoinCosts)
      r.append(p);
    }
    return r;
  };
  const haveSig = c => Object.keys(c.goods).map(g => Math.floor(town.goods[g] || 0)).join('/') + ',' + (town.coins >= c.coins);
  // what the buy is short of, in one line (src/ui/short.js)
  const shortText = c => shortLines(game, town, c);
  // "You will have enough ... in about 4 seconds" is good news, so it reads in plain ink, not red (review 2026-11-18)
  const soon = s => s.startsWith('Enough ');
  // a short line's text with each building it names as a button that opens that building's card (Words theme 2 part
  // 2b1: "Upgrade the Rubber Farm" named a building with nothing that led to it)
  const linked = s => {
    const out = []; let i = 0;
    for (const h of namedPlots(town, s)) {
      if (h.at > i) out.push(s.slice(i, h.at));
      const b = el('button', 'goto', h.name); b.dataset.plot = h.id; b.addEventListener('click', e => { e.stopPropagation(); open(h.id); }); out.push(b);
      i = h.at + h.name.length;
    }
    if (i < s.length) out.push(s.slice(i));
    return out;
  };
  const bossWords = s => (s || '').replace('{boss}', 'the ' + bossName(town));
  function paintSpot(i, force) {
    const t = towerAt(town, i), pit = isPit(town, i), kinds = Object.keys(TOWERS).filter(k => towerIn(town, k) && fitsSpot(town, i, k));
    const shorts = t ? shortText(towerCost(town, t.kind, t.level)) : kinds.map(k => shortText(towerCost(town, k, 0)));
    const now = ['spot', i, t ? [t.kind, t.level, t.path, t.fork, whyStat, fmtDmg(towerStats(town, t).dmg), Math.ceil(jamLeft(t) - 1e-9)] : '', ...(t ? [canPay(town, towerCost(town, t.kind, t.level)), haveSig(towerCost(town, t.kind, t.level))] : kinds.map(k => canPay(town, towerCost(town, k, 0)) + towerOpen(town, k) + haveSig(towerCost(town, k, 0)))), JSON.stringify(shorts)].join();
    if (!force && now === sig) return;
    sig = now;
    card.replaceChildren();
    const head = el('div', 'cardhead');
    const x = el('button', 'btn small close', 'Close'); x.addEventListener('click', close);
    if (!t) {
      head.append(el('h2', null, pit ? 'Mortar pit' : 'Stone pad'), x); card.append(head);
      const cl = pit ? '' : crowdLine(town); if (cl) card.append(el('p', 'uses crowdline', cl)); // why the price is up (owner, 2026-11-20: more pads)
      if (pit && !kinds.some(k => towerOpen(town, k))) {
        card.append(el('p', 'uses', 'You can build a Mortar here at wave ' + TOWERS.mortar.opens + '.'));
        return;
      }
      for (const k of kinds) {
        const d = TOWERS[k], c = towerCost(town, k, 0), row = el('div', 'option'), shut = !towerOpen(town, k);
        const txt = el('div'); txt.append(el('b', null, d.name), el('span', null, bossWords(d.about)), shut ? el('small', null, 'You can build it at wave ' + d.opens) : costRow(c));
        if (!shut) for (const s of shortText(c)) { const m = el('small', soon(s) ? 'soon' : 'short'); m.append(...linked(s)); txt.append(m); }
        const go = el('button', 'btn small build', 'Build'); go.dataset.kind = k; go.disabled = shut || !canPay(town, c);
        go.addEventListener('click', () => { if (buildTower(game, town, i, k)) paintCard(); });
        row.append(txt, go); card.append(row);
      }
      return;
    }
    const d = TOWERS[t.kind], st = towerStats(town, t), p = t.path ? PATHS[t.kind][t.path] : null, fk = t.fork && FORKS[t.kind] ? FORKS[t.kind][t.fork] : null;
    // Sell sits in the card's head at every size: a Sell row over the pinned price was cut under it, in landscape
    // (review of 2026.11.20-15) and then on a phone for a level-20 tower (reviews of 2026.11.21-8 and -9)
    const sellHead = el('button', 'btn small sellhead', 'Sell '); sellHead.id = 'sellTowerHead'; // the coin square is the unit (review of 2026.11.21-2: "Sell 60" had none)
    sellHead.append(el('span', 'coin'), fmt(Math.floor(t.spent * SELL_BACK)));
    sellHead.addEventListener('click', () => { sellTower(game, town, i); paintCard(); });
    // a path or fork name says which tower it is too, as its tip card names the tower (review of 2026.11.24-2: "Brittle
    // Ice" on the card, "Frost Lens" on the tip card)
    // the tower's own name on top and its finish under it: a path's name over the pick read as a third choice (clarity
    // fix 8ab: "Brittle Ice" over "Level 19 Frost Lens" above Blizzard and Cold Snap)
    // two pieces that each stay whole, so a long finish drops under "Level 19", never past the card's edge
    // the finish is a gold badge with an upgrade mark, not a second name: "Cannon" over "Level 19 Heavy Cannon" read as
    // two towers (clarity fix 8af, the title's third flag, so the control changed and not the words)
    const lv = el('span', 'lv'); lv.append(el('span', '', 'Level ' + t.level));
    // every pick the tower took, each a badge of its own name, in the order taken: one badge with an up mark showed only
    // the last pick ("^^ Shockwave", the path's name gone) and the mark meant nothing to a new player (clarity fixes 8bd
    // item 5 and 8be item 5, the badge's third flag, so the control changed again: no mark, a badge a pick)
    for (const x of [p, fk]) if (x) { const fin = el('span', 'finish', x.name); fin.title = x.about ? bossWords(x.about) : x.name; lv.append(' ', fin); }
    const nm = el('div', 'namecol'); nm.append(el('h2', null, d.name), lv); // the level drops under a long name (review of 2026.11.23-6: the Sharpshooter card scrolled sideways on a phone)
    // a tower with picks has its level and badges on a line of their own under the name and buttons, the card's full
    // width, so two badges stay on one line (the 8bd fix's first shots: beside Sell and Close they stacked one under the
    // other, and in landscape the taller head pushed a stat under the price bar)
    if (fk || p) head.classList.add('picks');
    head.append(nm, sellHead, x); card.append(head);
    const stats = el('div', 'explain'), ex = explainTower(town, t), whyBox = [], statRow = {};
    // Damage, Shots and Range can be tapped: what makes the number shows under the list
    const line = (a, b, key) => {
      // statline: a stat with nothing to tap (Best against), laid out like the others in landscape
      const r = el(key ? 'button' : 'div', key ? 'statrow' : 'statline'); r.append(el('span', null, a), el('b', null, b)); stats.append(r);
      if (!key) return;
      statRow[key] = r;
      r.dataset.why = key; r.setAttribute('aria-expanded', String(whyStat === key)); r.classList.toggle('on', whyStat === key);
      r.addEventListener('click', () => { whyStat = whyStat === key ? null : key; showWhy = !!whyStat; paintCard(); });
    };
    // a Jammer's pulse stopped it (Radium Springs part 2b): first, with the seconds until it fires again
    if (jamLeft(t) > 0) line('Jammed', jamWords(jamLeft(t)));
    line('Damage', fmtDmg(ex.dmg.value) + ' a hit' + (st.poison || st.rot ? ' + ' + fmtDmg(st.poison || st.rot) + ' poison a second' : ''), 'dmg'); // in words like Shots (review of 2026.11.23-9: "105/s poison" beside "1.4 a second")
    if (st.rot) line('Poison lasts', 'Until the raider falls');
    // poison eats armor (M6a): from its level, and before it what the level brings
    if (st.eat) line('Poisoned raiders', eatWords(st.eat));
    else if (st.poison || st.rot) line('At level ' + EATS_ARMOR.from, 'Poison eats armor');
    if (st.hurt) line('Raiders low on health', hurtWords());
    if (st.rockets) line('Rockets', st.rockets + ' at once');
    if (st.pierce) line('Each bolt hits', 'Up to ' + st.pierce + ' raiders');
    if (st.barrage) line('Shells', st.barrage + ' in a row');
    // each label asks what its value answers (Words theme 2 part 1a: "Raiders it hits / Thrown back" and "Armor / Does
    // not stop it" read backwards)
    if (st.push) line('Each hit', 'Throws raiders back');
    if (st.arcs) line('Each spark hits', 'Up to ' + (st.arcs + 1) + ' raiders');
    if (st.bare) line('Against armor', 'Full damage');
    // the Tesla Coil's fork: Sky Hunter's airships first and harder, Ground Strike's road harder and no airships
    // each hit as a number: Sky Hunter's airship hit on its own row, Ground Strike's twice-as-hard hit in Damage (clarity
    // fix 8be item 3: "Damage 4.34K a hit" beside "3 times as hard" did not say which hit was which)
    // Sky Hunter's airship hit in the Damage row's own unit, under a label that is no verb (Words theme 2 part 2b1: "Hits
    // airships 13K damage" beside "Damage 4.34K a hit" read as unclear per hit or in all; "13K a hit" under "Hits
    // airships" read as Hits twice, fresh-eyes read of the 8be build)
    if (st.air) line(st.sky ? 'Against airships' : 'Hits airships', st.sky ? fmtDmg(st.dmg * st.sky) + ' a hit' : 'Yes');
    else if (d.air) line('Hits airships', 'No');
    if (st.sky) line('Aims at', 'Airships first');
    if (st.sharp) line('Aims at', 'The toughest raider');
    if (st.boss > 1) { const b = bossWords('{boss}'); line('Against ' + b, st.boss === 2 ? 'Twice the damage' : st.boss + ' times the damage'); }
    // a jammed tower fires none: the Jammed row at the top takes the Shots row's place until it fires again (Marks theme
    // 4 item 3: "Shots 239 a minute" under Jammed read as still firing, and "None while jammed" under it said the jam
    // twice). One row in, one row out, so the card keeps its height
    if (!(jamLeft(t) > 0)) line('Shots', shotsWord(st.rate), 'rate'); line('Range', reachWord(st.range, st.minRange), 'range');
    if (st.splash) line('Blast', blastWord(st.splash), 'splash');
    if (st.slow) line('Slows raiders', Math.round(st.slow * 100) + '%');
    if (st.fire) line('Burning ground', 'slows and hurts');
    if ((fk && fk.bestText) || d.bestText) line('Best against', bossWords((fk && fk.bestText) || d.bestText)); // a fork can change the job
    // no Path row after the fork: "Path · Heavy Cannon" was flagged in two reviews (2026.11.21-9, 2026.11.22-1); the model shows it
    card.append(stats);
    // each breakdown's last row names the stat it adds up, as the poison box's does, so it keeps its title when a short
    // card slides the tapped row under the card's head (Words theme 3 item 3: "Level 1 13 ... Total 72" with no Damage in
    // view, why-tower-land; in landscape the row and its breakdown do not both fit, and the breakdown whole wins)
    // only on a short landscape screen, where the row slides away: with the row in view above it, "Damage a hit 72" said
    // its "72 a hit" twice (the fresh-eyes read of this release, why-tower-phone)
    const totalOf = k => (shortLand() && WHY_TOTAL[k]) || 'Total';
    if (whyStat === 'dmg') { whyBox.push(explainBox(ex.dmg, { total: totalOf('dmg') })); if (ex.poison) whyBox.push(explainBox(ex.poison, { total: 'Poison a second' })); }
    else if (whyStat) whyBox.push(explainBox(ex[whyStat], { extra: { minRange: st.minRange }, total: totalOf(whyStat) }));
    card.append(...whyBox);
    // the breakdown opens right under its row, and the rows after it carry on below (review of 2026.11.20-6: under the
    // whole list it ran under the pinned cost bar, "Total 59" sliced)
    if (whyBox.length && statRow[whyStat]) {
      const rest = []; for (let n = statRow[whyStat].nextSibling; n; n = n.nextSibling) rest.push(n);
      if (rest.length) { const more = el('div', 'explain'); more.append(...rest); card.append(more); }
    }
    if (showWhy && whyBox.length) showAbovePin(statRow[whyStat] || whyBox[0], whyBox[whyBox.length - 1]); // from the tapped row (screenshot review of this release) // after the bar is in: see the end of paintSpot
    const c = towerCost(town, t.kind, t.level), row = el('div', 'row');
    // the main action stays at the card's bottom edge while the card scrolls (Evaluation 2, landscape): the path choice,
    // or the cost, what is short and the Upgrade button
    // the level-5 path and the level-20 fork (FORKS) are the same choice on the card: two sides, one price
    const forkUp = forkNext(t), choices = t.level + 1 === PATH_LEVEL ? PATHS[t.kind] : forkUp ? FORKS[t.kind] : null;
    const path = !!choices, bar = el('div', path ? 'buybar pathbar' : 'buybar');
    if (choices) {
      const ph = el('div', 'pathhead'), pt = el('div');
      // one name for both picks (review of 2026.11.23-9: "Pick an upgrade" against "Pick a path")
      pt.append(el('b', null, 'Pick an upgrade'), el('small', null, 'Can\'t be undone'));
      const pc = costRow(c, true); // one price above two Choose buttons (review of 2026.11.19-13), on its own row under Pick a path with no label (review of 2026.11.20-13: "Either path 9.99M / 2.31K coins" read as a cut-off label, and Bricks wrapped)
      // one price under Pick an upgrade, with no label: "Either one costs" (8u) and "Price for either" (8be item 4) were
      // each read as interface prose, so by the twice-flagged rule the label went; one price over two Choose buttons says it
      const pw = el('div', 'pathcost'); pw.append(pc);
      ph.append(pt, pw); bar.append(ph);
      // a pick that cannot be paid says what it needs on its own button (Words theme 2 part 1a: two gray Choose buttons
      // read as broken, with the reason only in the red have row above and a line under both sides)
      const bs = buyState(town, c), needWord = bs.word;
      for (const [key, P] of Object.entries(choices)) {
        const opt = el('div', 'option'), txt = el('div'); txt.append(el('b', null, P.name), el('span', null, bossWords(P.about)));
        const sure = armed && armed.spot === i && armed.path === key && Date.now() - armed.at < 4000;
        const go = el('button', 'btn small build', sure ? 'Tap again to choose' : needWord || 'Choose'); go.dataset.path = key; go.disabled = !bs.can;
        go.addEventListener('click', () => {
          if (armed && armed.spot === i && armed.path === key && Date.now() - armed.at < 4000) { armed = null; if (upgradeTower(game, town, i, key)) paintCard(); return; }
          armed = { spot: i, path: key, at: Date.now() }; paintCard();
          setTimeout(() => { if (armed && Date.now() - armed.at >= 4000) { armed = null; paintCard(); } }, 4100);
        });
        opt.append(txt, go); bar.append(opt);
      }
      head.after(bar); // too tall to pin on a short screen: the choice comes first, right under the name
    } else {
      // a gray Upgrade says what it needs, as the pick buttons do (fresh-eyes read of Words theme 2 part 1a: a level-1
      // Cannon's gray Upgrade had only a small red have for a reason)
      const bs = buyState(town, c), up = el('button', 'btn primary buy', bs.word || 'Upgrade'); up.id = 'buy'; up.disabled = !bs.can;
      up.addEventListener('click', () => { if (upgradeTower(game, town, i)) paintCard(); });
      bar.append(costRow(c));
      row.append(up);
    }
    // what the buy is short of sits in the card over the pinned bar, never in it, so the bar stays one price and one
    // button and covers no stat (reviews of 2026.11.21-7 to -9: in landscape the bar took half the card)
    const sh = shortText(c);
    // on a choice card the note sits under the price, beside the two gray Choose buttons it explains, not at the card's
    // foot under the stats (review of 2026.11.24-2: the Choose buttons looked gray with no reason in view)
    // on a short landscape screen the note sits in the pinned bar under the price, as a pick's does, and says only what
    // to upgrade, with its building button (Words theme 2 part 2b2: at the card's foot it lay below the fold, so a
    // landscape player saw a gray Need more and no line and no building button, fork-sky-land)
    const inBar = !path && shortLand();
    const lines = path ? el('div', 'pathnotes') : inBar ? el('div', 'buynotes') : card;
    // under both sides, so a Choose row never ends at a phone card's foot under its shade while a note sits above it
    // (clarity fix 8bb2 item 2: Shockwave's row cut at the foot); still in view of the gray buttons it explains
    if (path || inBar) bar.append(lines);
    // the first sentence (how long) and the rest (which building to upgrade) apart: a short landscape screen shows only
    // the first, so the note stays whole over the pinned price (2026.11.21-10)
    // in the landscape bar, beside the red haves that say what is short, only the buildings to upgrade, each a button
    // ("Upgrade the Rubber Farm"), so the bar keeps its height; with none to name, the first line as it is
    // the bar has room for one building (Words theme 3: two names took a third line over the landscape stats): the maker
    // of the good that comes in last, or never, which decides the wait; the full line on a phone or desk names the rest
    let ups = inBar ? [...new Map(sh.flatMap(s => namedPlots(town, s)).map(h => [h.id, h])).values()] : [];
    if (ups.length > 1) {
      const wait = s => (s.seconds === null ? Infinity : s.seconds), lastIn = shortfall(town, c).reduce((a, s) => (!a || wait(s) > wait(a) ? s : a), null);
      ups = ups.filter(h => lastIn && h.id === lastIn.maker).concat(ups).slice(0, 1);
    }
    if (inBar && sh.length) {
      const p = el('p', 'warn short');
      if (ups.length) { p.append('Upgrade the '); ups.forEach((h, j) => { if (j) p.append(' and the '); p.append(...linked(h.name)); }); }
      else p.append(...linked(sh[0]));
      lines.append(p);
    } else if (sh.length) for (const s of sh) { const p = el('p', soon(s) ? 'uses soon' : 'warn short'), k = s.indexOf('. ') + 1; if (k > 0) { const more = el('span', 'more'), first = el('span', 'first'); more.append(...linked(s.slice(k))); first.append(...linked(s.slice(0, k))); p.append(first, more); } else p.append(...linked(s)); lines.append(p); }
    // no line for goods kept for this buy (Words theme 2 part 1a: "Saving copper ore for this upgrade." was flagged a third
    // time, after "is kept for this upgrade, not sold"; the Goods sheet shows each good kept for towers, and a wait under
    // SOON seconds has no line since the have / need count rises as you watch)
    if (!path) {
      bar.append(row); card.append(bar);
      // on a short landscape screen a note that would sit half under the pinned price is left out: the red have in the
      // price says what is short (smoke: nothing half under the price bar, 2026.11.21-10)
      if (shortLand()) for (const p of card.querySelectorAll(':scope > p')) { const b = bar.getBoundingClientRect(), r = p.getBoundingClientRect(); if (r.height && r.bottom > b.top + 1) p.hidden = true; }
    }
  }

  // an order's or a contract's coins fly from the good's count on the goods strip, or the strip, or low in the middle
  const coinsFromGood = (amount, good) => {
    const n = !strip.hidden && stripNums[good] && stripNums[good].parentElement, b = n ? n.getBoundingClientRect() : !strip.hidden ? strip.getBoundingClientRect() : null;
    coinsFrom(amount, b && b.width ? b.left + b.width / 2 : innerWidth / 2, b && b.width ? b.top + b.height / 2 : innerHeight * .7);
  };
  // news from the road
  const onInput = () => { if (goalRaw != null) setText(goalWords, forInput(goalRaw, padNow())); if (toasts.el && toasts.up) toasts.el.textContent = forInput(toasts.up.text, padNow()); };
  addEventListener('cginput', onInput);
  const offs = [
    () => removeEventListener('cginput', onInput),
    game.bus.on('wave:start', e => { if (e.town === town.id && e.boss) toast('Wave ' + e.wave + '. The ' + bossName(town) + ' is coming. Stop it before it reaches the ' + store + '.', 4000, { kind: 'boss' }); }),
    // a boss's new stage says itself once, in the raider card's words, while the bar keeps the boss's name and shows the
    // stage as its picture (clarity fix 8n: the picture alone read as nothing; the fresh-eyes read of this release found
    // the words in the name's place read as a narrator and flipped the bar between a name and a sentence)
    // the line keeps off the boss itself and its health bar, where it is on screen as the line shows (clarity fix 8y: on a
    // phone "The crew jumped off" lay over the wagon's own bar)
    game.bus.on('stage', e => { if (e.town === town.id && STAGE_LINES[e.stage] && FOES[e.kind] && FOES[e.kind].boss) toast(STAGE_LINES[e.stage], 3000, { kind: 'boss', avoid: () => foeBox(shell.view, e.foe) }); }),
    // the boss toast goes when its wave ends, won or lost (clarity fix 8i: it stayed under the Wave 20 lost card)
    game.bus.on('wave:clear', e => { if (e.town === town.id) dropToasts('boss'); }),
    game.bus.on('charter:offer', e => { if (e.town === town.id && !isOutpost(town)) toast('You can sign the charter for ' + e.deeds + (e.deeds === 1 ? ' deed' : ' deeds') + '. Tap Perks.', 4000, { kind: 'here' }); }), // only where Perks shows (review of 2026.11.23-6: in Pine Hollow)
    game.bus.on('contract:done', e => { if (!game.catching) coinsFromGood(e.coins, e.good); if (!game.catching) toast(contractDone(e) + ' Tap Map, then Capital, to take another contract.', 5000, { kind: 'tomap' }); }),
    game.bus.on('contract:miss', e => { if (!game.catching) toast(contractMissed(e) + ' Tap Map, then Capital, to take another contract.', 5000, { kind: 'tomap' }); }),
    // only with the goal strip off: the strip already says the save with its count (fresh-eyes read of 2026.11.27-8: the
    // toast said it a second time over the map)
    // news on a town's shares (Market depth part 3b)
    game.bus.on('shares:news', e => { if (!game.catching) toast(newsToast(e), 4000, { kind: 'news' }); }),
    // a later pair of laws opens (M7, the top layer part 1); the first has its tip card
    game.bus.on('laws:open', e => { const w = lawOpenToast(e); if (w && !game.catching) toast(w, 5000, { kind: 'tomap' }); }),
    game.bus.on('capital:ready', e => { if (!game.catching && (game.shared.goals || {}).off) toast(capitalReadyWords(e), 5000); }),
    game.bus.on('order:done', e => { if (!game.catching) { coinsFromGood(e.coins, e.good); toast(orderDone(e, e.town === town.id), 4000); } }),
    // a boss falls here: its bounty flies from where it fell (Juice part 3)
    game.bus.on('kill', e => { if (e.town !== town.id || !FOES[e.kind] || !FOES[e.kind].boss) return; const p = shell.view && shell.view.projectFoe ? shell.view.projectFoe(e.foe) : null; coinsFrom(e.coins, p ? p.x : innerWidth / 2, p ? p.y : innerHeight / 2); }),
    game.bus.on('order:miss', e => { if (!game.catching && !e.gaveUp) toast(orderMissed(e, e.town === town.id), 5000); }),
    game.bus.on('arms:end', e => { if (e.town === town.id) toast('Your workers are back at work.', 2500); }),
    // a new badge (M7, Juice and extras part 5): a short banner, once the Badges card has been seen; the ones before it
    // are told by the card (the first two come together at Dry Creek's win, beside its won card: tools/badge-probe.js)
    game.bus.on('badge', e => { if (!game.catching && BADGE[e.id] && (game.shared.seen || {}).badges) toast(badgeBanner(e.id), 3500, { kind: 'badge' }); }),
    // not over the open Research sheet, whose rows already show it (review of 2026.11.23-9)
    // an item that adds hearts says so, since the heart count at the top jumps (clarity fix 10, review: "hearts above 20 with no reason")
    game.bus.on('research:done', e => { if (e.town === town.id && sheets.current !== 'research') toast(researchDoneWords(town, e), 3000, { kind: 'here' }); }),
    game.bus.on('research:new', e => { if (e.town === town.id && sheets.current !== 'research') toast('New research. Tap Research to see ' + RESEARCH[e.id].name + '.', 4000, { kind: 'here' }); }),
    game.bus.on('breach', e => {
      if (e.town === town.id) dropToasts('boss');
      // a town away that lost holds its own waves: say so wherever the player is (owner rule, 2026-11-17)
      if (e.held && game.catching) return; // time away: the Welcome back line lists it (src/main.js)
      if (e.held && !e.away && e.town === town.id) { showLost(); return; } // the boss got through here: a card, waves on hold
      if (e.held && game.towns[e.town]) { toast(lostToast(game.towns[e.town], e.town === town.id, game), 6000, { kind: 'lost' }); return; }
      if (e.town !== town.id) return;
      if (e.goods) toast('Raiders got through to the ' + store + ' and took a quarter of its goods.', 5000);
      else toast('Your ' + store + ' fell. Raiders took ' + fmt(e.lost) + ' coins and you went back two waves.', 5000);
    }),
  ];

  // the boss got through in the town in play: a plain card says what happened and what to do; one tap closes it
  function showLost() {
    const old = document.getElementById('lostCard'); if (old) old.remove();
    const c = lostCard(town, game), layer = el('div', 'newslayer'), card = el('div', 'newscard lostcard'), body = el('div', 'newsbody');
    layer.id = 'lostCard';
    for (const l of c.lines) body.append(el('p', null, l));
    const ok = el('button', 'btn primary', 'Got it'); ok.id = 'lostOk';
    ok.addEventListener('click', () => { layer.remove(); paintGoal(0); });
    card.append(el('b', 'newstitle', c.title), body, ok); layer.append(card); root.append(layer);
    paintCtl();
  }

  // the goal strip: a finished goal shows Done for a moment, then the next one comes in
  let goalId = null, goalCur = null, doneFor = 0;
  const towerGoalUp = () => !!(goalCur && goalCur.towerLv && doneFor <= 0); // the strip shows a goal that counts tower levels
  // a goal that saves coins adds have / need, written with the top bar; heldText changes the words once the waves are held
  // meter: the empire's next step counts a wave or deeds the same way (src/core/goals.js, nextStep)
  // a coin goal also says how soon it is ready if you save, at the empire's income over the last minute (clarity fix 2)
  let earnPer = 0;
  const needOf = g => g.need || g.saveNeed || 0; // a hold step shows its save's count (saveNeed) without being a coin goal for the bots
  const readyOf = g => { const w = readyWords(readyIn(town.coins, needOf(g), earnPer)); return w ? ', ' + w : ''; };
  /* The strip's step, then each fact as its own sentence (clarity fix 8a: "Tap Map, then add a building to the Capital · 21.0K / 40K coins · about 6 min to go" joined three facts with dots). */
  const joinFact = (t, x) => (x ? t.replace(/[.]?$/, '. ') + x[0].toUpperCase() + x.slice(1) : t);
  /* A place's name never breaks across lines on the strip (review of 2026.11.23-6: "Save coins to open Iron / Ridge"). */
  const NAMES = Object.values(TOWNS).map(t => t.name).filter(n => n.includes(' ')).concat(['the Capital']);
  const NB = String.fromCharCode(160);
  // and "wave 1" or "level 5" stays on one line too (clarity fix 8a: "start wave / 1" on a phone)
  const keepNames = s => NAMES.reduce((a, n) => a.split(n).join(n.replace(/ /g, NB)), s).replace(/(wave|level|Wave|Level) (?=[0-9])/g, '$1' + NB);
  // a goal for several towers counts them, "2 / 5", have / need like every other count on the strip (clarity fix 8n:
  // "0 of 5" towers beside "2 / 5 deeds"), and a coin count names coins (review of 2026.11.23-7)
  const countOf = g => { if (!g.count) return ''; const [a, b] = g.count(goalContext(game, town)); return Math.min(a, b) + ' / ' + b; };
  /* The strip's words, as the input in use reads them (Tap or Pick, src/ui/input-words.js); goalRaw keeps them as
     written, so a change of input (cginput) sets them again. */
  let goalRaw = null;
  const setGoal = s => { goalRaw = s; setText(goalWords, forInput(s, padNow())); };
  const goalWordsOf = g => { const t = goalText(game, town, g); return keepNames(joinFact(t, g.meter ? meterWords(g, game) : needOf(g) && town.coins < needOf(g) ? fmtLive(Math.floor(town.coins)) + ' / ' + fmt(needOf(g)) + (/coins/.test(t) ? '' : ' coins') + readyOf(g) : countOf(g))); }; // whole coins (review of 2026.11.23-2: "2.9 / 30"), and only while short (review of 2026.11.23-6: "9.99M / 250" beside a lot the purse could buy 40,000 times)
  function paintGoal(dt) {
    const ws = town.waves, boss = ws.phase !== 'break' && bossWave(town, town.wave);
    const g0 = goalNow(game), lostUp = !!(g0 && g0.resume && document.getElementById('lostCard')), sh = game.shared.goals || { done: {} };
    // an explainer card is up and stops the game, so a goal it just finished is not marked done yet: it goes from the
    // strip at once (review of 2026.11.19-4: "Beat wave 10 to open Copper Gulch" behind "Copper Gulch is open")
    const coachEl = document.getElementById('coach'), stale = !!(g0 && g0.done && coachEl && !coachEl.hidden && g0.done(goalContext(game, town)));
    // a card with its own Play button for the next place is up: the strip does not say the same trip a second way
    // (review of 2026.11.23-9: "Tap Map, then tap Copper Gulch" beside the card's Play Copper Gulch)
    const goBtn = document.getElementById('coachGo'), goCard = !!(coachEl && !coachEl.hidden && goBtn && !goBtn.hidden);
    // a boss fight here: no goal that sends you away
    const now = (boss && sendsAway(g0)) || (goCard && sendsAway(g0)) || lostUp || stale ? null : g0;
    if (doneFor > 0) { doneFor -= dt; if (doneFor > 0) return; goal.classList.remove('done'); setText(goalTag, 'Goal'); if (!now) goal.hidden = true; } // nothing next: the finished goal's words go too
    // a step that keeps its id but not its words is painted again: RESUME_LOST and RESUME_WALL are both 'resume', and the
    // strip kept the wall's "0 / 8" after a first loss (the read of Evaluation 3 fix 3i, retry-tip)
    if ((now && now.id) === goalId) { if (now && goalCur && now !== goalCur && now.text !== goalCur.text) { goalCur = now; setGoal(goalWordsOf(now)); } return; }
    if (goalId && sh.done[goalId]) {
      doneFor = 1.4; goalHold.hidden = true; goal.classList.add('done'); setText(goalTag, 'Done'); if (goalCur) setGoal(doneWords(game, town, goalCur)); goalId = null; goalCur = null;
      // only with no next goal at all (reviews of 2026.11.23-6 and -7: beside "Reach wave 30 in Iron Ridge" and the Capital's first building)
      if (!now && goalsOf(town.id).every(g => sh.done[g.id])) toast('You finished every goal in this town.', 4000, { kind: 'here' });
      return;
    }
    goalId = now ? now.id : null; goalCur = now;
    goal.hidden = !now;
    if (!now) return;
    setGoal(goalWordsOf(now));
    goalHold.hidden = !now.hold;
    goal.classList.remove('new'); void goal.offsetWidth; goal.classList.add('new');
  }
  // the spotlight on what the goal says to tap: a pulsing frame over it, under the cards and sheets. Things on the board
  // follow the camera every frame from their projected point (no reads of the page, which would force a layout);
  // what it points at, and the size of a button or tag, are looked up five times a second (measure).
  let cardTop = 0, hudTop = 0, hudTopL = -1, sideBot = -1, sheetSide = -1, coverBoxes = [], stripUp = -1, foldSig = '';
  /* A short landscape screen: the side buttons sit in one row beside Pause and Hold waves until that row would run over
     them, then fold into 3 columns, then 2, and last Pause and Hold waves drop under the wave bar (review of
     2026.11.23-6: at 860x400 six side buttons covered Hold waves, so "Resume waves" read "Resu"). Tried only when what
     sets the widths changes: the screen, which buttons show, and the words on Pause and Hold waves. */
  const FOLDS = [[], ['c3'], ['c2'], ['c2', 'low']];
  const fold = () => {
    const sig = innerWidth + 'x' + innerHeight + ':' + [...side.children].map(n => n.hidden ? '-' : n.firstChild.textContent).join() + ':' + pause.textContent + hold.textContent;
    if (sig === foldSig) return; foldSig = sig;
    const set = f => { for (const c of ['c3', 'c2']) side.classList.toggle(c, f.includes(c)); left.classList.toggle('ctllow', f.includes('low')); };
    if (!shortLand()) { set([]); return; }
    for (const f of FOLDS) {
      set(f);
      const r = right.getBoundingClientRect(), a = ctl.getBoundingClientRect(), w = wave.getBoundingClientRect();
      if (Math.max(a.right, w.right) + 6 <= r.left) return;
    }
  };
  let markAt = null; // the goal's tag's point this frame (frame), for the mark around it (placeMark)
  let leadEl = null; // the button the goal's mark lies on, lit as the lead (Marks theme 3 item 3)
  let goalAim = null; // what the goal names (its at), kept while a card or sheet hides the mark (measure)
  let markTg = null, markBox = null, markW = 0, markH = 0, markSig = '', stripBox = null, stripH = -1, stripW = '', leftBox = null;
  // the top bar's pieces a tag must not sit under: each button of a row, each other block whole
  const barParts = col => [...col.children].flatMap(c => c.classList.contains('place') || c.classList.contains('hudrow') || c.classList.contains('side') ? [...c.children] : [c]);
  const tagSize = new WeakMap(); // each level tag's size, read with the 5-a-second measure
  function measure() {
    fitPlace();
    fold(); // first, since the card's top and the sheet's room below read the side buttons' height
    // a card at the bottom opens above the goods strip, so the counts stay in view (owner rule: you can always see what
    // you have; review of 2026.11.19-4: the mortar pit card cut off the timber count)
    const sh = strip.hidden ? 0 : Math.round(strip.getBoundingClientRect().height + 4);
    if (sh !== stripH) { stripH = sh; ui.style.setProperty('--striph', sh + 'px'); }
    // how far up from the screen's bottom edge the strip reaches: a sheet sits on it (bottom is 0 with no strip)
    const su = strip.hidden ? 0 : Math.max(0, Math.round(innerHeight - strip.getBoundingClientRect().top + 4));
    if (su !== stripUp) { stripUp = su; ui.style.setProperty('--stripup', su + 'px'); }
    // a side card (a short landscape screen) leaves the strip the room to its left, so it covers no count
    let sw = '';
    // one row beside a side card only when the goods it must show fit in it (the tower goods always show, so on a wide
    // path card they ran under the card)
    const oneFits = w => { const n = Math.max(3, Math.floor(w / 84)), f = stripFit(town, n - (gridMaker() ? 1 : 0)); return !f.more && f.list.length + (gridMaker() ? 1 : 0) <= n; }; // one row only when every good is in it: a more box there hid counts while a card was open (clarity fix 8c)
    // (a side sheet too: review of 2026.11.19-7, the Perks and Menu sheets cut "Clay 40" in landscape)
    const sheetEl = sheets.current ? document.getElementById('sheet') : null;
    if (!strip.hidden) for (const p of [openId && !card.hidden ? card : null, sheetEl]) {
      if (!p) continue;
      const c = p.getBoundingClientRect(), s0 = strip.getBoundingClientRect();
      if (c.width && c.left > innerWidth * .35 && c.bottom > s0.top) { const w = Math.max(160, Math.floor(c.left - s0.left - 8)); if (!sw || w < parseInt(sw)) sw = w + 'px'; }
    }
    // a sheet starts below the side buttons when that leaves it room, and a side button it would still cut hides while
    // it is open, so none shows cut in half (review of 2026.11.19-6: the Perks sheet cut Perks and hid Menu)
    // only where the sheet would reach the side column: on a desktop the sheet sits in the middle, clear of it, and starting
    // it below the side buttons left the Airfield sheet one and a half upgrades tall (clarity fix 8ag)
    { const b = side.getBoundingClientRect(), u = ui.getBoundingClientRect(), clear = b.left > u.left + u.width / 2 + Math.min(u.width, 480) / 2 + 4;
      const sb = b.height ? Math.round(b.bottom + 6) : 0; if (sb !== sideBot) { sideBot = sb; ui.style.setProperty('--sidebot', sb + 'px'); }
      const ss = clear ? 0 : sb; if (ss !== sheetSide) { sheetSide = ss; ui.style.setProperty('--sheetside', ss + 'px'); } }
    { const sh0 = sheets.current && document.getElementById('sheet'), r = sh0 && sh0.getBoundingClientRect();
      for (const n of side.children) { const c = r && r.height && !n.hidden ? n.getBoundingClientRect() : null, cut = !!(c && c.left < r.right && c.right > r.left && c.top < r.bottom && c.bottom > r.top); if (n.classList.contains('undersheet') !== cut) n.classList.toggle('undersheet', cut); } }
    if (sw !== stripW) { stripW = sw; strip.style.maxWidth = sw; strip.style.width = sw; strip.classList.toggle('beside', !!sw); } // three columns there, so every name and count fits
    // a phone held upright with more goods than three columns hold: four smaller chips a row, name under the count, so
    // fewer goods hide behind a more box (review of 2026.11.20-3: "more boxes hide goods")
    // and on a short phone held upright, from the fourth good, so the card above the strip gets the room (clarity fix 8u)
    const dense = !sw && !shortLand() && innerWidth < 600 && (stripGoods(town).length > 6 || (innerHeight <= 760 && innerHeight > innerWidth && stripGoods(town).length > 3));
    { const nw = !!sw || shortLand() || dense, one = shortLand() && (!sw || oneFits(parseInt(sw))); if (strip.classList.contains('narrow') !== nw) strip.classList.toggle('narrow', nw); if (strip.classList.contains('oneline') !== one) strip.classList.toggle('oneline', one); } // a short landscape screen: one row of small chips, beside a side card too, so a picked building or its ring has room above it (review of 2026.11.20-14: short-land, pit-land, foreman-wait-land)
    room = stripRoom(strip); // the strip's two rows, read here with the other measures (the layout is fresh)
    // a frame on the board never covers the goal strip it belongs to (it would hide the words): kept here, read 5 times a second
    if (goalCur && goalCur.wait && doneFor <= 0) setGoal(goalText(game, town, goalCur)); // "Wait for..." until it can be paid
    // what covers the board: the camera fits its home view under the top bar and keeps the selection clear of the card
    if (viewApi.setView) {
      let top = 0;
      for (const n of hud.querySelectorAll('.hudleft, .hudright')) { const b = n.getBoundingClientRect(); if (b.height) top = Math.max(top, b.bottom); }
      // landscape cards and sheets start below Pause, Hold waves and the coins (Evaluation 2: a side card covered them)
      let ct = 0;
      for (const n of [right, ctl]) { const b = n.getBoundingClientRect(); if (b.height) ct = Math.max(ct, b.bottom); }
      ct = Math.round(ct + 6);
      if (ct > 6 && ct !== cardTop) { cardTop = ct; ui.style.setProperty('--cardtop', ct + 'px'); }
      // a tall card on a phone stops under the whole top bar: Pause, Hold waves and the goal strip (review of 2026.11.19-9:
      // the stone pad card covered their bottom edge)
      const ht = Math.round(Math.max(top, ct - 6) + 6);
      if (ht > 6 && ht !== hudTop) { hudTop = ht; ui.style.setProperty('--hudtop', ht + 'px'); }
      // the left column's foot alone: on a short phone held upright the band of map over a card starts there, beside
      // the side column (clarity fix 8v, index.html)
      const lb = left.getBoundingClientRect(), hl = lb.height ? Math.round(lb.bottom + 6) : 0;
      if (hl !== hudTopL) { hudTopL = hl; ui.style.setProperty('--hudtopl', hl + 'px'); }
      // the Airfield's sheet covers the board like a card: the Airfield is kept above it (src/ui/air.js)
      const airOpen = !openId && sheets.current === 'airfield', sh = airOpen ? ui.querySelector('#sheet') : null;
      const cb = openId && !card.hidden ? card.getBoundingClientRect() : sh && !sh.hidden ? sh.getBoundingClientRect() : null;
      // the goods strip too: a selection never slides under it (review of 2026.11.20-8: in landscape the strip covered
      // the selected Lumber Camp)
      const sb = strip.hidden ? null : strip.getBoundingClientRect();
      // the board left of the side column, under the left column, when that ends higher (clarity fix 8v)
      const sd = side.getBoundingClientRect(), beside = cb && cb.height && sd.height && hl && hl < top - 40 ? { l: sd.left, t: hl } : null;
      viewApi.setView(top, cb && cb.height ? { l: cb.left, t: cb.top, r: cb.right, b: cb.bottom } : null, sb && sb.height ? { l: sb.left, t: sb.top, r: sb.right, b: sb.bottom } : null, beside);
    }
    if (goal.hidden) stripBox = null; else { const b = goal.getBoundingClientRect(); stripBox = { x: b.left, y: b.top, w: b.width, h: b.height }; }
    // what a level tag may never show cut in half under: the top bar's buttons, the goods strip and an open card or
    // sheet (review of 2026.11.19-7: "Lv 5" cut by a card's edge, "Lv 13" by the strip, "Lv 8" by Pause). The top bar
    // counts by its pieces, never its columns' whole boxes: in landscape the left column's box ran 570 px wide past the
    // goal strip and hid six of nine Mesa pills over open ground (clarity fix 8p)
    const boxOf = (n, bar) => { const b = n.getBoundingClientRect(); return b.width && b.height ? { n, bar, l: b.left, r: b.right, t: b.top, b: b.bottom } : null; };
    leftBox = barParts(left).map(n => boxOf(n, true)).filter(Boolean).sort((a, b) => a.t - b.t);
    coverBoxes = [...leftBox, ...barParts(right).map(n => boxOf(n, true)), ...[strip.hidden ? null : strip, openId && !card.hidden ? card : null, sheets.current ? document.getElementById('sheet') : null]
      .filter(Boolean).map(n => boxOf(n, false))].filter(Boolean);
    for (const t of Object.values(tag)) if (!t.hidden) tagSize.set(t, [t.offsetWidth, t.offsetHeight]);
    const coachUp = document.getElementById('coach'), tipUp = !!(coachUp && !coachUp.hidden), busy = sheets.current || tipUp || doneFor > 0;
    // what the goal names, whatever card or sheet is open: its lot keeps its name and its button leads (fix 3a items 1-3)
    goalAim = !tipUp && doneFor <= 0 && goalCur && goalCur.at ? goalCur.at(goalContext(game, town)) : null;
    // the spotlight lies on the strip's own Hold waves, the button its step carries (clarity fix 8x)
    if (goalAim && goalAim.el === '#holdWaves' && goalCur.hold && !goalHold.hidden) goalAim = { el: goalHold };
    // the lot or building the goal names, marked on its ground in the goal's cream, a card open or not (the fix "the
    // goal's lot is plain to find with a card open": with a tower's card open the Sawmill lot looked like every other lot)
    viewApi.setGoalLot(goalAim && goalAim.plot || null);
    markTg = busy ? null : goalAim;
    markBox = null;
    // the card of the spotlit pad or building is open: point at its Build, Upgrade or path button instead
    const s = markTg && (markTg.spot ?? markTg.tower);
    if (markTg && openId && (openId === markTg.plot || (s !== null && s !== undefined && openId === 'spot:' + s))) {
      // a tower to swap back after a charter: its Sell button first, then the pad's Build button for the old kind
      const k = goalCur.kind, b = (markTg.sell && card.querySelector('#sellTowerHead')) || (k && card.querySelector('.build[data-kind="' + k + '"]')) || (!k && (card.querySelector('#buy') || card.querySelector('.build[data-path]')));
      markTg = b ? { el: b } : null;
    } else if (openId) markTg = null; // a card for something else is open: it has the player's attention
    slideToGoal();
    if (markTg && markTg.el) { const n = typeof markTg.el === 'string' ? document.querySelector(markTg.el) : markTg.el; if (n && n.offsetParent !== null) { const b = n.getBoundingClientRect(); markBox = { x: b.left - 2, y: b.top - 2, w: b.width + 4, h: b.height + 4 }; } } // snug on the button, so it never covers the next one (review of 2026.11.20-6: the back button's frame sat on Map and its dot)
    else if (markTg && markTg.plot && tag[markTg.plot] && !tag[markTg.plot].hidden) { markW = tag[markTg.plot].offsetWidth + 10; markH = tag[markTg.plot].offsetHeight + 10; }
    // the goal's button leads: while the mark lies on a button, every other lit button drops its gold and keeps its
    // state and dot (Marks theme 3 item 3: Perks shone gold beside "Tap Map", read as the next tap)
    // The same while a card or sheet is open, and while the goal names a pad or a building: a gold timer or a held
    // switch is never louder than the thing the strip names (fix 3a items 2 and 3: Research 0:01 and To arms in gold
    // beside "Tap Map" under an open card; Resume waves in gold above the goal's ring on a tower, wall-strip)
    {
      const at = goalAim && goalAim.el ? (typeof goalAim.el === 'string' ? document.querySelector(goalAim.el) : goalAim.el) : null;
      // Polish judgment part 2b: a tip card's spotlight leads too (retry-tip: the held Resume waves in gold beside the
      // spotlight on Auto). The button it names keeps its own look (lead only on a lit one, never the goal's white fill)
      const tip = tipUp && shell.tipAt ? shell.tipAt() : null, te = tip && tip.el ? (typeof tip.el === 'string' ? document.querySelector(tip.el) : tip.el) : null;
      const n = tipUp ? (te && hud.contains(te) && te.classList.contains('on') ? te : null)
        : markBox && markTg && markTg.el ? (typeof markTg.el === 'string' ? document.querySelector(markTg.el) : markTg.el) : at && hud.contains(at) ? at : null;
      if (leadEl !== n) { if (leadEl) leadEl.classList.remove('lead'); leadEl = n; if (n) n.classList.add('lead'); }
      const on = !!(n || goalAim || tipUp);
      if (hud.classList.contains('leadbtn') !== on) hud.classList.toggle('leadbtn', on);
    }
  }
  /* The goal's building or pad under the top bar: the map slides it into the open part once per goal, as a tip card's
     target does, so its tag and mark lie on it (clarity fix 8p: in landscape the Mesa's Oil Derrick sat under the goal
     strip, and its tag, held below the bar, pointed at an empty plot). Once per goal, so a player who moves the map
     after that keeps it where they put it. */
  let goalSlid = '';
  function slideToGoal() {
    const tg = markTg, key = goalId ? town.id + ':' + goalId : '';
    if (!tg || tg.el || !key || goalSlid === key || !shell.locate || !shell.locate.bring) return;
    const sp = tg.spot ?? tg.tower, at = tg.plot ? { plot: tg.plot } : sp !== null && sp !== undefined ? { spot: sp } : null;
    const p = at && shell.locate(at);
    if (!p) return;
    const bars = coverBoxes.filter(c => c.bar);
    if (!bars.some(c => p.x > c.l - 12 && p.x < c.r + 12 && p.y > c.t - 12 && p.y < c.b + 12)) return;
    goalSlid = key;
    const top = Math.max(0, ...bars.filter(c => c.l < innerWidth * .6).map(c => c.b)) + GOAL_LIFT + 40, foot = strip.hidden ? innerHeight : strip.getBoundingClientRect().top;
    shell.locate.bring(at, innerWidth / 2, Math.min(foot - 60, top + (foot - top) * .3)); // the point is its roof: the rest stands below it
  }
  function placeMark() {
    const tg = markTg;
    let r = null;
    if (!tg || (tg.plot && openId === tg.plot)) r = null; // its card is open: the selection shows it
    else if (tg.el) r = markBox;
    else if (tg.plot) { const p = markW && markAt; if (p) r = { x: p.x - markW / 2, y: p.y - markH + 5, w: markW, h: markH }; } // where its tag went this frame (lifted, GOAL_LIFT, kept on screen and under the top bar)
    else if (openId !== 'spot:' + (tg.spot ?? tg.tower)) {
      const sp = tg.spot ?? tg.tower, p = sp !== null && sp !== undefined && shell.locate ? shell.locate({ spot: sp }) : null;
      // a pad, empty or with the tower the goal names: a ring lying on it, its rim as the camera sees it (padded a little,
      // never tiny). A tower once got a square over its model, read as a gold box on a plot (clarity fix 8aq)
      const f = sp !== null && sp !== undefined && shell.locate && shell.locate.foot ? shell.locate.foot(sp) : null;
      if (f && f.w > 0) { const w = Math.max(40, f.w + 8), h = Math.max(24, f.h + 8); r = { x: f.x + f.w / 2 - w / 2, y: f.y + f.h / 2 - h / 2, w, h }; }
      else if (p) r = { x: p.x - 26, y: p.y - 26, w: 52, h: 52 };
    }
    { const onPad = !!(r && tg && !tg.el && !tg.plot && (tg.spot ?? tg.tower) != null && shell.locate && shell.locate.foot); if (mark.classList.contains('onpad') !== onPad) mark.classList.toggle('onpad', onPad); }
    const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    if (r && !tg.el && stripBox && over(r, stripBox)) r = null; // the thing is under the strip: show the words, not the frame
    // a pad under the top bar or off the screen: no frame on the buttons above it (clarity fix 10, review 10: a frame
    // lay on Hold waves); the strip's words stay, and a tap on them opens the pad's card, which slides it into view
    if (r && !tg.el && !tg.plot) { const cx = r.x + r.w / 2, cy = r.y + r.h / 2; if (cy < hudTop || cy > innerHeight || cx < 0 || cx > innerWidth) r = null; }
    if (mark.hidden !== !r) mark.hidden = !r;
    if (!r) return;
    const onTag = !!(tg.plot && !tg.el); if (mark.classList.contains('ontag') !== onTag) mark.classList.toggle('ontag', onTag);
    const onEl = !!tg.el; if (mark.classList.contains('onel') !== onEl) mark.classList.toggle('onel', onEl); // the goal's tag has its own gold frame: the mark only pulses around it (review of 2026.11.19-14: a loud double frame)
    mark.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`;
    const sig = Math.round(r.w) + ',' + Math.round(r.h);
    if (sig !== markSig) { markSig = sig; mark.style.width = Math.round(r.w) + 'px'; mark.style.height = Math.round(r.h) + 'px'; }
  }

  function paintCoinCosts() {
    if (card.hidden) return;
    for (const n of card.querySelectorAll('.coinneed')) { const need = +n.dataset.need, h = n.querySelector('.hv'); if (h) setText(h, haveWords(town.coins)); n.classList.toggle('low', town.coins + 1e-9 < need); }
    // each good's have / need too, so it reads the same as the goods strip (review of 2026.11.19-4: the card said 5 / 9 while the strip said 6)
    for (const n of card.querySelectorAll('.goodneed')) {
      const need = +n.dataset.need, have = Math.floor((town.goods[n.dataset.good] || 0) + 1e-9), h = n.querySelector('.hn');
      if (h) setText(h, haveWords(have)); n.classList.toggle('low', have < need);
    }
  }
  // income: coins earned over the last minute of play (incomeWindow)
  let acc = .2, cardAcc = 0; // the top bar paints on the first frame, never blank (review of 2026.11.19-7)
  // the Income sheet explains the same few seconds as the number at the top
  // the Income sheet shows the very numbers the top bar last wrote, so the two never disagree (screenshot review 2026-11-19: +28/s and +25/s)
  let lastIncome = null;
  // the minute of play the strip's "about 4 min to go" counts with too (clarity fix 10: a 5-second window read +0/s between waves)
  const incomeNow = () => explainWindow(game);
  const income = () => lastIncome || (lastIncome = incomeNow());
  // a card or sheet that grows or shrinks (a stat row opened, a sheet scrolled in) is measured again before the next
  // frame places the tags, so no tag shows cut under it in between the 5-a-second measures (smoke, tower card)
  let reMeasure = false;
  // the goods strip that wraps to a second row (a card that opens adds its goods to it) moves the card up in the same
  // frame, before it is drawn: at 5 measures a second the phone tower card sat over the strip's new row for up to 0.2 s
  // (smoke failed on it in 3 of 7 runs, 2026.11.22-1 and -2)
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(es => {
    reMeasure = true; viewW = innerWidth; // read here, after the browser's layout (the page's own box is observed too)
    for (const e of es) if (e.target === strip) { const sh = strip.hidden ? 0 : Math.round(e.target.getBoundingClientRect().height + 4); if (sh !== stripH) { stripH = sh; ui.style.setProperty('--striph', sh + 'px'); } }
  }) : null;
  if (ro) { ro.observe(document.documentElement); ro.observe(card); ro.observe(strip); const sh = ui.querySelector('#sheet'); if (sh) ro.observe(sh); }
  /* The open tower's box on screen: its pad's rim (locate.foot) grown up to the tower's top (locate), with a small margin.
     Null when no tower card is open or there is no 3D view. */
  function selectedTowerBox() {
    if (!openId || !openId.startsWith('spot:') || !shell.locate || !shell.locate.foot) return null;
    const i = +openId.slice(5), f = shell.locate.foot(i); if (!f) return null;
    // m: a pill touching the tower reads as its level too (fresh-eyes read of 2026.12.03-5), so it keeps a clear gap
    const top = shell.locate({ spot: i }), m = 14;
    const l = Math.min(f.x, top ? top.x : f.x), r = Math.max(f.x + f.w, top ? top.x : 0), t = Math.min(f.y, top ? top.y : f.y);
    return { l: l - m, r: r + m, t: t - m, b: f.y + f.h + m };
  }
  // a tag drawn at (px, py), its foot there and its body above, overlaps the box
  const tagOn = (t, px, py, b) => { const [tw, th] = tagSize.get(t) || [32, 26]; return px - tw / 2 < b.r && px + tw / 2 > b.l && py - th < b.b && py > b.t; };
  let foeAcc = 0, bossAcc = 0;
  let airLit = false; // the Airfield's highlight is on (its sheet is open)
  function frame(dt) {
    acc += dt; cardAcc += dt;
    // while coins fly, the counter counts up as each lands, every frame (its cell keeps its size: four characters)
    if (flights.list.length) { flights.tidy(pageNow()); paintCoins(); }
    // a raider's card keeps up with it ten times a second (the simulation steps four times a second)
    if (foeUi && (foeAcc += dt) > .1) { foeAcc = 0; if (!foeUi.update()) close(); }
    if ((bossAcc += dt) > .1) { boss.update(bossAcc); bossAcc = 0; } // the boss bar, ten times a second
    // the screen's width, from the observer above: reading innerWidth here laid the whole page out again whenever an
    // animation had changed it since the browser's last layout (perf headroom box, 2026.11.27-6)
    if (!ro) viewW = innerWidth;
    if (reMeasure) { reMeasure = false; measure(); }
    sheets.frame(dt);
    if (airLit && sheets.current !== 'airfield') { airLit = false; if (!openId) viewApi.select(null); }
    if (sheets.current === 'airfield') airLit = true;
    paintGoal(dt); markAt = null;
    // in a fight a quiet level pill steps aside while a raider is under it, and stays solid otherwise (review of
    // 2026.11.20-5: pills faded to half all through a wave read as a glitch)
    const foes = ui.classList.contains('fighting') && viewApi.foePoints ? viewApi.foePoints() : null;
    // the selected tower's place on screen, its pad's rim up to its top: no building's pill lies on it (clarity fix 8be
    // item 1: a "10" on the selected Tesla Coil's foot, inside its ring, read as the coil's level)
    const selBox = selectedTowerBox();
    // every write below is made only when the value changes: setting hidden to true on a hidden tag still counts as a
    // change to the page, and two tags did it every frame (Room on the Silver Falls script gate, 2026.11.21-4)
    for (const [id, t] of Object.entries(tag)) {
      const p = viewApi.project(id), L = town.level(id), un = unlocked(town, id);
      const flat = !p && document.documentElement.classList.contains('flat');
      // an empty plot's Build tag hides while a tower card is open: it sat on the selected tower's ring (review of 2026.11.19-11)
      // the goal's lot or building while its mark is off (a card or sheet is open): a full tag with its name, so "Tap the
      // Sawmill lot" names a lot on screen and not one of many Build pills (fix 3a item 1: path, pit, foreman)
      const marked = markTg && markTg.plot === id && markW, named = !marked && !!goalAim && goalAim.plot === id;
      if ((!p && !flat) || (!L && !un) || (!L && !named && openId && openId.startsWith('spot:'))) { if (!t.hidden) t.hidden = true; continue; }
      // while the goal names a lot, the other empty lots' quiet Build pills step aside: beside "then tap Build" a Build
      // pill on the next lot read as the one to tap (the goal lot fix's read, foreman-phone and path-phone)
      if (!L && !named && !marked && !flat && goalAim && goalAim.plot && goalAim.plot !== id) { if (!t.hidden) t.hidden = true; continue; }
      // a tag stays whole on screen while its building shows (review of 2026.11.19-11: "Lv 1" cut at the right edge)
      // the open card names it and says its level, and the glow marks it (review of 2026.11.20-10: "Level 10" over "Level 10")
      if (p && !marked && openId === id) { if (!t.hidden) t.hidden = true; continue; }
      // a goal that counts tower levels: the buildings' quiet pills step aside while it is on the strip, so no number on
      // the board reads as a tower's level (Marks theme 2, 8ax item 1: pills of 10 and 13 beside "Upgrade 5 towers to
      // level 8. 0 / 5" read as the game being wrong). A building pill comes back with the next goal.
      if (p && L && !marked && !flat && towerGoalUp()) { if (!t.hidden) t.hidden = true; continue; }
      // quiet by default: a small dark pill with the level (an up mark when it can be upgraded, a red line when it is
      // short). The full tag only for the goal's building, the one whose card is open, and the list view without 3D
      // (owner, 2026-11-19: a big orange "Lv 25" box on every building, always on, covered the models)
      const full = !!(flat || marked || named || openId === id);
      const txt = full ? (flat || marked || named ? BUILDINGS[id].name + ' · ' : '') + (L ? 'Level ' + L : 'Build') : (L ? String(L) : 'Build'); // "Level" as the cards say it (review of 2026.11.20-1)
      // the text and its style change before the tag is placed, and a new width is measured then, so this frame already
      // keeps it whole at the edge (review of 2026.11.19-13: "Sand Pit · Lv 1" cut at the left; smoke, 2026.11.21-2: the
      // Quarry's goal tag placed one frame with the small pill's width)
      const tl = t.firstChild, q = t.classList.contains('quiet') === full;
      if (tl.textContent !== txt || q) { tl.textContent = txt; if (q) t.classList.toggle('quiet', !full); if (p && t.offsetWidth) tagSize.set(t, [t.offsetWidth, t.offsetHeight]); } // (a hidden tag keeps its last size)
      const half = Math.max(marked ? markW / 2 : 0, (tagSize.get(t) || [56])[0] / 2 + 2);
      if (p && !marked && !named && (p.x < -half || p.x > viewW + half)) { if (!t.hidden) t.hidden = true; continue; } // the goal's tag always shows, at the edge
      let px = p && Math.min(Math.max(p.x, half), viewW - half);
      // the goal's tag beside an open card or sheet slides clear of its edge, its stem still on its lot, rather than hide
      // while the lot stands in the open (rule 50; path-land: the Sawmill lot 44 px left of the Mortar card, half its tag
      // over the card's edge, so the goal named a lot with no tag)
      if (p && (marked || named)) { const [tw, th] = tagSize.get(t) || [56, 26], ty = marked ? p.y - GOAL_LIFT : p.y; for (const c of coverBoxes) if (!c.bar && !c.n.hidden && ty - th < c.b && ty > c.t) { if (p.x <= c.l && px + tw / 2 > c.l) px = Math.max(half, c.l - 6 - tw / 2); else if (p.x >= c.r && px - tw / 2 < c.r) px = Math.min(viewW - half, c.r + 6 + tw / 2); } }
      // a tag that would slide under the top bar's left column (the place, the wave row, Pause and the goal strip) sits
      // just below it, still on its building (review of 2026.11.19-5: the goal strip covered the Ridge's top row of tags)
      let py = p && (marked ? p.y - GOAL_LIFT : p.y);
      if (p && leftBox) { const [tw, th] = tagSize.get(t) || [56, 26]; for (const c of leftBox) if (px - tw / 2 < c.r && px + tw / 2 > c.l && py > c.b && py - th < c.b + 2) py = c.b + 2 + th; } // (only while its building shows below the bar)
      // the goal's tag never hides under the top bar: it sits just below it, over its building (review of 2026.11.20-2:
      // in landscape the Sawmill's lifted tag went under the goal strip, and the goal named a tag no one could see)
      // under an open card too, while the goal names it (fix 3j part 2's read: in foreman-land the Sawmill lot lay under
      // the goal strip with the Lumber Camp card open, and the goal named a tag no one could see)
      if (p && (marked || named)) { const [tw, th] = tagSize.get(t) || [56, 26]; for (const c of coverBoxes) if (c.bar && px - tw / 2 < c.r && px + tw / 2 > c.l && py - th < c.b + 2) py = Math.max(py, c.b + 2 + th); if (marked) markAt = { x: px, y: py }; }
      // the goal's named tag pushed below the top bar onto its own lot sits just under the lot instead, clear of every
      // cover, so the lot's cream frame shows (the goal lot fix, 2026-12-12: in fork-land the tag hid the whole lot)
      if (p && named && py > p.y + 1) {
        const lb = viewApi.lotBox(id), [tw, th] = tagSize.get(t) || [56, 26];
        if (lb && py - th < lb.b && py > lb.t + (lb.b - lb.t) * .4) {
          const y2 = lb.b + 4 + th, x2 = Math.min(Math.max((lb.l + lb.r) / 2, half), viewW - half);
          // never onto the selected tower, where it would hide (the fork shots on a phone: a lot just above the tower)
          // nor onto the building whose card is open, where it read as that building's label (foreman-land, the Lumber Camp)
          const ob = openId && !openId.startsWith('spot:') ? viewApi.lotBox(openId) : null, obx = ob && { l: ob.l - 8, r: ob.r + 8, t: ob.t - 50, b: ob.b + 8 };
          if (y2 < innerHeight - 4 && !coverBoxes.some(c => !c.n.hidden && x2 - tw / 2 < c.r && x2 + tw / 2 > c.l && y2 - th < c.b && y2 > c.t) && !(selBox && tagOn(t, x2, y2, selBox)) && !(obx && tagOn(t, x2, y2, obx))) { py = y2; px = x2; }
        }
      }
      if (p) { const [tw, th] = tagSize.get(t) || [56, 26], l = px - tw / 2, r = px + tw / 2, tp = py - th; if (coverBoxes.some(c => !c.n.hidden && l < c.r && r > c.l && tp < c.b && py > c.t)) { if (!t.hidden) t.hidden = true; if (marked) markAt = null; continue; } }
      if (p && selBox && !marked && tagOn(t, px, py, selBox)) { if (!t.hidden) t.hidden = true; continue; }
      if (t.hidden) t.hidden = false;
      if (p) { const tr = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -100%)`; if (tagTr.get(t) !== tr) { tagTr.set(t, tr); t.style.transform = tr; } }
      // a goal tag kept on screen points its stem at its building, or an arrow its way when the building is off screen
      // (review of 2026.11.20-10: the Quarry's tag, held in from the edge, pointed at the water tower)
      if (p && (marked || named)) {
        const side = p.x < 0 ? 'l' : p.x > viewW ? 'r' : '', sx = side ? 0 : Math.round(Math.max(-half + 6, Math.min(half - 6, p.x - px)));
        if (t.dataset.side !== side) { t.dataset.side = side; t.classList.toggle('offl', side === 'l'); t.classList.toggle('offr', side === 'r'); }
        const sv = sx + 'px'; if (t.style.getPropertyValue('--sx') !== sv) t.style.setProperty('--sx', sv);
      } else if (t.dataset.side) { t.dataset.side = ''; t.classList.remove('offl', 'offr'); t.style.removeProperty('--sx'); } // only when it moved; sub-pixel: whole pixels make tags step as the camera glides
      // the goal tag dims too, with a wider margin, since it is lifted over its building and a raider beside it read as its
      // owner (clarity fix 8aa: "Lumber Camp · Level 1" beside the war wagon)
      const om = marked ? 44 : 14;
      const over = !!(foes && (marked || !full) && p && foes.length && (() => { const [tw0, th] = tagSize.get(t) || [32, 32], tw = marked ? Math.max(tw0, markW - 10) : tw0; return foes.some(f => Math.abs(f.x - px) < tw / 2 + om && f.y > py - th - om && f.y < py + 18 + (marked ? 50 : 0)); })());
      if (t.classList.contains('overfoe') !== over) t.classList.toggle('overfoe', over);
      const sh = !!(L && town.starved[id] === true); // held for towers is not a problem to fix
      t.classList.toggle('short', sh);
      // the pill says in words what its red line means, read aloud and on a mouse hover (clarity fix 8r)
      const al = BUILDINGS[id].name + (L ? ', level ' + L : '') + (sh ? ', out of materials' : '');
      if (t.title !== al) { t.title = al; t.setAttribute('aria-label', al); }
      t.classList.toggle('goaltag', !!marked);
      // under an open card the goal's lot keeps the goal's white fill, the brightest thing near it (fix 3j part 2 item 5:
      // a dark "Sawmill · Build" lost to the card's orange Upgrade and the gold selection ring, foreman)
      if (t.classList.contains('goalnamed') !== named) t.classList.toggle('goalnamed', named);
      t.classList.toggle('can', !!L && town.coins >= cost(town, id)); // an up mark only on a building, never on an empty plot's Build
      t.classList.toggle('boss', full && foremanOn(town, id));
    }
    placeMark(); // after the tags, so the mark sits on the goal's tag where it went this frame
    if (document.documentElement.classList.contains('flat')) spotTags.forEach((t, i) => {
      const tw = towerAt(town, i), txt = (isPit(town, i) ? 'Mortar pit ' : 'Spot ') + (i + 1) + ' · ' + (tw ? TOWERS[tw.kind].name + ' ' + tw.level : 'empty');
      t.hidden = false; if (t.textContent !== txt) t.textContent = txt;
    });
    else {
      // a goal that counts tower levels: every tower shows its level in a small quiet pill over its head, green once it
      // counts, so the towers the goal's count means can be seen (Marks theme 4 item 4: "Upgrade 5 towers to level 8.
      // 0 / 5" with one tower ringed and no level on any tower). Only while such a goal is on the strip (quiet labels)
      const need = towerGoalUp() && goalCur.lv;
      spotTags.forEach((t, i) => {
        const tw = need ? towerAt(town, i) : null, p = tw && openId !== 'spot:' + i ? viewApi.projectSpot(i) : null;
        if (!p || p.x < 0 || p.x > viewW) { if (!t.hidden) t.hidden = true; return; }
        let tl = t.firstChild;
        if (!tl || tl.nodeType !== 1) { t.textContent = ''; tl = el('span', 'tl'); t.append(tl); t.classList.add('quiet', 'lvpill'); }
        const txt = String(tw.level), met = tw.level >= need;
        if (tl.textContent !== txt) { tl.textContent = txt; if (t.offsetWidth) tagSize.set(t, [t.offsetWidth, t.offsetHeight]); }
        if (t.classList.contains('met') !== met) t.classList.toggle('met', met);
        // the up mark and the red line a building's pill wears, from the one state the tower card's Upgrade reads (Marks
        // theme 5: bare level pills under a level goal read as towers that cannot be upgraded)
        const bs = buyState(town, towerCost(town, tw.kind, tw.level));
        if (t.classList.contains('can') !== bs.can) t.classList.toggle('can', bs.can);
        if (t.classList.contains('short') !== bs.short) t.classList.toggle('short', bs.short);
        const al = TOWERS[tw.kind].name + ', level ' + tw.level + (bs.short ? ', out of materials' : ''); if (t.title !== al) { t.title = al; t.setAttribute('aria-label', al); }
        const [tw0, th] = tagSize.get(t) || [32, 32], l = p.x - tw0 / 2, r = p.x + tw0 / 2, tp = p.y - th;
        // never under a top bar, the strip, a card or a sheet, as a building's pill
        if (coverBoxes && coverBoxes.some(c => !c.n.hidden && l < c.r && r > c.l && tp < c.b && p.y > c.t)) { if (!t.hidden) t.hidden = true; return; }
        if (t.hidden) t.hidden = false;
        const tr = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`; if (tagTr.get(t) !== tr) { tagTr.set(t, tr); t.style.transform = tr; }
        const over = !!(foes && foes.length && foes.some(f => Math.abs(f.x - p.x) < tw0 / 2 + 14 && f.y > tp - 14 && f.y < p.y + 18));
        if (t.classList.contains('overfoe') !== over) t.classList.toggle('overfoe', over);
      });
    }
    // the To arms clock paints every frame, as its sheet's does, so the two never show different seconds (clarity fix
    // 8m: "Ready in 4:09" on the button beside "Ready again in 4:10" on the card, painted 0.2 and 0.25 s apart)
    if (!armsBtn.hidden) paintArms();
    if (acc < .2) return;
    acc = 0;
    incomeWindow(game);
    lastIncome = incomeNow(); const per = lastIncome.value; // every town and outpost pays into the one purse
    earnPer = per; // the strip's time to go and the top bar's rate are one number
    paintCoins(); setText(inc, '+' + rate(per));
    // a hold step's save count too (saveNeed; fresh-eyes read of 2026.11.27-8: its count and time to go froze at the first paint)
    if (goalCur && (needOf(goalCur) || goalCur.meter || goalCur.heldText || goalCur.count) && doneFor <= 0) setGoal(goalWordsOf(goalCur));
    paintStrip(); paintCoinCosts();
    sheets.sync(); // Goods and Income paint in this frame, with the very numbers the top bar and strip just wrote
    const ws = town.waves;
    // a won outpost says Raid, not a wave number that never moves (owner, 2026-11-20), after its vault (clarity fix 8af)
    setText(waveNum, barTitle(town));
    if (wave.classList.contains('won') !== !!town.won) wave.classList.toggle('won', !!town.won);
    wave.classList.toggle('old', oldGround(town)); // gold while the towers hit harder on waves beaten before (review of 2026.11.19-12)
    setText(vault, vaultCount(town.vault)); const vlow = town.vault.hp < .5 * town.vault.max; if (vault.classList.contains('low') !== vlow) vault.classList.toggle('low', vlow);
    paintCtl();
    measure();
    setText(waveInfo, waveBar(ws, town.won).word); // one fixed box: "in 28s", "On hold" or "Fighting", from the same state as the hold button
    // kept in place, so the bar never changes width; hidden during a wave and while held (one state with the hold button)
    const away = !waveBar(ws).call, onRoad = ws.phase !== 'break'; if (call.classList.contains('away') !== away) call.classList.toggle('away', away);
    if (ui.classList.contains('fighting') !== onRoad) ui.classList.toggle('fighting', onRoad); // quiet tags fade while raiders are on the road (review of 2026.11.19-13: a tag covered raiders)
    const callable = canCall(town); if (call.disabled === callable) call.disabled = !callable; // never locked in a break (owner rule); hidden while a wave is on the road
    // the side buttons come out as they become useful (src/core/reveal.js), with a dot when something there wants you
    look(town);
    const T = tabs(game, town), D = dots(game, town);
    goodsBtn.hidden = !T.goods; goodsBtn.classList.toggle('dot', D.goods);
    labBtn.hidden = !T.research; labBtn.classList.toggle('dot', D.research);
    menuBtn.classList.toggle('dot', !!document.getElementById('updateBar'));
    // only this town's own research time (owner, 2026-11-22: in Dry Creek the button showed another town's time, so
    // research looked shared; that town's time is on the Research sheet under Your towns)
    { const lab = town.lab || null, s = lab ? leftWord(lab.left).replace(' left', '') : ''; setText(labLeft, s); if (labLeft.hidden !== !s) labLeft.hidden = !s; }
    labBtn.classList.toggle('on', !!town.lab);
    // the Perks button shows from the first charter offer, gold while a perk waits to be picked or the charter pays
    perksBtn.hidden = !T.perks; perksBtn.classList.toggle('dot', D.perks); // an outpost has no charter
    autoBtn.hidden = !T.auto; autoBtn.classList.toggle('dot', D.auto);
    autoBtn.classList.toggle('on', autoOn(game, town, 'towers') || autoOn(game, town, 'research'));
    // the clock says what it counts to (review of 2026.11.23-9: "To arms 3:54" said nothing of what the time was)
    armsBtn.hidden = !T.arms;
    paintArms();
    paintPlace();
    // Perks has no on state, so it never wears the gold a switch that is on wears: its dot says a pick or a deed waits
    // (Words theme 8: gold while its sheet was open in one scene and dark in another, and beside a goal naming it the gold
    // read as the goal's mark; clarity fix 8f had already dimmed it beside Resume waves)
    if (cardAcc > .25 && openId) { cardAcc = 0; paintCard(false); }
    trimCard(); cardMore(); // five times a second, with the top bar
  }
  /* Take this town's screen down (switching towns builds a new one). */
  // a toast about this town's own things goes with it, so it never shows in the next place (review of 2026.11.23-6: Iron
  // Ridge's "New research" toast in Pine Hollow, over its Research sheet)
  const destroy = () => { dropToasts('here'); stopBursts(flights); if (ro) ro.disconnect(); for (const off of offs) off(); ui.remove(); const lc = document.getElementById('lostCard'); if (lc) lc.remove(); };
  // tap: what a tap on the board does, for a controller's A (src/ui/gamepad.js)
  return { frame, open, openSpot, openFoe, openWorker, close, tap: hit => viewApi.onTap(hit), goalHit: goalThing, current: () => openId, selBox: selectedTowerBox, el: ui, sheets, openGoods, strip, openMenu, openResearch, openPerks, openAuto, openArms, openIncome, openVault, openWave, openPlaces, openCapital, openAirfield, destroy };
}

/* Toasts wait their turn: one at a time, at most three waiting (the oldest goes), and a line already showing or
   waiting is not added again. While others wait, each one stays up a little shorter. first: it goes to the front of the
   line (the Welcome back line, which comes after catching up and would wait behind the news of the time away).
   A toast only shows where it covers nothing the player needs: not the top bar (with Pause and the wave row), not an
   open card or sheet, not a town's label on the map. On the map, when the labels leave no place, it shows under the top
   bar and the labels it would cut in half hide until it goes. When there is no place at all (a sheet as tall as the
   phone), it waits, hidden, with its time stopped, until there is one (review of 2026.11.19-5: a toast over Pause on
   the Perks sheet, and over the labels round the Capital). */
const toasts = { queue: [], up: null, el: null, left: 0, tick: null, last: 0 };
const TICK = 200;
export function placeToasts() { if (toasts.el) showIfRoom(toasts.el); }
/* Take away every toast of one kind, showing or waiting (review of 2026.11.19-3: the lost toast from the town sat over the
   map's town labels when the map opened, and the map already shows that town on hold). */
export function dropToasts(kind) {
  toasts.queue = toasts.queue.filter(q => q.kind !== kind);
  if (toasts.up && toasts.up.kind === kind && toasts.el) { const t = toasts.el; toasts.el = null; t.remove(); unhide(); clearTimeout(toasts.tick); nextToast(); }
}
/* The last row of a tower stat's breakdown: the stat's own name in place of "Total" (Words theme 3 item 3). */
export const WHY_TOTAL = { dmg: 'Damage a hit', rate: 'Shots', range: 'Range', splash: 'Blast' };
/* Where a good goes in its town, for the card of the building that makes it: "The Sawmill takes 2 timber a second.",
   "The Sawmill, Smelter and Kiln take 4 timber a second.", "Glass goes to the Bulb Works." while they make none, or ''
   when no building here uses it. "Takes", so it never reads against the card's "Each glass uses 2 sand" (screenshot
   review of 2026.11.20-13). */
export function usedLine(used, g) {
  const n = used.ids.map(k => BUILDINGS[k].name);
  if (!n.length) return '';
  const who = n.length === 1 ? n[0] : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
  return used.rate >= .05 ? 'The ' + who + ' take' + (n.length > 1 ? '' : 's') + ' ' + perSecond(used.rate, g) + '.' : g.name + (/[^s]s$/.test(g.name) ? ' go' : ' goes') + ' to the ' + who + '.'; // "Boilers go" (review of 2026.11.20-14)
}
/* Every toast showing or waiting its turn, for the smoke test (a toast behind another is not on the page yet). */
export const toastsNow = () => [...(toasts.up ? [toasts.up.text] : []), ...toasts.queue.map(q => q.text)];
/* The screen box round a raider and its health bar (client pixels), or null when it is not on screen. A toast about a
   raider keeps off it (toast's avoid). */
export function foeBox(viewApi, id) {
  const p = viewApi && viewApi.projectFoe ? viewApi.projectFoe(id) : null;
  return p ? { left: p.x - FOE_BOX.x, right: p.x + FOE_BOX.x, top: p.y - FOE_BOX.up, bottom: p.y + FOE_BOX.down } : null;
}
export const FOE_BOX = { x: 80, up: 60, down: 95 }; // a boss stands about 100 px tall on a phone, below its bar's point
/* avoid: a function giving a screen box the toast keeps off, read once as it first shows, so the toast never hops after
   it (a raider walks on, but the toast stays where it was placed). */
// onTap: a toast that leads somewhere opens it on a tap (fix 3g item 2: a town's loss on the map, under an open card).
// words: its text again while it shows, read each tick, for a toast whose words follow the screen (a card opened after it)
export function toast(text, ms = 4000, { first = false, kind = '', avoid = null, onTap = null, words = null } = {}) {
  if ((toasts.up && toasts.up.text === text) || toasts.queue.some(q => q.text === text)) return;
  const item = { text, ms, kind, avoid, onTap, words };
  // A line that comes while a toast with a tap shows is said before it, and the tap toast waits at the front of the line
  // with the time it had left. So a tap on it never brings up a line that came while it showed, which read as the tap's
  // doing (fix 3j item 1: a tap on the Mesa's loss toast, then "Free Market is the law now." from the pick before it).
  // A plain line also goes ahead of a tap toast still waiting its turn, so the tap toast is always the last thing said.
  if (toasts.up && toasts.up.onTap && toasts.el && !onTap) {
    const q = toasts.up, t = toasts.el;
    q.ms = Math.max(2000, toasts.left); toasts.el = null; toasts.up = null; t.remove(); unhide(); clearTimeout(toasts.tick);
    toasts.queue.unshift(item, q); trimToasts(false); nextToast();
    return;
  }
  const tapAt = onTap ? -1 : toasts.queue.findIndex(q => q.onTap);
  if (first) toasts.queue.unshift(item); else if (tapAt >= 0) toasts.queue.splice(tapAt, 0, item); else toasts.queue.push(item);
  trimToasts(first);
  if (!toasts.up) nextToast();
}
/* At most 3 wait: the oldest plain line goes (the newest with first), never a toast with a tap, which leads somewhere. */
function trimToasts(first) {
  while (toasts.queue.length > 3) {
    const plain = toasts.queue.map((q, i) => q.onTap ? -1 : i).filter(i => i >= 0);
    const i = plain.length ? (first ? plain[plain.length - 1] : plain[0]) : (first ? toasts.queue.length - 1 : 0);
    toasts.queue.splice(i, 1);
  }
}
const boxes = sel => [...document.querySelectorAll(sel)].map(n => n.getBoundingClientRect()).filter(r => r.width && r.height);
/* The lowest edge of the top bar's two columns (one read per toast), or null to keep the place in the stylesheet. */
function underHud() {
  let y = 0;
  for (const b of boxes('.hud .hudleft, .hud .hudright')) y = Math.max(y, b.bottom);
  return y && y + 8 < innerHeight * .6 ? Math.round(y + 8) : null;
}
/* A toast never covers an open card (review 2026-11-18: "The Capital is built." sat on the card's title in landscape).
   A card on the right side (landscape) moves the toast into the space left of it. Exported for the smoke test. */
export function clearOfCards(t) {
  if (!t.isConnected) return;
  const a = t.getBoundingClientRect();
  for (const r of boxes('.card, .sheet')) {
    if (!(r.left > innerWidth * .35 && a.left < r.right && a.right > r.left)) continue; // a side card: center the toast in the space to its left
    const room = r.left - 20;
    t.style.maxWidth = Math.max(120, room - 12) + 'px'; t.style.left = Math.round(Math.max(10, room / 2 + 10 - Math.min(a.width, room - 12) / 2)) + 'px'; t.style.transform = 'none';
    return;
  }
}
/* The first height, from just under the top bar down, where the toast covers no part of the top bar, no card or sheet
   and no town label, or null when there is none. Exported for the smoke test. */
export function clearOfBadges(t, labels = true) {
  if (!t.isConnected) return null;
  const all = [...boxes('.hud .hudleft, .hud .hudright, .card, .sheet, .goodstrip, .lostcard' + (labels ? ', .mapbadge, .mapkeep' : '')), ...boxes('#coach').filter(r => r.height < innerHeight * .8)];
  if (toasts.el === t && toasts.up && toasts.up.box) all.push(toasts.up.box);
  const a = t.getBoundingClientRect(), from = underHud() ?? a.top;
  const hitAt = y => all.some(r => a.left < r.right && a.right > r.left && y < r.bottom && y + a.height > r.top);
  for (let y = Math.ceil(from); y + a.height < innerHeight - 8; y += 6) if (!hitAt(y)) return y;
  return null;
}
/* Place it: under the top bar, beside a side card, then at the first free height. False when there is no room. */
function placeToast(t) {
  if (!t.isConnected) return false;
  t.style.left = ''; t.style.transform = ''; t.style.maxWidth = '';
  const below = underHud(); t.style.top = below ? below + 'px' : '';
  clearOfCards(t);
  unhide();
  let y = clearOfBadges(t), hide = false;
  if (y === null && document.querySelector('.mapbadge')) { y = clearOfBadges(t, false); hide = true; }
  if (y === null) return false;
  t.style.top = y + 'px';
  // a building's level tag under it hides until it goes (review of 2026.11.19-6). In the town the toast never moves
  // down for the tags: they follow the camera, so it would hop about, and it never waits for them
  const a = t.getBoundingClientRect();
  for (const n of document.querySelectorAll(hide ? '.mapbadge, .tags .tag' : '.tags .tag')) { const r = n.getBoundingClientRect(); if (r.width && a.left < r.right && a.right > r.left && a.top < r.bottom && a.bottom > r.top) n.classList.add('undertoast'); }
  return true;
}
const unhide = () => { for (const n of document.querySelectorAll('.undertoast')) n.classList.remove('undertoast'); };
function showIfRoom(t) { const ok = placeToast(t); t.classList.toggle('wait', !ok); return ok; }
function nextToast() {
  clearTimeout(toasts.tick);
  const q = toasts.queue.shift();
  if (!q) { toasts.up = null; toasts.el = null; return; }
  const t = el('div', 'toast', forInput(q.text, padNow())); t.setAttribute('role', 'status');
  // a toast with a tap takes touches (the rest let them through to the map); the tap opens what it names and ends it
  if (q.onTap) { t.classList.add('tap'); t.addEventListener('click', () => { if (toasts.el !== t) return; toasts.el = null; t.remove(); unhide(); clearTimeout(toasts.tick); q.onTap(); nextToast(); }); }
  document.body.append(t);
  toasts.up = q; toasts.el = t; toasts.left = toasts.queue.length ? Math.min(q.ms, 2500) : q.ms; toasts.last = performance.now();
  q.box = q.avoid ? q.avoid() : null;
  showIfRoom(t);
  // placed again every tick: a card opened by the same tap, the new town's top bar after a switch, a sheet closing
  const tick = () => {
    if (toasts.el !== t) return;
    const now = performance.now(), dt = now - toasts.last; toasts.last = now;
    if (q.words) { const w = q.words(); if (w && w !== q.text) { q.text = w; t.textContent = forInput(w, padNow()); } }
    if (showIfRoom(t)) toasts.left -= dt; // its time only runs while it shows
    if (toasts.left > 0) { toasts.tick = setTimeout(tick, TICK); return; }
    t.classList.add('out'); toasts.tick = setTimeout(() => { t.remove(); unhide(); if (toasts.el === t) nextToast(); }, 220);
  };
  toasts.tick = setTimeout(tick, TICK);
}
