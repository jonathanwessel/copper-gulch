/* The foot of a card with a bar pinned to its bottom edge (the map card's Play or Start): while more lies below the
   bar, a shade above it says so, and the card is made a little shorter so it stops at a row's edge and no line rests
   half under the bar (clarity fix 8ai: in landscape the town card's last line sat cut under Play with nothing to say
   there was more). The building card does the same in src/ui/play.js (cardMore and trimCard, clarity fixes 8l and 8v).
   card: the scrolling card; pinSel: the pinned bar's selector, from the card. Returns { tick(key), reset() }: tick
   reads the card (four or five times a second is enough) and trims it again only when key, the card's size or its rows
   change; reset clears the trim when the card closes. */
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
    const p = pin.getBoundingClientRect(), c = card.getBoundingClientRect();
    // the rows shift down by the cut, so the bar's top lands in the gap between the row it cut and the one before
    const rows = [...card.children].filter(n => n !== pin && n.getClientRects().length).map(n => n.getBoundingClientRect()).sort((a, b) => a.top - b.top);
    const i = rows.findIndex(r => r.top < p.top - 1 && r.bottom > p.top + 1);
    if (i < 0) return;
    const above = rows.slice(0, i).reduce((m, r) => Math.max(m, r.bottom), c.top), cut = Math.ceil(p.top - (above + rows[i].top) / 2);
    if (cut > 0 && c.height - cut >= 140) card.style.maxHeight = Math.round(c.height - cut) + 'px';
  };
  card.addEventListener('scroll', shade, { passive: true });
  return {
    tick(key = '') { trim(key); shade(); },
    reset() { trimKey = ''; if (card.style.maxHeight) card.style.maxHeight = ''; card.classList.remove('more', 'morepin'); },
  };
}
