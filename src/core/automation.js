/* Automation (GDD.md, Automation): per-town switches that keep buying what the player already chose by hand.
   - Foremen (Auto-build) are hired per building (src/core/foremen.js); the sheet switches all of a town's on or off.
   - Auto-towers (opened by the War Office): one tower level every towerEvery seconds, the cheapest raise of a tower
     that stands, never a new tower and never past level 4 until the player picks that tower's path (or past 19 until they pick its second fork).
   - Auto-research (opened by the University): when the lab is idle, the cheapest next level of an item the player has
     researched at least once.
   - Keep trying the boss (opened with Auto-towers, owner 2026-11-17: "the town drops back and keeps playing, so
     Auto-towers can upgrade until it breaks through the gate"): after any loss, a boss that got through or a vault that
     fell, in play or away, the town never sits on hold. It plays the last wave it beat again and again, for its bounty,
     until a tower has gone up a level (or a new one stands) since the loss, then tries the wave it lost again; at its
     wall (the second loss in a row with no new best wave) it waits for WALL_UPS levels, as the player is asked. One coin
     loss per try, and every try meets stronger towers. Until 2026.11.22-2 it held its waves while it waited, and from
     about hour 3 of the idle run the Gulch sat on hold 45-60 minutes an hour and earned nothing (the idle Gulch wall).
   Each buys only when the price is at most AUTO.share of the coins on hand, so half the purse always stays.
   State: game.shared.auto[town id] = { towers, research, retry, wait, last, boss, raids, fell } where fell (optional,
   0 when missing) is the lowest wave lost since the last step (set from the 'breach' event), and raids (a won outpost
   only, optional, 0 when missing) is its breaches at the last raise (raidsHeld) and boss is the try in progress
   { wave, power, at, tries, go, need } (power: the town's tower levels when it lost; go: auto:retry was sent for this try;
   need: the levels it waits for, retryNeed, missing in older saves for 1); it survives a charter (the switches are the
   player's settings). It keeps working out of play and while time away is caught up.
   Events: 'auto:set' { town, kind, on }, 'auto:tower' { town, spot, level }, 'auto:research' { town, id, level },
   'auto:retry' { town, wave, tries }.
   - Call to arms (opened with it by the War Office, src/core/arms.js): calls the workers out when the boss is on the
     road or the vault is low (armsWanted). Off by default, like every switch. */
import { AUTO } from '../data/automation.js';
import { PATH_LEVEL } from '../data/towers.js';
import { founded } from './tree.js';
import { forkNext, towerCost, canPay, upgradeTower, setHold, bossWave, wavesOf, lanesOf, WALL } from './defense.js';
import { WALL_UPS } from './goals.js';
import { itemsOf, researchLevel, researchBlock, researchCost, startResearch } from './research.js';
import { hasForeman, foremanOn, setForeman } from './foremen.js';
import { armsOpen, armsBlock, callToArms } from './arms.js';
import { FOES } from '../data/foes.js';

export const KINDS = ['towers', 'research', 'retry', 'arms'];
export const autoOf = (game, town) => {
  const all = game.shared.auto || (game.shared.auto = {});
  return all[town.id] || (all[town.id] = { towers: false, research: false, retry: false, wait: 0, last: null, boss: null });
};
export const autoOpen = (game, kind) => kind === 'arms' ? armsOpen(game) : !!game.shared.tree && founded(game, AUTO.opens[kind]);
export const autoOn = (game, town, kind) => autoOpen(game, kind) && !!autoOf(game, town)[kind];
export const anyAuto = game => KINDS.some(k => autoOpen(game, k));
/* Seconds between two Auto-towers upgrades: shorter with each War Office upgrade. */
export const towerEvery = game => AUTO.towerEvery * AUTO.faster ** ((game.shared.tree && game.shared.tree.nodes.war) || 0);
const affords = (town, coins) => coins <= town.coins * AUTO.share + 1e-9;

/* Switch one on or off. Returns false while it is not open yet. */
export function setAuto(game, town, kind, on) {
  if (!KINDS.includes(kind) || !autoOpen(game, kind)) return false;
  const a = autoOf(game, town);
  a[kind] = !!on;
  game.bus.emit('auto:set', { town: town.id, kind, on: !!on });
  return true;
}

/* The raise Auto-towers buys next: the cheapest one of a standing tower, skipping towers that wait for a path. Returns
   { tower, cost } or null. `needPath` counts the towers held back for a path. */
