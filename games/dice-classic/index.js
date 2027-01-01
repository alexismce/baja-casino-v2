export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.target = 50; // roll under target (1-98)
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
    root.className = 'game-root bc-dice';

    const header = document.createElement('div');
    header.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'Classic Dice (Demo)';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    header.append(title, this.balanceEl);

    this.rollEl = document.createElement('div');
    this.rollEl.className = 'bc-pocket bc-pocket--black';
    this.rollEl.textContent = '--';

    const sliderWrap = document.createElement('div');
    sliderWrap.className = 'bc-picks';
    this.targetLabel = document.createElement('span');
    this.targetLabel.className = 'bc-pill';

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '5';
    slider.max = '95';
    slider.value = String(this.target);
    slider.addEventListener('input', () => {
      this.target = Number(slider.value);
      this.syncTarget();
    });
    sliderWrap.append(this.targetLabel, slider);

    const rollBtn = document.createElement('button');
    rollBtn.type = 'button';
    rollBtn.className = 'bc-btn bc-btn--primary';
    rollBtn.textContent = 'ROLL';
    rollBtn.addEventListener('click', () => this.onAction('roll'));

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Slide target and press ROLL.';

    root.append(header, this.rollEl, sliderWrap, rollBtn, this.statusEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.syncTarget();
    this.renderBalance();
    this.bindHostListeners();
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (action === 'roll' || action === 'primaryAction') this.onAction('roll');
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0) this.bet = ev.detail.bet;
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:roll']) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }
  }

  syncTarget() {
    const mult = (98 / this.target).toFixed(2);
    this.targetLabel.textContent = `Roll < ${this.target} (${mult}x)`;
  }

  renderBalance() {
    this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (action && action !== 'roll' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.balance <= 0) this.balance = 1000;
    const stake = Math.min(this.bet, this.balance);
    this.balance -= stake;

    const roll = Math.floor(Math.random() * 100) + 1;
    const won = roll < this.target;
    const payout = won ? Math.round(stake * (98 / this.target)) : 0;
    this.balance += payout;

    this.rollEl.className = `bc-pocket ${won ? 'bc-pocket--green' : 'bc-pocket--red'}`;
    this.rollEl.textContent = String(roll);
    this.renderBalance();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'dice-classic' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'dice-classic', bet: stake, payout });
    this.statusEl.textContent = won
      ? `Rolled ${roll} < ${this.target} — Won +${payout - stake} VC`
      : `Rolled ${roll} >= ${this.target} — Lost ${stake} VC`;
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      const action = payload?.action || this.manifest?.ui?.primaryAction || 'roll';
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