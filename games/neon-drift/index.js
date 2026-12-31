export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.root = null;
    this.statusEl = null;
  }

  mount({ stage } = {}) {
    const target = stage || null;
    if (!target) return;

    const root = document.createElement('div');
    root.className = 'game-root';

    const title = document.createElement('h2');
    title.textContent = 'Neon Drift 2088';

    const desc = document.createElement('p');
    desc.textContent = 'High-contrast neon showcase demo.';

    const status = document.createElement('p');
    status.className = 'game-status';
    status.textContent = 'Demo mode ready — press SPIN.';

    root.append(title, desc, status);
    target.replaceChildren(root);
    this.root = root;
    this.statusEl = status;
  }

  onAction(action) {
    if (this.statusEl) {
      this.statusEl.textContent = 'Action: ' + String(action || 'spin') + ' (demo round)';
    }
  }

  destroy() {
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.statusEl = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}