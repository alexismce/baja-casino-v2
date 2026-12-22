/* LOCAL DEMO ONLY: Simulated table; do not award authoritative VC until server deck/turns/eval exist. */
export default class PokerDemoGame {
  constructor({ manifest, mountEl, dockEl, gateway }) {
    this.manifest = manifest;
    this.mountEl = mountEl;
    this.dockEl = dockEl;
    this.gateway = gateway;
    this.demoOnly = true;
  }

  async mount() {
    this.renderNotice();
  }

  renderNotice() {
    const target = this.mountEl?.querySelector?.('#poker-status');
    if (target) {
      target.textContent = 'Local simulation only — no authoritative VC settlement.';
    }
  }

  async onAction() {
    this.renderNotice();
  }

  destroy() {}
}
