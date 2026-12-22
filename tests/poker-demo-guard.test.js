import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('poker manifest and module stay flagged as demoOnly non-authoritative', () => {
  const manifestPath = path.resolve('games/poker/manifest.json');
  const entryPath = path.resolve('games/poker/index.js');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const source = fs.readFileSync(entryPath, 'utf8');

  assert.equal(manifest.demoOnly, true);
  assert.equal(manifest.economy?.authoritativeSettlement, false);
  assert.match(source, /LOCAL DEMO ONLY/);
});
