// Words theme 2 part 2a: the map and Capital card words where a player read a wrong fact.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CAPITAL_ABOUT } from '../src/data/capital.js';

test('8ba item 4: the Capital before it is built names only coins, and a Done deeds row says where deeds are', () => {
  assert.doesNotMatch(CAPITAL_ABOUT, /Influence/);
  const map = fs.readFileSync(new URL('../src/ui/map.js', import.meta.url), 'utf8');
  // only on a Done row: a short row's line under it already says "Tap Perks in ..." (one fact once on a card)
  assert.match(map, /if \(r\.done\) \{ s\.firstChild\.append\(el\('small', 'sub', 'In Perks'\)\)/);
});