export function nextTowerUp(town) {
  let best = null, needPath = 0;
  for (const t of town.towers || []) {
    if ((t.level + 1 === PATH_LEVEL && !t.path) || forkNext(t)) { needPath++; continue; } // the player picks a path or a fork by hand
    const c = towerCost(town, t.kind, t.level);
    if (!best || c.coins < best.cost.coins) best = { tower: t, cost: c };
  }
  return best ? { ...best, needPath } : needPath ? { tower: null, cost: null, needPath } : null;
}
/* Why Auto-towers is not buying right now: 'off', 'wait' (its clock), 'none' (no tower to raise), 'path' (every tower
   waits for a path), 'coins' (the raise costs more than half the coins, or its goods are short), or null. */
export function towerBlock(game, town) {
  if (!autoOn(game, town, 'towers')) return 'off';
  if (raidsHeld(game, town)) return 'won';
  const n = nextTowerUp(town);
  if (!n) return 'none';
  if (!n.tower) return 'path';
  if (!affords(town, n.cost.coins) || !canPay(town, n.cost)) return 'coins';
  if (autoOf(game, town).wait > 1e-9) return 'wait';
  return null;
}

/* A won outpost only meets light raids at its wave-10 strength, which its towers already beat, so Auto-towers raises
   one there only after a raid got through, one raise per raid lost (Evaluation 2, 2026-11-19: in the 12-hour idle run
   its biggest buys, up to 393K at once, went to Pine Hollow and Dry Creek while the Gulch waited for coins). The raids
   it has answered: autoOf(...).raids, the outpost's breaches at its last raise. */
export const raidsHeld = (game, town) => !!town.won && (town.breaches || 0) <= (autoOf(game, town).raids || 0);

/* The item Auto-research starts next: the cheapest next level of an item done at least once that can start now. */
export function nextResearch(town) {
  let best = null;
  for (const id of itemsOf(town)) {
    if (researchLevel(town, id) < 1 || researchBlock(town, id)) continue;
    const c = researchCost(town, id);
    if (affords(town, c) && (!best || c < best.cost)) best = { id, cost: c };
  }
  return best;
}

/* Keep trying the boss. The town holds its waves after losing a boss wave: its boss got through, or its vault fell
   on it. towerPower counts a tower's levels (a new tower counts too), so any raise or new tower since the loss shows. */
export const towerPower = town => (town.towers || []).reduce((n, t) => n + (t.level || 0) + 1, 0);
export const lostBoss = town => !!(town.waves && town.waves.autoHold && town.lost && (town.lost.why === 'boss' || bossWave(town, town.lost.wave)));
/* What Keep trying the boss takes up: any loss that holds the waves, a boss that got through or a vault that fell on a
   plain wave (Evaluation 2, 2026-11-19: in the 24 h idle run the Gulch's vault fell on wave 26-33 while away on every
   seed, and the town sat on hold for the whole day while Auto-towers kept raising its towers). */
export const lostTry = town => !!(town.waves && town.waves.autoHold && town.lost);
/* The tower levels a try waits for, set at the loss: one after a first loss, and WALL_UPS at the town's wall (it lost
   WALL times in a row with no new best wave, town.wall from fall in src/core/defense.js), the same count the strip asks
   of a player there (Evaluation 3 fix 3f: "make 8 tower upgrades" on the wall's card beside Auto's "Tries again after a
   tower goes up a level" read as two rules for one wall). */
export const retryNeed = town => { const w = town.wall; return w && w.best === (town.bestWave || 0) && (w.n || 1) >= WALL ? WALL_UPS : 1; };
/* A try's tower levels so far and the levels it waits for: [done, need], done never past need. */
export function retryUps(game, town) {
  const b = autoOf(game, town).boss, need = (b && b.need) || (lostTry(town) ? retryNeed(town) : 1);
  return [b && !lostTry(town) ? Math.max(0, Math.min(need, towerPower(town) - b.power)) : 0, need];
}
/* The town in play just lost its boss and will try again by itself. */
export const willRetry = (game, town) => autoOn(game, town, 'retry') && lostTry(town);
/* Where a try stands: null (no try, or the switch is off), 'again' (playing the last wave it beat again until a tower
   goes up a level, which Auto-towers will do), 'stuck' (the same, but Auto-towers cannot raise one: it is off, there is
   no tower, or every tower waits for its path), or 'climb' (a tower went up, so it plays on to the wave it lost). */
