// The page half of tools/lot-edge-probe.js: loaded into the shots' own page at the path scene (SHOT_PROBE), so it runs in
// the check's state (rule 12b). It slides the lot the goal names to points left of the open card's edge, one by one, and
// returns for each where the lot stands, whether its tag shows, the tag's box and the card's box.
export async function sweep() {
  const wait = ms => new Promise(r => setTimeout(r, ms)), R = v => Math.round(v);
  const G = await import(new URL('src/core/goals.js', location.href).href);
  const now = G.goalNow(CG.game), at = now && now.at ? now.at(G.goalContext(CG.game, CG.game.town)) || {} : {}, id = at.plot;
  const card = document.getElementById('card'), g = document.getElementById('goal');
  const out = { goal: g ? g.textContent.replace(/\s+/g, ' ').trim() : '', plot: id || null, card: !card.hidden, rows: [] };
  if (!id || card.hidden) return out;
  const p0 = CG.town.project(id), c0 = card.getBoundingClientRect();
  out.start = p0 && [R(p0.x), R(p0.y)];
  for (const dx of [120, 90, 70, 60, 50, 44, 36, 28, 20, 10]) {
    // a pan as the player's (the controller's stick): the camera keeps a selected pit clear of its card until the player
    // takes the map, and a tip's slide (bring) was undone by that keep, so the first run of this probe never moved the lot
    for (let k = 0; k < 3; k++) { const q = CG.town.project(id); if (!q) break; CG.town.rig.nudge(q.x - (c0.left - dx), q.y - 130); await wait(250); }
    await wait(400);
    const p = CG.town.project(id), t = document.querySelector('.tags .tag[data-plot="' + id + '"]'), c = card.getBoundingClientRect();
    const tb = t && !t.hidden ? t.getBoundingClientRect() : null;
    out.rows.push({ dx, p: p && [R(p.x), R(p.y)], shown: !!tb, text: tb ? t.textContent.replace(/\s+/g, ' ').trim() : '', tag: tb && [R(tb.left), R(tb.top), R(tb.right), R(tb.bottom)], card: [R(c.left), R(c.top), R(c.right), R(c.bottom)] });
  }
  return out;
}
