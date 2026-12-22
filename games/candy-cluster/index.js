export default class CandyClusterGame {
  constructor({ manifest, mountEl, dockEl, gateway }) {
    this.manifest = manifest;
    this.mountEl = mountEl;
    this.dockEl = dockEl;
    this.gateway = gateway;
    this.gems = [0, 1, 2, 3, 4, 5];
    this.grid = this.createCleanGrid();
    this.selected = null;
    this.combo = 0;
    this.lastReward = 0;
  }

  async mount() {
    this.draw();
    this.renderDock();
  }

  createCleanGrid() {
    const size = Array.isArray(this.gems) && this.gems.length ? this.gems.length : 6;
    const grid = [];
    for (let i = 0; i < 36; i++) {
      const available = [];
      for (let gem = 0; gem < size; gem++) {
        const horizontal = i % 6 >= 2 && grid[i - 1] === gem && grid[i - 2] === gem;
        const vertical = i >= 12 && grid[i - 6] === gem && grid[i - 12] === gem;
        if (!horizontal && !vertical) available.push(gem);
      }
      grid.push(available[Math.floor(Math.random() * available.length)]);
    }
    return grid;
  }

  resolveCascades() {
    // Server-authoritative cascade evaluation will replace local scoring.
  }

  async onAction(act) {
    if (act === 'shuffle') {
      this.selected = null;
      this.combo = 0;
      this.lastReward = 0;
      this.grid = this.createCleanGrid();
      this.gateway?.playSfx?.('click');
      this.draw?.();
      this.renderDock?.();
      const statusEl = this.mountEl?.querySelector('#candy-status');
      if (statusEl) statusEl.textContent = 'Grid shuffled — no VC awarded';
    }
  }

  draw() {}
  renderDock() {}
  destroy() {}
}
