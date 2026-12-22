import test from 'node:test';
import assert from 'node:assert/strict';
import { appendSafeMessage, appendSafeBusEntry } from '../apps/web-gateway/public/core/safeDom.js';

// Stub document for safeDom which uses document.createElement / createTextNode
if (!globalThis.document) {
  globalThis.document = {
    createElement(tag) {
      const children = [];
      let ownText = '';
      return {
        tag,
        className: '',
        style: {},
        get textContent() {
          if (ownText) return ownText;
          return children.map(c => c.textContent || '').join('');
        },
        set textContent(v) {
          ownText = String(v);
          children.length = 0;
        },
        children,
        appendChild(el) { children.push(el); ownText = ''; },
        prepend(el) { children.unshift(el); ownText = ''; },
        append(...nodes) { nodes.forEach(n => { children.push(n); ownText = ''; }); },
        setAttribute() {},
        remove() {},
        get scrollHeight() { return 1000; },
        set scrollTop(_v) {}
      };
    },
    createTextNode(text) {
      return { textContent: String(text) };
    }
  };
}

// Minimal DOM stub sufficient for safeDom helpers
function makeContainer() {
  const children = [];
  return {
    className: '',
    children,
    appendChild(el) { children.push(el); },
    prepend(el) { children.unshift(el); },
    get scrollHeight() { return 1000; },
    set scrollTop(_v) { /* noop */ },
    get lastChild() {
      const child = children[children.length - 1];
      return child ? { remove() { const i = children.indexOf(child); if (i >= 0) children.splice(i, 1); } } : null;
    },
    querySelector() { return null; },
    remove() {}
  };
}

test('safeDom appendSafeMessage renders plain text', (t) => {
  const container = makeContainer();
  appendSafeMessage(container, 'Maya', 'Hello, world!');
  assert.equal(container.children.length, 1);
  const row = container.children[0];
  assert.equal(row.className, 'chat-msg');
  assert.ok(row.children[0].textContent.startsWith('Maya:'));
  assert.equal(row.children[1].textContent, 'Hello, world!');
});

test('safeDom renders HTML-looking input as text, not elements', (t) => {
  const container = makeContainer();
  appendSafeMessage(container, 'Evil', '<script>alert("xss")</script>');
  const content = container.children[0].children[1];
  assert.equal(content.textContent, '<script>alert("xss")</script>');
});

test('safeDom bus entry renders event name and payload', (t) => {
  const container = makeContainer();
  appendSafeBusEntry(container, 'wallet:sync', { balance: 100 });
  assert.equal(container.children.length, 1);
  assert.ok(container.children[0].textContent.includes('wallet:sync'));
  assert.ok(container.children[0].textContent.includes('100'));
});

test('safeDom preserves Unicode', (t) => {
  const container = makeContainer();
  appendSafeMessage(container, 'Sofía', '¡Hola! 🎰 Créditos: 1,234');
  const text = container.children[0].textContent;
  assert.ok(text.includes('Sofía'));
  assert.ok(text.includes('🎰'));
});

test('safeDom handles empty messages', (t) => {
  const container = makeContainer();
  appendSafeMessage(container, 'Dealer', '');
  assert.equal(container.children.length, 1);
  assert.ok(container.children[0].textContent.startsWith('Dealer:'));
});

test('safeDom bus entry enforces 50 entry cap', (t) => {
  const container = makeContainer();
  for (let i = 0; i < 55; i++) {
    appendSafeBusEntry(container, `event:${i}`, { i });
  }
  assert.equal(container.children.length, 50, 'should cap at 50 entries');
  assert.ok(container.children[0].textContent.includes('event:54'), 'newest entry should be at top');
});

test('safeDom no-op on missing container', (t) => {
  assert.doesNotThrow(() => appendSafeMessage(null, 'A', 'B'));
  assert.doesNotThrow(() => appendSafeBusEntry(null, 'x', {}));
});