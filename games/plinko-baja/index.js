const MULTIPLIERS = {
  low:    [2.1, 1.5, 1.2, 1.0, 0.7, 1.0, 1.2, 1.5, 2.1],
  medium: [5.0, 2.4, 1.4, 0.8, 0.4, 0.8, 1.4, 2.4, 5.0],
  high:   [18.0, 5.5, 2.0, 0.5, 0.2, 0.5, 2.0, 5.5, 18.0]
};

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.risk = 'medium';
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.dropping = false;
    this.stage = null;
    this.root = null;
    this.timer = null;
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
    root.className = 'game-root bc-plinko';

    const top = document.createElement('div');
    top.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'Plinko Baja';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    top.append(title, this.balanceEl);

    const riskBar = document.createElement('div');
    riskBar.className = 'bc-picks';
    this.riskButtons = {};
    for (const r of ['low', 'medium', 'high']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bc-btn';
      btn.textContent = `Risk: ${r.toUpperCase()}`;
      btn.addEventListener('click', () => {
        if (this.dropping) return;
        this.risk = r;
        this.syncRiskButtons();
        this.renderBuckets(-1);
      });
      this.riskButtons[r] = btn;
      riskBar.append(btn);
    }

    this.boardEl = document.createElement('div');
    this.boardEl.className = 'bc-plinko-board';
    this.rowsEls = [];
    for (let row = 0; row < 8; row += 1) {
      const rowEl = document.createElement('div');
      rowEl.className = 'bc-plinko-row';
      const pegs = [];
      for (let col = 0; col <= row + 1; col += 1) {
        const peg = document.createElement('span');
        peg.className = 'bc-peg';
        pegs.push(peg);
        rowEl.append(peg);
      }
      this.rowsEls.push(pegs);
      this.boardEl.append(rowEl);
    }

    this.bucketsEl = document.createElement('div');
    this.bucketsEl.className = 'bc-buckets';
    this.bucketEls = [];

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Pick a risk tier and press DROP.';

    const dropBtn = document.createElement('button');
    dropBtn.type = 'button';
    dropBtn.className = 'bc-btn bc-btn--primary';
    dropBtn.textContent = 'DROP';
    dropBtn.addEventListener('click', () => this.onAction('drop'));

    root.append(top, riskBar, this.boardEl, this.bucketsEl, this.statusEl, dropBtn);
    this.stage.replaceChildren(root);
    this.root = root;

    this.syncRiskButtons();
    this.renderBalance();
    this.renderBuckets(-1);
    this.bindHostListeners();
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (action === 'drop' || action === 'primaryAction') this.onAction('drop');
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0) this.bet = ev.detail.bet;
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:drop']) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }
  }

  syncRiskButtons() {
    for (const [k, btn] of Object.entries(this.riskButtons || {})) {
      btn.dataset.active = String(k === this.risk);
    }
  }

  renderBalance() {
    if (this.balanceEl) this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  renderBuckets(activeIdx) {
    const mults = MULTIPLIERS[this.risk];
    this.bucketEls = mults.map((m, idx) => {
      const el = document.createElement('span');
      el.className = 'bc-bucket';
      el.dataset.active = String(idx === activeIdx);
      el.textContent = `${m}x`;
      return el;
    });
    this.bucketsEl.replaceChildren(...this.bucketEls);
  }

  clearPegs() {
    for (const row of this.rowsEls) {
      for (const peg of row) peg.classList.remove('bc-peg--hit');
    }
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (this.dropping) return;
    if (action && action !== 'drop' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.balance <= 0) this.balance = 1000;
    const stake = Math.min(this.bet, this.balance);
    this.balance -= stake;
    this.renderBalance();
    this.renderBuckets(-1);

    this.dropping = true;
    const mults = MULTIPLIERS[this.risk];
    let slot = Math.floor(mults.length / 2);
    let step = 0;

    const stepDrop = () => {
      this.clearPegs();
      if (step < this.rowsEls.length) {
        const dir = Math.random() < 0.5 ? 0 : 1;
        slot = Math.max(0, Math.min(mults.length - 1, slot + (dir === 0 ? -1 : 1)));
        const rowPegs = this.rowsEls[step];
        const pegIdx = Math.min(rowPegs.length - 1, Math.floor((slot / mults.length) * rowPegs.length));
        rowPegs[pegIdx].classList.add('bc-peg--hit');
        step += 1;
        this.timer = setTimeout(stepDrop, 90);
        return;
      }

      const mult = mults[slot];
      const payout = Math.round(stake * mult);
      this.balance += payout;
      this.dropping = false;
      this.renderBuckets(slot);
      this.renderBalance();
      this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'plinko-baja' });
      this.emitUI('vip:round', { gameId: this.manifest?.id || 'plinko-baja', bet: stake, payout });
      this.statusEl.textContent = `Bucket ${mult}x — Returned ${payout} VC (net ${payout - stake >= 0 ? '+' : ''}${payout - stake} VC)`;
    };

    stepDrop();
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      const action = payload?.action || this.manifest?.ui?.primaryAction || 'drop';
      this.onAction(action, payload?.payload || payload);
    }
  }

  unmount() {
    this.destroy();
  }

  destroy() {
    clearTimeout(this.timer);
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}