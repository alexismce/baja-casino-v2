import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameSplash } from '../apps/web-gateway/public/core/gameSplash.js';

function createMockElement(tag) {
  return {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    src: '',
    alt: '',
    style: {},
    attributes: new Map(),
    children: [],
    parentNode: null,
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      contains(c) { return this._set.has(c); }
    },
    setAttribute(k, v) { this.attributes.set(k, v); },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      this.children = this.children.filter((c) => c !== child);
      child.parentNode = null;
      return child;
    }
  };
}

test('createGameSplash is a safe no-op when container is missing', () => {
  const splash = createGameSplash(null, { title: 'Test' });
  assert.doesNotThrow(() => splash.show('hi'));
  assert.doesNotThrow(() => splash.update('half', 50));
  assert.doesNotThrow(() => splash.hide());
  assert.doesNotThrow(() => splash.destroy());
});

test('createGameSplash mounts, updates clamped progress, and destroys cleanly', () => {
  const prevDoc = globalThis.document;
  globalThis.document = { createElement: createMockElement };
  try {
    const container = createMockElement('div');
    const splash = createGameSplash(container, {
      title: 'Vault 777',
      mode: 'authoritative',
      thumb: '/games/vault-777/thumb.webp'
    });

    splash.show('Loading...');
    assert.equal(container.children.length, 1);

    const overlay = container.children[0];
    assert.equal(overlay.className, 'bc-splash-overlay');

    splash.update('Clamped high', 180);
    const bar = overlay.children[0].children.find((c) => c.className === 'bc-splash-progress-track').children[0];
    assert.equal(bar.style.width, '100%');

    splash.update('Clamped low', -25);
    assert.equal(bar.style.width, '0%');

    splash.destroy();
    assert.equal(container.children.length, 0);
  } finally {
    globalThis.document = prevDoc;
  }
});