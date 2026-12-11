// Evaluation 3 fix 3g (2026-12-10): the loss toast on the map under an open card, and the foreman's line after its button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lostToast } from '../src/ui/lost.js';
import { textIssues } from '../tools/audit.js';

const mesa = () => ({ id: 'mesa', def: { name: 'Thunder Mesa', short: 'Thunder Mesa', boss: 'wagon' }, lost: { why: 'vault', back: 18, wave: 20 }, wave: 18 });

test('the loss toast on the map names the label when no card is open, the message when one is, and nothing on its own card', () => {
  assert.equal(lostToast(mesa(), false, null, true), 'Thunder Mesa lost wave 20 and went back to wave 18. Tap Thunder Mesa to see what happened.');
  assert.equal(lostToast(mesa(), false, null, true, 'capital'), 'Thunder Mesa lost wave 20 and went back to wave 18. Tap this message to see what happened.');
  assert.equal(lostToast(mesa(), false, null, true, 'mesa'), 'Thunder Mesa lost wave 20 and went back to wave 18.');
  // in a town the toast still sends the player to the map, whatever card the map had
  assert.equal(lostToast(mesa(), false, null, false, 'capital'), 'Thunder Mesa lost wave 20 and went back to wave 18. Tap Map to go there.');
  for (const s of [lostToast(mesa(), false, null, true, 'capital'), lostToast(mesa(), false, null, true, 'mesa')]) assert.deepEqual(textIssues(s), []);
});

test('the map passes its open card and a tap that opens the town to the loss toast, and a tap toast takes touches', () => {
  const map = fs.readFileSync('src/ui/map.js', 'utf8'), play = fs.readFileSync('src/ui/play.js', 'utf8'), css = fs.readFileSync('index.html', 'utf8');
  assert.match(map, /lostToast\(game\.towns\[e\.town\], false, game, true, openId\), 6000, \{ onTap: \(\) => openSite\(e\.town\), words: \(\) => lostToast\(game\.towns\[e\.town\], false, game, true, openId\) \}/);
  assert.match(play, /if \(q\.words\) \{ const w = q\.words\(\);/);
  assert.match(play, /if \(q\.onTap\) \{ t\.classList\.add\('tap'\); t\.addEventListener\('click'/);
  assert.match(css, /\.toast\.tap:not\(\.out\):not\(\.wait\) \{ pointer-events: auto;/);
  // another place's card opens at its top, not at the last card's scroll
  assert.match(map, /if \(openId !== id\) card\.scrollTop = 0;\s+openId = id;/);
});

test('the foreman line comes after its Hire foreman row, so a fold never shows it alone', () => {
  const play = fs.readFileSync('src/ui/play.js', 'utf8'), row = play.indexOf("fr.append(h);"), line = play.indexOf("'Once hired, a foreman upgrades this building for you.'");
  assert.ok(row > 0 && line > row && line - row < 200, 'the line right after the button row');
});
