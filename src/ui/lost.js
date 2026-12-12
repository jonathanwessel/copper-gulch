/* What a town lost while the player was away, in plain words (owner rule, 2026-11-17: a town away that loses its vault
   or its boss wave holds its own waves until the player goes there). town.lost is set by fall() in src/core/defense.js:
   { why: 'vault' | 'boss', wave, back, coins }. */
import { FOES } from '../data/foes.js';
import { fmt } from './format.js';
import { willRetry, retryState, autoOf, retryNeed, retryUps } from '../core/automation.js';
import { bossWave, atWall, nextBoss } from '../core/defense.js';
import { WALL_UPS, wallUpsDone, upsCount } from '../core/goals.js';

/* The upgrades a town at its wall still asks for, as the strip counts them (RESUME_WALL): "8 tower upgrades", "3 more
   tower upgrades" (clarity fix 8ai: "upgrade its towers 8 times" read as 8 upgrades or 8 each)
   (clarity fix 8g: the card said "Tap towers and upgrade them" while the strip right under it counted 0 / 8 upgrades). */
export function wallUpsWords(town) { return upsWords(WALL_UPS - wallUpsDone(town), wallUpsDone(town)); }
const upsWords = (n, done) => (n <= 0 ? '' : n + (done ? ' more' : '') + (n === 1 ? ' tower upgrade' : ' tower upgrades'));

/* Keep trying the boss never holds: it climbs back to the wave before the one lost and plays there until a tower goes
   up a level. The line says what brings the boss back, with no wave number (review of 2026.11.23-7: "goes back up to
   wave 19 and stays there" was flagged a second time after its rewording, so by the twice-flagged rule it went). */
/* What a try waits for (retryNeed, retryUps in src/core/automation.js): a tower going up a level after a first loss,
   and at the town's wall the same count the strip asks of a player there, "8 tower upgrades" (Evaluation 3 fix 3f).
   need: given at the loss itself, when the try is not set up yet. */
function waitWords(game, town, need = null) {
  const [done, n] = need ? [0, need] : retryUps(game, town);
  // one form for every count of them, "1 tower upgrade" as "8 tower upgrades" (Evaluation 3 fix 3i item 1: a first loss
  // said "a tower is built or upgraded" in words where the wall counted)
  return upsWords(n - done, done);
}
const again = (game, town) => 'It tries again after ' + waitWords(game, town, retryNeed(town)) + '.';
/* The Auto sheet's line while a try waits: what it waits for, counted. */
export const retryWaitWords = (game, town) => waitWords(game, town);

/* The boss the town meets next (nextBoss): Thunder Mesa's war wagon at wave 10, its pirate airship after. */
export const bossName = town => ((FOES[nextBoss(town)] || FOES.wagon).name).toLowerCase();
const storeOf = town => town.def.store || 'vault';

/* The toast when it happens. here: the player is in this town now (it lost during time away). game: given, a town with
   Keep trying the boss on says it tries again by itself. */
export function lostToast(town, here = false, game = null, onMap = false, cardOpen = null) {
  const l = town.lost || { why: 'vault', back: town.wave };
  // on the map, the one tap that shows what happened. A map card open over the map can cover the town's label, so the
  // toast itself opens the town's card then (src/ui/map.js passes its tap), and with the town's own card open the card
  // already says it (Evaluation 3 fix 3g item 2: "Tap Thunder Mesa" while the Laws card covered Thunder Mesa)
  const where = town.def.short || town.def.name;
  const tapTo = !onMap ? '' : cardOpen === town.id ? '' : cardOpen ? ' Tap this message to see what happened.' : ' Tap ' + where + ' to see what happened.';
  if (game && willRetry(game, town)) return (l.why === 'boss' ? 'The ' + bossName(town) + ' got through in ' + town.def.name + '.' : 'The ' + storeOf(town) + ' in ' + town.def.name + ' fell.') + ' ' + again(game, town);
  if (here) return (l.why === 'boss' ? 'The ' + bossName(town) + ' got through while you were away.' : 'Your ' + storeOf(town) + ' fell while you were away.')
    + ' You dropped back to wave ' + l.back + '. Tap Resume waves when you are ready.';
  // which town and where to go, not what happened: the map card says that (review of 2026.11.20-15: one loss told three ways)
  // at its wall nothing calls the player there (no dot, no strip step), so the toast only says it
  // on the map, the label opens the card, which says what happened, in one step (Words theme 2 part 2b2: "Tap Thunder Mesa to see it" did
  // not say whether it showed the town or the wave)
  if (atWall(town)) return town.def.name + ' lost ' + (l.wave ? 'wave ' + l.wave : 'a wave') + ' again. Its waves are on hold.' + tapTo;
  // the wave it went back to, so the lost wave and the label's lower wave read as one story (fix 3c item 3)
  const back = l.wave && l.back && l.back < l.wave ? ' and went back to wave ' + l.back : '';
  return town.def.name + ' lost ' + (l.wave ? 'wave ' + l.wave : 'a wave') + back + '.'
    + (onMap ? tapTo : ' Tap Map to go there.'); // one step: the map card says the rest (lostLine). Review of 2026.11.19-9: four steps in one toast
}
/* The card when the boss gets through in the town in play (boss waves are gates, owner rule 2026-11-17): what
   happened, and what to do. The waves are on hold until the player taps Resume waves or Call now. */
