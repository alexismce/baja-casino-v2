import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

test('no unsafe DOM sinks in browser-facing code', (t) => {
  const roots = ['apps/web-gateway/public', 'games'];
  const files = [];

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /\.(js|mjs|cjs)$/i.test(entry.name)) files.push(full);
    }
  }
  for (const root of roots) {
    if (fs.existsSync(root)) walk(root);
  }

  assert.ok(files.length > 0, 'browser-facing JS files found');

  const unsafePattern = /innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write\s*\(/;
  const violations = [];

  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (unsafePattern.test(lines[i])) {
        violations.push(`${file}:${i + 1}`);
      }
    }
  }

  if (violations.length > 0) {
    asserassert.fail(`Unsafe DOM patterns detected:\n${violations.join('\n')}`);
  }
});