// The page half of tools/goal-lot-probe.js: loaded into the shots' own page at a scene (SHOT_PROBE), so it runs in the
// check's state (rule 12b). For the lot the goal names it returns its middle and its plot's corners on screen, the top
// bar's pieces, the goal strip, the open card and the selected tower's box, whether its tag shows and where, and how much
// of the plot lies under a bar, the card or the goods strip (sampled on a grid over the plot).
export async function look() {
  const R = v => Math.round(v), G = await import(new URL('src/core/goals.js', location.href).href);
  const now = G.goalNow(CG.game), at = now && now.at ? now.at(G.goalContext(CG.game, CG.game.town)) || {} : {}, id = at.plot;
  const box = n => { if (!n || n.hidden || n.offsetParent === null) return null; const b = n.getBoundingClientRect(); return b.width && b.height ? [R(b.left), R(b.top), R(b.right), R(b.bottom)] : null; };
  const out = { goal: (document.getElementById('goal') || {}).textContent?.replace(/\s+/g, ' ').trim() || '', plot: id || null, open: CG.play.current ? CG.play.current() : null };
  out.strip = box(document.getElementById('goal')); out.card = box(document.querySelector('#card:not([hidden])')); out.goods = box(document.getElementById('goodsStrip'));
  out.sel = CG.play.selBox ? CG.play.selBox() : null; if (out.sel) out.sel = [R(out.sel.l), R(out.sel.t), R(out.sel.r), R(out.sel.b)];
  out.lotMark = CG.town.goalLot === undefined ? 'no goalLot' : CG.town.goalLot; out.slide = CG.town.rig.alsoMoved || null;
  if (!id) return out;
  const B = CG.game.town.def.board, [x, z] = B.plots[id], p = CG.town.project(id);
  out.mid = p && [R(p.x), R(p.y)];
  const pts = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const q = CG.town.projectPoint(x - 1 + i / 2, 0, z - 1 + j / 2); if (q) pts.push(q); }
  const xs = pts.map(q => q.x), ys = pts.map(q => q.y);
  out.plotBox = [R(Math.min(...xs)), R(Math.min(...ys)), R(Math.max(...xs)), R(Math.max(...ys))];
  const covers = [...document.querySelectorAll('.hudleft > *, .hudright > *, .hudright .side > *, #goal, #goodsStrip, #card:not([hidden]), #sheet')].filter(n => !n.hidden && n.offsetParent !== null);
  let off = 0, under = 0, on = 0;
  for (const q of pts) {
    if (q.x < 0 || q.y < 0 || q.x > innerWidth || q.y > innerHeight) { off++; continue; }
    if (covers.some(n => { const b = n.getBoundingClientRect(); return q.x > b.left && q.x < b.right && q.y > b.top && q.y < b.bottom; })) under++; else on++;
  }
  out.plotSeen = on + ' of ' + pts.length + ' points clear, ' + under + ' under a bar or card, ' + off + ' off screen';
  const t = document.querySelector('.tags .tag[data-plot="' + id + '"]');
  out.tag = t && !t.hidden ? { text: t.textContent.replace(/\s+/g, ' ').trim(), box: box(t), cls: t.className } : null;
  return out;
}
