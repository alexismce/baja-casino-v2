export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.availableBets = manifest?.economy?.availableBets || [10, 25, 50, 100, 250, 500];
    this.bet = manifest?.economy?.defaultBet || this.availableBets[0] || 10;
    this.balance = 1000;
    this.gateway = null;
    this.running = false;
    this.multiplier = 1.0;
    this.crashAt = 1.0;
    this.autoCashout = 0;
    this.stake = 0;
    this.history = [];
    this.points = [];
    this.rafId = null;
    this.startTime = 0;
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
    title.textContent = 'Crash Baja';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    header.append(title, this.balanceEl);

    this.historyEl = document.createElement('div');
    this.historyEl.className = 'cr-history';

    this.arenaEl = document.createElement('div');
    this.arenaEl.className = 'cr-arena';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cr-canvas';
    this.ctx = this.canvas.getContext('2d');

    const readout = document.createElement('div');
    readout.className = 'cr-readout';
    this.multEl = document.createElement('div');
    this.multEl.className = 'cr-mult';
    this.multEl.textContent = '1.00×';
    this.subEl = document.createElement('div');
    this.subEl.className = 'cr-sub';
    this.subEl.textContent = 'Ready for Launch';
    readout.append(this.multEl, this.subEl);
    this.arenaEl.append(this.canvas, readout);

    const controls = document.createElement('div');
    controls.className = 'cr-controls';

    const betField = document.createElement('div');
    betField.className = 'cr-field';
    const betLbl = document.createElement('span');
    betLbl.textContent = 'Wager (VC)';
    this.betRow = document.createElement('div');
    this.betRow.className = 'cr-bets';
    betField.append(betLbl, this.betRow);

    const autoField = document.createElement('label');
    autoField.className = 'cr-field';
    const autoLbl = document.createElement('span');
    autoLbl.textContent = 'Auto Cash Out (×)';
    this.autoInput = document.createElement('input');
    this.autoInput.type = 'number';
    this.autoInput.min = '0';
    this.autoInput.max = '25';
    this.autoInput.step = '0.1';
    this.autoInput.placeholder = 'Off';
    this.autoInput.className = 'cr-input';
    this.autoInput.addEventListener('change', () => {
      const v = Number(this.autoInput.value);
      this.autoCashout = Number.isFinite(v) && v >= 1.1 ? v : 0;
    });
    autoField.append(autoLbl, this.autoInput);

    const actions = document.createElement('div');
    actions.className = 'cr-actions';
    this.cashBtn = document.createElement('button');
    this.cashBtn.type = 'button';
    this.cashBtn.className = 'bc-btn bc-btn--cash';
    this.cashBtn.textContent = 'Cash Out';
    this.cashBtn.disabled = true;
    this.cashBtn.addEventListener('click', () => this.cashOut());

    this.launchBtn = document.createElement('button');
    this.launchBtn.type = 'button';
    this.launchBtn.className = 'bc-btn bc-btn--primary';
    this.launchBtn.textContent = 'Launch';
    this.launchBtn.addEventListener('click', () => this.onAction('launch'));
    actions.append(this.cashBtn, this.launchBtn);

    controls.append(betField, autoField, actions);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Choose a wager and press Launch. Cash out before the line crashes!';

    root.append(header, this.historyEl, this.arenaEl, controls, this.statusEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.renderBetChips();
    this.renderBalance();
    this.drawGraph('idle');
    this.bindHostListeners();
  }

  renderBetChips() {
    this.betRow.replaceChildren(
      ...this.availableBets.map((amt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bc-btn';
        b.dataset.active = String(amt === this.bet);
        b.textContent = String(amt);
        b.disabled = this.running;
        b.addEventListener('click', () => {
          this.bet = amt;
          this.renderBetChips();
        });
        return b;
      })
    );
  }

  renderHistory() {
    this.historyEl.replaceChildren(
      ...this.history.map((m) => {
        const chip = document.createElement('span');
        const cls = m >= 5 ? 'is-mega' : m >= 2 ? 'is-high' : 'is-low';
        chip.className = `cr-chip ${cls}`;
        chip.textContent = `${m.toFixed(2)}×`;
        return chip;
      })
    );
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (action === 'launch' || action === 'primaryAction') this.onAction('launch');
      if (action === 'cashout') this.cashOut();
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0) {
        this.bet = ev.detail.bet;
        this.renderBetChips();
      }
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:launch']) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }
  }

  renderBalance() {
    if (this.balanceEl) this.balanceEl.textContent = `${this.balance.toLocaleString()} VC`;
  }

  drawGraph(state = 'live') {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || 640));
    const h = Math.max(180, Math.floor(rect.height || 320));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = 1; i <= 6; i++) {
      const x = (w / 7) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    if (this.points.length < 2) return;
    const maxT = Math.max(4, this.points[this.points.length - 1].t);
    const maxM = Math.max(2.2, this.multiplier * 1.15);

    const strokeColor = state === 'crashed' ? '#fb7185' : state === 'cashed' ? '#fde68a' : '#34d399';
    const fillColor = state === 'crashed' ? 'rgba(244,63,94,0.18)' : state === 'cashed' ? 'rgba(251,191,36,0.2)' : 'rgba(52,211,153,0.18)';

    const toX = (t) => 28 + (t / maxT) * (w - 64);
    const toY = (m) => h - 24 - ((m - 1) / Math.max(0.5, maxM - 1)) * (h - 56);

    ctx.beginPath();
    ctx.moveTo(toX(this.points[0].t), h - 24);
    for (const pt of this.points) ctx.lineTo(toX(pt.t), toY(pt.m));
    const last = this.points[this.points.length - 1];
    ctx.lineTo(toX(last.t), h - 24);
    ctx.closePath();
    ctx.fillStyle = fillColor;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(toX(this.points[0].t), toY(this.points[0].m));
    for (const pt of this.points) ctx.lineTo(toX(pt.t), toY(pt.m));
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Glowing flight head dot
    const hx = toX(last.t);
    const hy = toY(last.m);
    ctx.beginPath();
    ctx.arc(hx, hy, state === 'crashed' ? 14 : 8, 0, Math.PI * 2);
    ctx.fillStyle = strokeColor;
    ctx.fill();
  }

  cashOut() {
    if (!this.running) return;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.running = false;
    this.cashBtn.disabled = true;
    this.launchBtn.disabled = false;
    this.renderBetChips();

    const payout = Math.round(this.stake * this.multiplier);
    this.balance += payout;
    this.arenaEl.className = 'cr-arena is-cashed';
    this.multEl.className = 'cr-mult is-cashed';
    this.subEl.textContent = `Cashed Out · +${(payout - this.stake).toLocaleString()} VC`;
    this.history.unshift(this.crashAt);
    this.history = this.history.slice(0, 10);
    this.renderHistory();
    this.drawGraph('cashed');
    this.renderBalance();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'crash-baja' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'crash-baja', bet: this.stake, payout });
    this.statusEl.textContent = `Cashed out at ${this.multiplier.toFixed(2)}× (would have crashed at ${this.crashAt.toFixed(2)}×) — Payout ${payout.toLocaleString()} VC!`;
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

    const rtp = (this.manifest?.economy?.rtpBps || 9600) / 10000;
    const r = Math.max(0.0001, Math.random());
    this.crashAt = Math.min(20, Math.max(1.08, Number((rtp / r).toFixed(2))));
    this.multiplier = 1.0;
    this.points = [{ t: 0, m: 1.0 }];
    this.running = true;
    this.startTime = performance.now();
    this.cashBtn.disabled = false;
    this.launchBtn.disabled = true;
    this.renderBetChips();

    this.arenaEl.className = 'cr-arena';
    this.multEl.className = 'cr-mult is-live';
    this.subEl.textContent = this.autoCashout >= 1.1 ? `Auto Cash Out @ ${this.autoCashout.toFixed(2)}×` : 'Rising — Cash Out Anytime';
    this.statusEl.textContent = `Round active (${this.stake} VC) — hit Cash Out before the crash!`;

    const tick = (now) => {
      if (!this.running || !this.root) return;
      const elapsed = Math.max(0, (now - this.startTime) / 1000);
      this.multiplier = Number(Math.exp(elapsed * 0.24).toFixed(2));
      this.points.push({ t: elapsed, m: this.multiplier });
      this.multEl.textContent = `${this.multiplier.toFixed(2)}×`;
      this.cashBtn.textContent = `Cash Out (${Math.round(this.stake * this.multiplier)} VC)`;

      if (this.autoCashout >= 1.1 && this.multiplier >= this.autoCashout && this.autoCashout < this.crashAt) {
        this.multiplier = this.autoCashout;
        this.multEl.textContent = `${this.multiplier.toFixed(2)}×`;
        this.cashOut();
        return;
      }

      if (this.multiplier >= this.crashAt) {
        this.multiplier = this.crashAt;
        this.running = false;
        this.rafId = null;
        this.cashBtn.disabled = true;
        this.cashBtn.textContent = 'Cash Out';
        this.launchBtn.disabled = false;
        this.renderBetChips();
        this.arenaEl.className = 'cr-arena is-crashed';
        this.multEl.className = 'cr-mult is-crashed';
        this.multEl.textContent = `${this.crashAt.toFixed(2)}×`;
        this.subEl.textContent = 'Crashed';
        this.history.unshift(this.crashAt);
        this.history = this.history.slice(0, 10);
        this.renderHistory();
        this.drawGraph('crashed');
        this.emitUI('vip:round', { gameId: this.manifest?.id || 'crash-baja', bet: this.stake, payout: 0 });
        this.statusEl.textContent = `Crashed at ${this.crashAt.toFixed(2)}× (-${this.stake} VC). Press Launch to fly again.`;
        return;
      }

      this.drawGraph('live');
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      this.onAction(payload?.action || 'launch', payload?.payload || payload);
    }
  }

  unmount() { this.destroy(); }

  destroy() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}