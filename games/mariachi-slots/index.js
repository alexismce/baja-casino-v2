const SYMBOLS = ['🎸', '🌵', '🎺', '🌶️', '🪙', '7'];

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.stage = null;
    this.root = null;
    this.unsubs = [];
  }

  emitUI(eventName, payload) {
    if (typeof this.gateway?.emitUI === 'function') this.gateway.emitUI(eventName, payload);
    else if (typeof this.gateway?.emit === 'function') this.gateway.emit(eventName, payload);
    else if (typeof window !== 'undefined' && window.eventBus?.emit) window.eventBus.emit(eventName, payload);
  }

  mount(container, ctx = {}) {
    const stage = container && typeof container.replaceChildren === 'function' ? container : container?.stage || null;
    const opts = container && typeof container.replaceChildren === 'function' ? (ctx || {}) : (container || {});
    this.stage = stage;
    this.gateway = opts.gateway || this.gateway || null;
    if (typeof opts.balance === 'number' && Number.isFinite(opts.balance)) this.balance = opts.balance;
    if (!this.stage) return;

    const root = document.createElement('div');
    root.className = 'game-root bc-slots';

    const header = document.createElement('div');
    header.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'Golden Mariachi (5×3 Demo)';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    header.append(title, this.balanceEl);

    this.gridEl = document.createElement('div');
    this.gridEl.className = 'bc-plinko-board';

    const spinBtn = document.createElement('button');
    spinBtn.type = 'button';
    spinBtn.className = 'bc-btn bc-btn--primary';
    spinBtn.textContent = 'SPIN';
    spinBtn.addEventListener('click', () => this.onAction('spin'));

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Press SPIN for 5×3 lounge reels.';

    root.append(header, this.gridEl, spinBtn, this.statusEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.renderGrid([['🎸', '🌵', '🎺'], ['🪙', '7', '🌶️'], ['🎸', '🪙', '🌵'], ['🎺', '7', '🎸'], ['🌶️', '🌵', '🪙']]);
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

  renderGrid(reels) {
    const rows = [];
    for (let r = 0; r < 3; r += 1) {
      const rowEl = document.createElement('div');
      rowEl.className = 'bc-plinko-row';
      for (let c = 0; c < 5; c += 1) {
        const cell = document.createElement('div');
        cell.className = 'bc-card';
        cell.textContent = reels[c][r];
        rowEl.append(cell);
      }
      rows.push(rowEl);
    }
    this.gridEl.replaceChildren(...rows);
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (action && action !== 'spin' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.balance <= 0) this.balance = 1000;
    const stake = Math.min(this.bet, this.balance);
    this.balance -= stake;

    const reels = Array.from({ length: 5 }, () =>
      Array.from({ length: 3 }, () => SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)])
    );
    this.renderGrid(reels);

    const mid = reels.map((col) => col[1]);
    const wilds = reels.flat().filter((s) => s === '🎸').length;
    const sameMid = mid.every((s) => s === mid[0]);
    const mult = sameMid ? 12 : wilds >= 4 ? 3 : wilds >= 2 ? 1.5 : 0;
    const payout = Math.round(stake * mult);
    this.balance += payout;

    this.renderBalance();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'mariachi-slots' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'mariachi-slots', bet: stake, payout });
    this.statusEl.textContent = payout > 0
      ? `Mariachi hit (${mult}x) — Won +${payout - stake} VC`
      : `No payline match (-${stake} VC)`;
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      const action = payload?.action || this.manifest?.ui?.primaryAction || 'spin';
      this.onAction(action, payload?.payload || payload);
    }
  }

  unmount() {
    this.destroy();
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