export function lostCard(town, game = null) {
  const l = town.lost || { wave: town.wave, back: town.wave, coins: 0 };
  const retry = game && willRetry(game, town);
  // a fallen vault holds the town in play only at its wall (atWall: the second loss in a row with no new best wave)
  // a boss that gets in loses its wave with hits left, which the Vault sheet does not say, so the card says it once
  // (clarity fix 8k: "The war wagon got through." beside a vault that loses only at 0 hits left)
  // the vault is whole again at once, so the card says so beside the wave bar's full Hits left (Evaluation 3 fix 3f)
  // at its wall the card says the losses in a row, never "again" on what happened: the first loss may have been the
  // other kind (fix 3h's read: "Your vault fell again" after a war wagon got through, while the vault never fell)
  const what = l.why === 'boss' ? 'The ' + bossName(town) + ' got through. ' + LOSES : 'Your ' + storeOf(town) + ' fell and was rebuilt.';
  const row = atWall(town) ? ' You lost ' + ((l.n || 2) === 2 ? 'two' : l.n) + ' waves in a row.' : '';
  return {
    title: 'Wave ' + l.wave + ' lost',
    lines: [what + ' You dropped back to wave ' + l.back + (l.coins > 0 ? ' and lost ' + fmt(l.coins) + ' coins.' : '.') + row,
      // what to do next is the goal strip's (clarity fix 8ac: the card said the strip's step again under it)
      // the wave it tries again, as Auto's box says it ("Then it tries wave 14 again"): a vault that fell on a plain wave
      // brings no boss back (fix 3i: "The war wagon comes back" after the vault fell on wave 14)
      retry ? 'It tries wave ' + l.wave + ' again after ' + waitWords(game, town, retryNeed(town)) + '.' : 'Your waves are on hold.'],
  };
}
/* The line on the town's map card while it tries its boss again (Keep trying the boss): playing the last wave it beat
   again until a tower goes up, stuck (Auto-towers cannot raise one), or playing on to the wave it lost. */
export function retryLine(game, town) {
  const st = retryState(game, town), a = autoOf(game, town).boss, here = town.def.short || town.def.name;
  const w = a ? a.wave : (town.lost || {}).wave, what = w && !bossWave(town, w) ? 'wave ' + w : 'the ' + bossName(town);
  if (st === 'climb') return here + (what.startsWith('wave') ? ' fights ' + what + ' again.' : ' fights ' + what + ' again at wave ' + w + '.');
  if (st === 'stuck') { const [done, n] = retryUps(game, town); return 'Play ' + here + (n <= 1 ? ' and build or upgrade a tower.' : ' and make ' + upsWords(n - done, done) + '.') + ' Then it fights ' + what + ' again.'; }
  // the loss and what it does now (review of 2026.11.20-18: the line never said the town lost)
  // it keeps fighting meanwhile, so the line never reads as waiting beside Fighting (review of 2026.11.23-9)
  // it names Auto, whose switch does this, so a town beside it On hold after the same loss reads as the switch off,
  // not a second rule (review of 2026.11.23-10)
  // and that it went back, so Fighting a lower wave beside it reads right (review of 2026.11.23-13)
  // what happens next, not how Auto works (clarity fix 8ai: "Auto tries it again after a tower goes up a level" read as a manual)
  // clarity fix 8av item 5: the 8ai line read as a narrator beside "Fighting wave 18", the line's third flag, so by the
  // twice-flagged rule it is a stat box on the card now (retryStat), and no sentence
  return null;
}
/* The card's stat box while a town that lost plays back up to try again once a tower goes up (retryState 'again'): the
   wave it lost and when it tries it again, beside Hits left and Coins. null in every other state. */
