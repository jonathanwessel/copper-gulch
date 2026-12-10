// The audit's version check (tools/audit.js versionRules): src/version.js, sw.js and version.json carry one version and
// one note, as tools/bump-version.js stamps them. 2026.12.10-8 was stamped by hand and kept the last release's note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionRules } from '../tools/audit.js';

const ver = (v, n) => "export const GAME_VERSION = '" + v + "';\nexport const GAME_NEWS = '" + n + "';\n";
const sw = v => "const VERSION = '" + v + "';\n";
const json = (v, n) => JSON.stringify({ version: v, notes: n }, null, 2) + '\n';

test('the repo stamps one version and one note in all three files', () => {
  assert.deepEqual(versionRules(), []);
});

test('a hand stamp that leaves the old note or an old version fails (seen red on 2026.12.10-8 as first stamped)', () => {
  assert.deepEqual(versionRules(ver('2026.12.10-8', 'a'), sw('2026.12.10-8'), json('2026.12.10-8', 'a')), []);
  assert.equal(versionRules(ver('2026.12.10-8', 'old note'), sw('2026.12.10-8'), json('2026.12.10-8', 'new note')).length, 1);
  assert.equal(versionRules(ver('2026.12.10-8', 'a'), sw('2026.12.10-7'), json('2026.12.10-8', 'a')).length, 1);
  assert.equal(versionRules(ver('2026.12.10-8', 'a'), sw('2026.12.10-8'), json('2026.12.10-7', 'a')).length, 1);
});
