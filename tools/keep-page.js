// The page half of a keep probe (the stale cover fix, 2026-12-12): loaded into the shots' own page at a scene
// (SHOT_PROBE), it prints the camera's keep state beside the goal lot's look (tools/goal-lot-page.js): the selection's key,
// the gestures count it was taken at and now, the card cover the camera holds against the card's box on screen now, and
// the goal lot's slide verdict, so a slide judged on another selection or another cover shows.
// SHOT_SIZES=desk SHOT_NAMES=fork-crossbow SHOT_PROBE="import(new URL('tools/keep-page.js', location.href).href).then(m => m.keepLook())" node tools/shots.js <dir> gulch
export async function keepLook() {
  const L = await import(new URL('tools/goal-lot-page.js', location.href).href), r = CG.town.rig, R = v => Math.round(v);
  const card = document.querySelector('#card:not([hidden])'), cb = card && card.getBoundingClientRect();
  const lot = await L.look();
  return {
    keepWhy: r.keepWhy, also: r.also || null, keepKey: r.keepKey, keepG: r.keepG, gestures: r.gestures, alsoKey: r.alsoKey, alsoMoved: r.alsoMoved || null, zoomKey: r.zoomKey,
    slid: !!r.slid, cover: r.view.cover && Object.fromEntries(Object.entries(r.view.cover).map(([k, v]) => [k, R(v)])),
    card: cb && { l: R(cb.left), t: R(cb.top), r: R(cb.right), b: R(cb.bottom) }, open: lot.open, plot: lot.plot, plotSeen: lot.plotSeen,
  };
}