export function retryStat(game, town) {
  if (retryState(game, town) !== 'again') return null;
  const a = autoOf(game, town).boss, w = a ? a.wave : (town.lost || {}).wave;
  // what happened as its label and what comes next as its value: "Next try" over a gold "Wave 20" beside "Fighting
  // wave 18" read as a goal or a mistake (fresh-eyes read of this release's first shots)
  // Words theme 2 part 2a (8ba item 1): "Tries again / After a tower upgrade" beside "Fighting wave 18" read as a
  // contradiction and did not say who tries or what to tap, so the value is what the player can tap, and the sub why;
  // the fresh-eyes read of the first build still saw "Lost wave 20" beside "Fighting wave 18" with nothing saying the
  // town went back (the fifth flag), so the label says it went back, and the sub names the wave
  // at its wall the try waits for the strip's count, shown as the strip shows it (Evaluation 3 fix 3f)
  const [done, n] = retryUps(game, town);
  // Evaluation 3 fix 3i item 1: the gold "Build or upgrade a tower" read as an order beside Auto-towers at work, and
  // "0 / 8 upgrades" named no towers, so the value is the strip's count in its one form (upsCount)
  return w ? { label: 'Back from wave ' + w, value: upsCount(done, n), sub: 'Then it tries wave ' + w + ' again' } : null;
}
/* The warning line on the town's map card while its waves are on hold: what happened and the wave it went back to
   (review of 2026.11.20-4: "got through. The vault is full again." read as a contradiction). */
// a fallen vault is whole again at once, so the line says so beside the card's full Hits left (Evaluation 3 fix 3f: "The
// vault fell. Back to wave 18." beside "Hits left 16" did not say it was mended)
// It names the wave lost beside the wave it went back to, as Auto's "Back from wave 20" does (fix 3h item 3: the
// player's cards said only "Back to wave 18" and Auto's only the lost wave)
// A boss that gets through loses its wave with hits left: the in-town card and the map card say it in these words
// (Evaluation 3 fix 3i item 3: map-lost showed "Hits left Full" beside "got through" with no word why it lost)
const LOSES = 'That loses the wave, even with hits left.';
function whatHappened(town) {
  const l = town.lost || {}, on = l.wave ? ' on wave ' + l.wave : '';
  return l.why === 'boss' ? 'The ' + bossName(town) + ' got through' + on + '. ' + LOSES : 'The ' + storeOf(town) + ' fell' + on + ' and was rebuilt.';
}
/* At its wall the line says why it asks for more than a first loss: the losses in a row, in the tip card's words
   ("After two losses in a row", fix 3h item 2: the jump from more towers to 8 upgrades read as random). Said as what
   happened, not as a rule: "After two losses in a row, tap Play" read as wait for two losses (the read of 2026.12.12-6). */
const inARow = l => 'You lost ' + ((l.n || 2) === 2 ? 'twice' : l.n + ' times') + ' in a row. Tap';
export function lostLine(town) {
  const l = town.lost || { why: 'vault' };
  // at its wall (lost twice with no new best wave between) it asks for upgrades first, as the strip there does
  // clarity fix 8f: "Back to wave 18 again" said back twice, and "Tap Play Copper Gulch" sat right above that button, so "Play it" points at it
  // theme 3a: "Play it, make 8 tower upgrades, then tap Resume waves" read as a manual and "Play it" as unclear, the
  // second flag (8f, then the read of 2026.12.03-6); the label now counts the upgrades, and the line takes the plain
  // loss line's form, which names the card's own button (the read of 2026.12.04-1: "then tap Resume waves" with no
  // Resume button on the card, while the plain loss said Tap Play Copper Gulch)
  const play = ' Tap Play ' + (town.def.short || town.def.name);
  // a first loss says what the strip there says (RESUME_LOST, "Build more towers"), so the three ways back read as one
  // ladder: build more towers, then at the wall 8 upgrades (Evaluation 3 fix 3b item 4: "then Resume waves" here beside
  // "make 8 tower upgrades" on the wall's card read as two rules for one town)
  if (atWall(town)) { const n = wallUpsWords(town); return whatHappened(town) + (l.back ? ' Back to wave ' + l.back + '.' : '') + (n ? play.replace(' Tap', ' ' + inARow(l)) + ', make ' + n + ', then tap Resume waves.' : play + ', then tap Resume waves.'); }
  return whatHappened(town) + (l.back ? ' Back to wave ' + l.back + '.' : '') + play + ', build or upgrade a tower, then tap Resume waves.'; // the strip's step (RESUME_LOST, fix 3i); the button under it names the town (review of 2026.11.20-15)
}
