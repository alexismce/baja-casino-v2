import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadCandyGameClass() {
  const candidates = [
    path.resolve('games/candy-cluster/index.js'),
    path.resolve('games/candy-cluster/game.js')
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) return null;

  let source = fs.readFileSync(filePath, 'utf8');
  // Strip ESM import/export wrappers for lightweight VM evaluation if needed
  source = source
    .replace(/^\s*import\s+.*?;\s*$/gm, '')
    .replace(/export\s+default\s+class\s+/, 'class ')
    .replace(/export\s+class\s+/, 'class ');

  const classMatch = source.match(/class\s+([A-Za-z0-9_]+)/);
  if (!classMatch) return null;

  const context = vm.createContext({
    Math,
    Array,
    Object,
    Number,
    String
  });
  vm.runInContext(`${source}\nthis.__CandyClass = ${classMatch[1]};`, context);
  return context.__CandyClass;
}

function makeFakeElements() {
  const statusEl = { textContent: '' };
  const mountEl = {
    querySelector(sel) {
      return sel === '#candy-status' ? statusEl : null;
    }
  };
  return { mountEl, statusEl };
}

function hasThreeInARow(grid) {
  for (let i = 0; i < grid.length; i++) {
    const val = grid[i];
    if (i % 6 >= 2 && grid[i - 1] === val && grid[i - 2] === val) return true;
    if (i >= 12 && grid[i - 6] === val && grid[i - 12] === val) return true;
  }
  return false;
}

test('candy-cluster shuffle does not trigger cascades or award VC', async (t) => {
  const CandyClass = loadCandyGameClass();

  if (!CandyClass) {
    t.skip('No Candy Cluster JS module found under games/candy-cluster/');
    return;
  }

  let cascadeCalls = 0;
  let walletCalls = 0;
  let clickCalls = 0;

  const { mountEl, statusEl } = makeFakeElements();
  const instance = Object.create(CandyClass.prototype);

  instance.mountEl = mountEl;
  instance.dockEl = {};
  instance.gems = [0, 1, 2, 3, 4, 5];
  instance.grid = Array.from({ length: 36 }, (_, i) => i % 6);
  instance.selected = { row: 0, col: 0 };
  instance.combo = 3;
  instance.lastReward = 250;
  instance.gateway = {
    playSfx(name) {
      if (name === 'click') clickCalls++;
    },
    placeAction() {
      walletCalls++;
      throw new Error('shuffle must not call placeAction');
    }
  };
  instance.wallet = {
    delta() {
      walletCalls++;
      throw new Error('shuffle must not mutate wallet');
    }
  };
  instance.resolveCascades = () => {
    cascadeCalls++;
  };
  instance.draw = () => {};
  instance.renderDock = () => {};

  await instance.onAction('shuffle');

  assert.equal(cascadeCalls, 0, 'resolveCascades must not be called on shuffle');
  assert.equal(walletCalls, 0, 'wallet/gateway must not award VC on shuffle');
  assert.equal(clickCalls, 1, 'click SFX should still fire');
  assert.equal(instance.combo, 0, 'combo should reset to 0');
  assert.equal(instance.lastReward, 0, 'lastReward should reset to 0');
  assert.equal(instance.selected, null, 'selection should clear');
  assert.equal(instance.grid.length, 36, 'grid should keep 36 cells');
  assert.equal(hasThreeInARow(instance.grid), false, 'shuffled grid should have no 3-in-a-row');
  assert.match(statusEl.textContent, /no VC awarded/i);
});