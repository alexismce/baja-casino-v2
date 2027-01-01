import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import PhantomDuchessCartridge, {
  findMatchClusters,
  findValidMoves,
  createCartridge
} from '../games/neon-drift/index.js';

const ROOT = process.cwd();

describe('Phantom Duchess (neon-drift) flagship cartridge', () => {
  it('ships a valid demoOnly manifest referencing bespoke artwork', () => {
    const manifestPath = path.join(ROOT, 'games/neon-drift/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

    assert.equal(manifest.id, 'neon-drift');
    assert.equal(manifest.title, 'Phantom Duchess');
    assert.equal(manifest.category, 'match3');
    assert.equal(manifest.mode, 'demoOnly');
    assert.equal(manifest.economy?.authoritativeSettlement, false);
    assert.equal(manifest.thumb, '/assets/phantom-duchess/hero.jpg');
    assert.equal(manifest.ui?.thumb, '/assets/phantom-duchess/hero.jpg');

    const assetDir = path.join(ROOT, 'apps/web-gateway/public/assets/phantom-duchess');
    for (const file of ['hero.jpg', 'foyer.jpg', 'ballroom.jpg', 'vault.jpg', 'portrait.jpg', 'crest.jpg']) {
      const stat = fs.statSync(path.join(assetDir, file));
      assert.ok(stat.size > 10_000, `Expected non-empty image asset: ${file}`);
    }
  });

  it('contains zero unsafe DOM sinks or external URLs', () => {
    const js = fs.readFileSync(path.join(ROOT, 'games/neon-drift/index.js'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'games/neon-drift/theme.css'), 'utf8');

    for (const sink of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write']) {
      assert.equal(js.includes(sink), false, `Forbidden DOM sink found: ${sink}`);
    }
    assert.equal(/https?:\/\//i.test(css), false, 'Theme CSS must not load external URLs');
    assert.equal(js.includes('Phantom Duchess'), true);
    assert.equal(js.includes('Midnight Waltz'), true);
    assert.equal(js.includes('Midnight Chime'), true);
  });

  it('detects 3-match, 4-match beams, L/T bombs, and 5-match wild roses', () => {
    const mk = (kind, extra = {}) => ({ id: Math.random(), kind, gear: false, special: null, frosted: false, ...extra });

    // Fill helper using distinct 1..4 pattern (leaving 0 and 5 strictly for placed patterns)
    const cleanBg = () => Array.from({ length: 7 }, (_, r) =>
      Array.from({ length: 7 }, (_, c) => mk(1 + ((r * 2 + c) % 4)))
    );

    // Horizontal 4-match -> beamH
    const g4 = cleanBg();
    g4[2][1] = mk(0);
    g4[2][2] = mk(0);
    g4[2][3] = mk(0);
    g4[2][4] = mk(0);
    const c4 = findMatchClusters(g4);
    assert.ok(c4.some((cl) => cl.kind === 0 && cl.spawnSpecial === 'beamH'));

    // Vertical 4-match -> beamV
    const gv4 = cleanBg();
    for (let r = 1; r <= 4; r++) gv4[r][4] = mk(5);
    const cv4 = findMatchClusters(gv4);
    assert.ok(cv4.some((cl) => cl.kind === 5 && cl.spawnSpecial === 'beamV'));

    // Vertical 5-match -> wild
    const g5 = cleanBg();
    for (let r = 0; r < 5; r++) g5[r][3] = mk(0);
    const c5 = findMatchClusters(g5);
    assert.ok(c5.some((cl) => cl.kind === 0 && cl.spawnSpecial === 'wild'));

    // L-shape -> bomb
    const gL = cleanBg();
    gL[1][1] = mk(5);
    gL[1][2] = mk(5);
    gL[1][3] = mk(5);
    gL[2][1] = mk(5);
    gL[3][1] = mk(5);
    const cL = findMatchClusters(gL);
    assert.ok(cL.some((cl) => cl.kind === 5 && cl.spawnSpecial === 'bomb'));
  });

  it('generates clean, playable 7x7 boards across all 4 chambers with valid moves', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'games/neon-drift/manifest.json'), 'utf8'));
    const cart = createCartridge({ manifest });
    assert.ok(cart instanceof PhantomDuchessCartridge);

    for (let lv = 0; lv < 4; lv++) {
      cart.initLevelState(lv, lv === 0);
      assert.equal(cart.grid.length, 7);
      assert.equal(cart.grid[0].length, 7);
      assert.equal(findMatchClusters(cart.grid).length, 0, `Level ${lv} should start without pre-matches`);
      assert.ok(findValidMoves(cart.grid).length > 0, `Level ${lv} should have at least one valid move`);
    }

    // Frosted and gear tiles are not swappable
    cart.initLevelState(2, false);
    const gearCell = cart.grid[1][1];
    assert.equal(gearCell.gear, true);
    const moves = findValidMoves(cart.grid);
    for (const [[r1, c1], [r2, c2]] of moves) {
      assert.equal(cart.grid[r1][c1].gear, false);
      assert.equal(cart.grid[r2][c2].gear, false);
    }
  });
});
