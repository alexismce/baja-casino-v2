const GLYPHS = ['⚡', '◈', '▲', '✦', '❖', '◎'];

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.stage = null;
    this.root = null;
    this.unsubs = [];
  }

  mount({ stage } = {}) {
    this.stage = stage || null;
    if (!this.stage) return;

    const root = document.createElement('div');
    root.className = 'game-root bc-neon-drift';

    const header = document.createElement('div');
    header.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'Neon Drift 2088 (5×4 Showcase)';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    header.append(title, this.balanceEl);

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'bc-plinko-board';

    const spinBtn = document.createElement('button');
    spinBtn.type = 'button';
    spinBtn.className = 'bc-btn bc-btn--primary';
    spinBtn.textContent = 'OVERDRIVE SPIN';
    spinBtn.addEventListener('click', () => this.onAction('spin'));

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'High-contrast neon showcase — press SPIN.';

    root.append(header, this.gridEl, spinBtn, this.statusEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.renderGrid(Array.from({ length: 4 }, () => Array.from({ length: 5 }, (_, i) => GLYPHS[i % GLYPHS.length])));
    this.renderBalance();
    this.bindHostListeners();
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (action === 'spin' || action === 'primaryAction') this.onAction('spin');
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0) this.bet = ev.detail.bet;
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:spin']) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }
  }

  renderBalance() {
    this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  renderGrid(rows) {
    const rowEls = rows.map((row) => {
      const rowEl = document.createElement('div');
      rowEl.className = 'bc-plinko-row';
      for (const glyph of row) {
        const cell = document.createElement('div');
        cell.className = 'bc-card';
        cell.textContent = glyph;
        rowEl.append(cell);
      }
      return rowEl;
    });
    this.gridEl.replaceChildren(...rowEls);
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (action && action !== 'spin' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.balance <= 0) this.balance = 1000;
    const stake = Math.min(this.bet, this.balance);
    this.balance -= stake;

    const rows = Array.from({ length: 4 }, () =>
      Array.from({ length: 5 }, () => GLYPHS[Math.floor(Math.random() * GLYPHS.length)])
    );
    this.renderGrid(rows);

    const counts = new Map();
    for (const g of rows.flat()) counts.set(g, (counts.get(g) || 0) + 1);
    const maxCluster = Math.max(...counts.values());
    const mult = maxCluster >= 9 ? 15 : maxCluster >= 7 ? 4 : maxCluster >= 6 ? 1.5 : 0;
    const payout = Math.round(stake * mult);
    this.balance += payout;

    this.renderBalance();
    this.statusEl.textContent = payout > 0
      ? `Cluster x${maxCluster} (${mult}x) — Won +${payout - stake} VC`
      : `Cluster x${maxCluster} — No payout (-${stake} VC)`;
  }

  destroy() {
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}