export function retryState(game, town) {
  if (!autoOn(game, town, 'retry') || town.won) return null;
  const a = autoOf(game, town).boss;
  if (!a && !lostTry(town)) return null;
  if (a && !lostTry(town) && towerPower(town) >= a.power + (a.need || 1)) return 'climb';
  const b = towerBlock(game, town);
  return b === 'off' || b === 'none' || b === 'path' ? 'stuck' : 'again';
}
/* The wave a town with a try on plays again while it waits: the one before the wave it lost. */
export const againWave = a => Math.max(1, a.wave - 1);
function retry(game, town, a) {
  if (town.won) { a.fell = 0; a.boss = null; return; }
  // a fresh loss: one the 'breach' event saw this step, or a town held after a loss (an old save, or the switch just turned on)
  const w = a.fell || (lostTry(town) ? town.lost.wave : 0);
  a.fell = 0;
  if (w) {
    const same = a.boss && a.boss.wave === w;
    a.boss = { wave: w, power: towerPower(town), at: town.t, tries: same ? a.boss.tries + 1 : 1, go: false, need: retryNeed(town) };
    if (town.waves.autoHold) setHold(game, town, false); // it keeps playing: the wave before the lost one comes again
  }
  const b = a.boss, ws = town.waves;
  if (!b) return;
  if (town.wave > b.wave) { a.boss = null; return; } // beaten
  if (ws.phase !== 'break' || ws.hold || town.wave !== b.wave) return;
  if (towerPower(town) < b.power + (b.need || 1)) town.wave = againWave(b); // not enough tower levels yet: the last wave it beat comes again
  else if (!b.go) { b.go = true; game.bus.emit('auto:retry', { town: town.id, wave: b.wave, tries: b.tries }); }
}

/* A wave the militia could save: one is on the road with its boss out, or the vault is low. */
/* A wave the militia could save: the boss is past AUTO.armsBoss.along of its road with more than AUTO.armsBoss.hp of
   its health left (the towers are not winning on their own), or the vault is low. At every boss wave it would stop
   the buildings for waves the towers win anyway (the idle bot's growth fell under its gate, 2026.11.21-10). */
export const armsWanted = town => {
  const ws = town.waves;
  if (!ws || ws.phase !== 'wave') return false;
  if (town.vault.hp < AUTO.armsVault * town.vault.max) return true;
  const lanes = lanesOf(town);
  return ws.foes.some(f => FOES[f.kind].boss && f.hp > AUTO.armsBoss.hp * f.max && f.s > AUTO.armsBoss.along * (lanes[f.lane || 0] || lanes[0]).length);
};

/* Foremen: the town's hired ones, and how many work. setForemen switches every one. */
export const foremenOf = town => Object.keys(town.foremen || {}).filter(id => hasForeman(town, id));
export const foremenWorking = town => foremenOf(town).filter(id => foremanOn(town, id)).length;
export function setForemen(town, on) { for (const id of foremenOf(town)) setForeman(town, id, on); }

function work(game, town, dt) {
  if (!game.shared.auto || !game.shared.auto[town.id]) return;
  const a = game.shared.auto[town.id];
  if (autoOn(game, town, 'towers')) {
    a.wait = Math.max(0, a.wait - dt);
    if (!towerBlock(game, town)) {
      const { tower } = nextTowerUp(town);
      if (upgradeTower(game, town, tower.spot)) {
        a.wait = towerEvery(game); a.last = { kind: tower.kind, level: tower.level };
        if (town.won) a.raids = town.breaches || 0;
        game.bus.emit('auto:tower', { town: town.id, spot: tower.spot, level: tower.level });
      }
    }
  }
  // Call to arms only with its own switch on (owner idea, 2026-11-20), and only when it can save the wave: the boss is
  // on the road, or the vault is down to AUTO.armsVault of its strength
  if (autoOn(game, town, 'arms') && armsWanted(town) && !armsBlock(game, town)) callToArms(game, town);
  if (autoOn(game, town, 'retry')) retry(game, town, a);
  else { if (a.boss) a.boss = null; a.fell = 0; }
  if (autoOn(game, town, 'research') && !town.lab && !town.labNext) { // a lined-up item is the player's pick
    const n = nextResearch(town);
    if (n && startResearch(game, town, n.id)) game.bus.emit('auto:research', { town: town.id, id: n.id, level: researchLevel(town, n.id) + 1 });
  }
}

export const automation = {
  id: 'automation',
  setup(game) {
    if (!game.shared.auto) game.shared.auto = {};
    // Keep trying the boss learns of every loss here, an in-play vault too (that one does not hold the waves)
    game.bus.on('breach', e => { const a = game.shared.auto && game.shared.auto[e.town]; if (a && a.retry && e.wave > 0) a.fell = a.fell ? Math.min(a.fell, e.wave) : e.wave; });
  },
  step(town, dt, game) { work(game, town, dt); },
};
