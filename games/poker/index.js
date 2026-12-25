/* LOCAL DEMO ONLY: Simulated table; do not award authoritative VC until server deck/turns/eval exist. */
export default class PokerDemoGame {
  constructor(manifestOrOptions = {}) {
    if (manifestOrOptions && manifestOrOptions.manifest) {
      this.manifest = manifestOrOptions.manifest;
      this.mountEl = manifestOrOptions.mountEl || null;
      this.dockEl = manifestOrOptions.dockEl || null;
      this.gateway = manifestOrOptions.gateway || null;
    } else {
      this.manifest = manifestOrOptions;
      this.mountEl = null;
      this.dockEl = null;
      this.gateway = null;
    }
    this.demoOnly = true;
    this.statusEl = null;
  }

  async mount(container = this.mountEl) {
    if (!container) {
      this.renderNotice();
      return;
    }
    this.mountEl = container;
    if (typeof container.replaceChildren === 'function') {
      container.replaceChildren();
    }

    const wrap = document.createElement('div');
    wrap.className = 'demo-cartridge-wrap';

    const title = document.createElement('h2');
    title.className = 'demo-cartridge-title';
    title.textContent = this.manifest?.title || "Baja Hold'em (Local Demo)";

    const badge = document.createElement('div');
    badge.className = 'demo-cartridge-badge';
    badge.textContent = 'VIRTUAL CREDITS ONLY · DEMO TABLE';

    const status = document.createElement('div');
    status.id = 'poker-status';
    status.className = 'demo-cartridge-status';
    status.textContent = 'Local simulation only — no authoritative VC settlement.';
    this.statusEl = status;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'demo-cartridge-btn';
    btn.textContent = 'Deal Demo Hand';
    btn.addEventListener('click', () => void this.onAction('deal'));

    wrap.append(title, badge, status, btn);
    container.appendChild(wrap);
  }

  renderNotice() {
    const target = this.mountEl?.querySelector?.('#poker-status') || this.statusEl;
    if (target) {
      target.textContent = 'Local simulation only — no authoritative VC settlement.';
    }
  }

  async onAction() {
    const target = this.mountEl?.querySelector?.('#poker-status') || this.statusEl;
    if (target) {
      target.textContent = 'Demo hand dealt — local simulation only (no authoritative VC settlement).';
    } else {
      this.renderNotice();
    }
  }

  async onEvent(name) {
    if (name === 'game:action') {
      await this.onAction('deal');
    }
  }

  async unmount() {
    this.destroy();
  }

  destroy() {
    if (this.mountEl && typeof this.mountEl.replaceChildren === 'function') {
      this.mountEl.replaceChildren();
    }
    this.statusEl = null;
  }
}
