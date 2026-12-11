// A toast with a tap (a town's loss on the map: "Tap this message to see it") never hides a line behind it that a tap
// would then bring up (Evaluation 3 fix 3j item 1: a tap on the Mesa's loss toast opened the Mesa's card, and then
// "Free Market is the law now." showed, queued behind it from the law picked before, which read as the tap's doing).
// A line that comes while a tap toast shows is said at once, the tap toast comes back after it with its time, and a tap
// on it then brings up nothing from before. Also the line limit (3 wait) never drops a tap toast.
// smoke.js runs toastCheck in the town at every size; `node tools/toast-check.js` runs it alone in Copper Gulch at phone
// size (under a minute, for seeing it red on a broken build). Returns a list of problems.
import { pathToFileURL } from 'node:url';

export async function toastCheck(page) {
  const r = await page.evaluate(async () => {
    const wait = ms => new Promise(res => setTimeout(res, ms)), P = await import(new URL('src/ui/play.js', location.href));
    const out = {};
    for (let i = 0; i < 80 && (document.querySelector('.toast') || P.toastsNow().length); i++) await wait(100); // the lines before it go first
    const shown = () => [...document.querySelectorAll('.toast')].filter(n => !n.classList.contains('out')).map(n => n.textContent);
    let tapped = 0;
    P.toast('Smoke tap line.', 6000, { onTap: () => { tapped++; } });
    await wait(300);
    out.tapUp = shown().join(' / ');
    P.toast('Smoke later line.', 900);
    await wait(150);
    // said at once, with the tap toast waiting right behind it
    out.laterFirst = shown().join(' / ');
    out.order = P.toastsNow().join(' / ');
    // the line limit keeps the tap toast while plain lines pile up behind
    for (const n of [1, 2, 3, 4]) P.toast('Smoke pile line ' + n + '.', 300);
    out.kept = P.toastsNow().includes('Smoke tap line.');
    let t = null;
    for (let i = 0; i < 60 && !t; i++) { await wait(100); t = [...document.querySelectorAll('.toast.tap')].find(n => n.textContent === 'Smoke tap line.' && !n.classList.contains('wait')); }
    out.back = !!t;
    if (t) { t.click(); await wait(300); }
    out.tapped = tapped;
    // after the tap, nothing that came while it showed is left to show up as the tap's doing
    out.after = P.toastsNow().join(' / ');
    P.dropToasts('');
    return out;
  });
  const bad = [];
  if (r.tapUp !== 'Smoke tap line.') bad.push('toasts: the tap toast did not show (' + r.tapUp + ')');
  if (r.laterFirst !== 'Smoke later line.') bad.push('toasts: a line that came while a tap toast showed waited behind it (showing ' + r.laterFirst + ')');
  if (!/^Smoke later line\. \/ Smoke tap line\./.test(r.order)) bad.push('toasts: the tap toast is not next after the line said before it (' + r.order + ')');
  if (!r.kept) bad.push('toasts: the line limit dropped the tap toast');
  if (!r.back) bad.push('toasts: the tap toast never came back');
  if (r.tapped !== 1) bad.push('toasts: a tap on the tap toast ran ' + r.tapped + ' times');
  if (/Smoke (later|pile) line/.test(r.after)) bad.push('toasts: a line that came while the tap toast showed is left after the tap (' + r.after + ')');
  toastCheck.last = r;
  return bad;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { start } = await import('./serve.js'), { chromium } = await import('./cdp.js');
  const srv = await start(0), b = await chromium.launch();
  let bad = ['did not run'];
  try {
    const p = await b.newPage({ viewport: { width: 400, height: 860 } });
    await p.goto(srv.url + '?coach=off&start=gulch');
    for (let k = 0; k < 150 && !(await p.evaluate(() => !!(window.CG && CG.ready))); k++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    for (let k = 0; k < 150 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 5))); k++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { const n = document.getElementById('newsOk'); if (n) n.click(); });
    bad = await toastCheck(p);
    console.log('read ' + JSON.stringify(toastCheck.last || null));
  } finally { await b.close(); srv.close(); }
  for (const x of bad) console.log('FAIL ' + x);
  console.log(bad.length ? 'toast-check red' : 'toast-check ok');
  process.exit(bad.length ? 1 : 0);
}
