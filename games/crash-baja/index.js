export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.running = false;
    this.multiplier = 1.0;
    this.crashAt = 1.0;
    this.stake = 0;
    this.timer = null;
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
    root.className = 'game-root bc-crash';

    const header = document.createElement('div');
    header.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'Crash Multiplier (Demo)';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    header.append(title, this.balanceEl);

    this.multEl = document.createElement('div');
    this.multEl.className = 'bc-pocket bc-pocket--green';
    this.multEl.textContent = '1.00x';

    const bar = document.createElement('div');
    bar.className = 'bc-picks';
    this.cashBtn = document.createElement('button');
    this.cashBtn.type = 'button';
    this.cashBtn.className = 'bc-btn';
    this.cashBtn.textContent = 'CASH OUT';
    this.cashBtn.disabled = true;
    this.cashBtn.addEventListener('click', () => this.cashOut());

    this.launchBtn = document.createElement('button');
    this.launchBtn.type = 'button';
    this.launchBtn.className = 'bc-btn bc-btn--primary';
    this.launchBtn.textContent = 'LAUNCH';
    this.launchBtn.addEventListener('click', () => this.onAction('launch'));

    bar.append(this.cashBtn, this.launchBtn);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Press LAUNCH to climb, then CASH OUT before bust.';

    root.append(header, this.multEl, bar, this.statusEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.renderBalance();
    this.bindHostListeners();
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (action === 'launch' || action === 'primaryAction') this.onAction('launch');
      if (action === 'cashout') this.cashOut();
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0) this.bet = ev.detail.bet;
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:launch']) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }
  }

  renderBalance() {
    this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  cashOut() {
    if (!this.running) return;
    clearInterval(this.timer);
    this.running = false;
    this.cashBtn.disabled = true;
    const payout = Math.round(this.stake * this.multiplier);
    this.balance += payout;
    this.renderBalance();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'crash-baja' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'crash-baja', bet: this.stake, payout });
    this.statusEl.textContent = `Cashed out at ${this.multiplier.toFixed(2)}x (+${payout - this.stake} VC)`;
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (this.running) {
      this.cashOut();
      return;
    }
    if (action && action !== 'launch' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.balance <= 0) this.balance = 1000;
    this.stake = Math.min(this.bet, this.balance);
    this.balance -= this.stake;
    this.renderBalance();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'crash-baja' });

    const r = Math.max(0.0001, Math.random());
    this.crashAt = Math.min(15, Math.max(1.15, Number((0.99 / r).toFixed(2))));
    this.multiplier = 1.0;
    this.running = true;
    this.cashBtn.disabled = false;
    this.multEl.className = 'bc-pocket bc-pocket--green';
    this.statusEl.textContent = 'Climbing... hit CASH OUT before crash!';

    this.timer = setInterval(() => {
      this.multiplier = Number((this.multiplier + 0.08).toFixed(2));
      this.multEl.textContent = `${this.multiplier.toFixed(2)}x`;
      if (this.multiplier >= this.crashAt) {
        clearInterval(this.timer);
        this.running = false;
        this.cashBtn.disabled = true;
        this.multEl.className = 'bc-pocket bc-pocket--red';
        this.emitUI('vip:round', { gameId: this.manifest?.id || 'crash-baja', bet: this.stake, payout: 0 });
        this.statusEl.textContent = `Crashed at ${this.crashAt.toFixed(2)}x (-${this.stake} VC)`;
      }
    }, 90);
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      const action = payload?.action || this.manifest?.ui?.primaryAction || 'launch';
      this.onAction(action, payload?.payload || payload);
    }
  }

  unmount() {
    this.destroy();
  }

  destroy() {
    clearInterval(this.timer);
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}