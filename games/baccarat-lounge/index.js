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
    title.textContent = 'Baccarat Punto Banco';

    const desc = document.createElement('p');
    desc.textContent = 'Player, Banker, and Tie demo rounds.';

    const status = document.createElement('p');
    status.className = 'game-status';
    status.textContent = 'Demo mode ready — press DEAL.';

    root.append(title, desc, status);
    target.replaceChildren(root);
    this.root = root;
    this.statusEl = status;
  }

  onAction(action) {
    if (this.statusEl) {
      this.statusEl.textContent = 'Action: ' + String(action || 'deal') + ' (demo round)';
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