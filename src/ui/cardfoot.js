/* The foot of a card with a bar pinned to its bottom edge (the map card's Play or Start): while more lies below the
   bar, a shade above it says so, and the card is made a little shorter so it stops at a row's edge and no line rests
   half under the bar (clarity fix 8ai: in landscape the town card's last line sat cut under Play with nothing to say
   there was more). The building card does the same in src/ui/play.js (cardMore and trimCard, clarity fixes 8l and 8v).
   card: the scrolling card; pinSel: the pinned bar's selector, from the card. Returns { tick(key), reset() }: tick
   reads the card (four or five times a second is enough) and trims it again only when key, the card's size or its rows
   change; reset clears the trim when the card closes. */
/* The lines of a card, each a box of text or a control, never a block that holds several of them (clarity fix 8af: the
   tower card's stats are one block of rows, so a trim that read the card's own children found no row's edge and left
   Blast cut at a fork card's foot, and a building card's last line half under its Upgrade bar in landscape). */
export function lineBoxes(card, pin) {
  const out = [];
  const walk = n => {
    for (const k of n.children) {
      if (k === pin || !k.getClientRects().length) continue;
      const cs = getComputedStyle(k); if (cs.visibility === 'hidden' || cs.position === 'absolute' || cs.position === 'fixed') continue;
      const kids = [...k.children];
      if (!kids.length || kids.every(x => getComputedStyle(x).display.startsWith('inline'))) { if (k.textContent.trim() || k.matches('button, .switch')) out.push(k.getBoundingClientRect()); }
      else walk(k);
    }
  };
  walk(card);
  return out;
}
/* The shade above a pinned bar, or at a card's foot, in px: a line keeps clear of it, as of the bar itself (clarity fix
   8af: the bar's 24 px shade dimmed a building card's whole last line in landscape). */
export const SHADE = 10;
/* A line the edge cuts: it starts above the edge (a pinned bar's top, or the card's own foot) and runs into the shade
   band over it. One rule for the trim and for the shots' card check. */
export const cutBy = (r, edge) => r.top < edge - 1 && r.bottom > edge - SHADE + 1;
/* How much shorter the card must be so no line rests across its edge or its shade: the edge moves up into the gap above
   the topmost line it cuts, with the shade in the gap where the gap has room (else the shade lies on the line above,
   which stays whole). Then only a line the new edge itself cuts moves it again: stepping up for the shade each time
   climbed a card of close lines to its top (smoke, a pick card at 667x375). keepButtons (a card with no pinned bar,
   whose Choose and Build buttons are its actions): no trim when it would cut one now in view; the foot's shade then
   lies on that row, which the shots' card check allows. */
/* An action on a card (Choose, Build), never a stat row that opens its breakdown. */
export const ACTION = 'button.btn';
export function trimBy(card, pin, edge, keepButtons = false) {
  const rows = lineBoxes(card, pin), top = card.getBoundingClientRect().top;
  const gapAbove = T => rows.filter(r => r.bottom <= T + 1).reduce((m, r) => Math.max(m, r.bottom), top);
  const first = rows.filter(r => cutBy(r, edge));
  if (!first.length) return 0;
  let T = Math.min(...first.map(r => r.top)), above = gapAbove(T), E = above + SHADE <= T ? (above + SHADE + T) / 2 : T;
  for (let n = 0; n < 6; n++) {
    const cut = rows.filter(r => r.top < E - 1 && r.bottom > E + 1);
    if (!cut.length) break;
    T = Math.min(...cut.map(r => r.top)); E = (gapAbove(T) + T) / 2;
  }
  if (keepButtons && [...card.querySelectorAll(ACTION)].some(b => { const r = b.getBoundingClientRect(); return r.height && r.top < edge - 1 && r.bottom > E + 1; })) return 0;
  return Math.ceil(edge - E);
}
export function cardFoot(card, pinSel) {
  let trimKey = '';
  const pinOf = () => (card.hidden ? null : card.querySelector(pinSel));
  const shade = () => {
    const m = !card.hidden && card.scrollHeight - card.scrollTop - card.clientHeight > 4;
    const pin = m && pinOf();
    const atFoot = !!pin && pin.getBoundingClientRect().bottom >= card.getBoundingClientRect().bottom - 4;
    if (card.classList.contains('more') !== (m && !atFoot)) card.classList.toggle('more', m && !atFoot);
    if (card.classList.contains('morepin') !== (m && atFoot)) card.classList.toggle('morepin', m && atFoot);
  };
  const trim = key => {
    const pin = pinOf();
    const sig = pin ? key + ':' + innerWidth + 'x' + innerHeight + ':' + card.scrollHeight + ':' + card.childElementCount : '';
    if (sig === trimKey) return;
    // measured untrimmed: a card that runs past its room has the same scroll height either way, so the key holds
    if (card.style.maxHeight) card.style.maxHeight = '';
    trimKey = sig;
    if (!pin || card.scrollTop > 2 || card.scrollHeight - card.clientHeight <= 4) return;
    const c = card.getBoundingClientRect(), cut = trimBy(card, pin, pin.getBoundingClientRect().top);
    // the rows shift down by the cut, so the bar's top lands in the gap between the line it cut and the one before
    if (cut > 0 && c.height - cut >= 140) card.style.maxHeight = Math.round(c.height - cut) + 'px';
  };
  card.addEventListener('scroll', shade, { passive: true });
  return {
    tick(key = '') { trim(key); shade(); },
    reset() { trimKey = ''; if (card.style.maxHeight) card.style.maxHeight = ''; card.classList.remove('more', 'morepin'); },
  };
}
