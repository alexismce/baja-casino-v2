import { mountPageShell } from './pageShell.js';
import { initSuiteShell } from './suite-shell.js';

function boot() {
  const activePage = document.body?.dataset?.page || document.body?.dataset?.suiteRoute || '';
  mountPageShell(activePage);
  void initSuiteShell();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
