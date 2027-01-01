const MULTIPLIERS = {
  low:    [2.1, 1.5, 1.2, 1.0, 0.7, 1.0, 1.2, 1.5, 2.1],
  medium: [5.0, 2.4, 1.4, 0.8, 0.4, 0.8, 1.4, 2.4, 5.0],
  high:   [18.0, 5.5, 2.0, 0.5, 0.2, 0.5, 2.0, 5.5, 18.0]
};
const CHIP_VALUES = [10, 25, 50, 100, 250];
const ROWS = 8;

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.risk = 'medium';
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.dropping = false;
    this.history = [];
    this.stage = null;
    this.root = null;
    this.raf = 0;
    this.pegs = [];
    this.trail = [];
    this.ball = null;
    this.hitPegs = new Map();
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

    this.historyEl = document.createElement('div');
    this.historyEl.className = 'pk-history';

    const layout = document.createElement('div');
    layout.className = 'pk-layout';

    const boardWrap = document.createElement('div');
    boardWrap.className = 'pk-board-wrap';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pk-canvas';
    this.canvas.width = 640;
    this.canvas.height = 350;
    this.bucketsEl = document.createElement('div');
    this.bucketsEl.className = 'bc-buckets';
    boardWrap.append(this.canvas, this.bucketsEl);

    const side = document.createElement('div');
    side.className = 'pk-side';

    const riskWrap = document.createElement('div');
    const riskLabel = document.createElement('div');
    riskLabel.className = 'pk-label';
    riskLabel.textContent = 'Risk Tier';
    const riskBar = document.createElement('div');
    riskBar.className = 'bc-picks';
    this.riskButtons = {};
    for (const r of ['low', 'medium', 'high']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bc-btn';
      btn.textContent = r.toUpperCase();
      btn.addEventListener('click', () => {
        if (this.dropping) return;
        this.risk = r;
        this.syncRiskButtons();
        this.renderBuckets(-1);
      });
      this.riskButtons[r] = btn;
      riskBar.append(btn);
    }
    riskWrap.append(riskLabel, riskBar);

    const betWrap = document.createElement('div');
    const betLabel = document.createElement('div');
    betLabel.className = 'pk-label';
    betLabel.textContent = 'Wager (VC)';
    const betRow = document.createElement('div');
    betRow.className = 'pk-bets';
    this.betButtons = {};
    for (const amt of CHIP_VALUES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bc-btn';
      btn.textContent = `${amt}`;
      btn.addEventListener('click', () => {
        if (this.dropping) return;
        this.bet = amt;
        this.syncBetButtons();
      });
      this.betButtons[amt] = btn;
      betRow.append(btn);
    }
    betWrap.append(betLabel, betRow);

    this.dropBtn = document.createElement('button');
    this.dropBtn.type = 'button';
    this.dropBtn.className = 'bc-btn bc-btn--primary';
    this.dropBtn.textContent = 'DROP BALL';
    this.dropBtn.addEventListener('click', () => this.onAction('drop'));

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Pick a risk tier, wager, and press DROP BALL.';

    side.append(riskWrap, betWrap, this.dropBtn, this.statusEl);
    layout.append(boardWrap, side);

    root.append(top, this.historyEl, layout);
    this.stage.replaceChildren(root);
    this.root = root;

    this.buildPegCoords();
    this.syncRiskButtons();
    this.syncBetButtons();
    this.renderBalance();
    this.renderBuckets(-1);
    this.drawBoard();
    this.bindHostListeners();
  }

  buildPegCoords() {
    this.pegs = [];
    const w = this.canvas.width;
    const h = this.canvas.height;
    const topPad = 42;
    const bottomPad = 24;
    const rowGap = (h - topPad - bottomPad) / (ROWS - 1);
    const colGap = 54;

    for (let r = 0; r < ROWS; r += 1) {
      const count = r + 3;
      const rowWidth = (count - 1) * colGap;
      const startX = (w - rowWidth) / 2;
      const row = [];
      for (let c = 0; c < count; c += 1) {
        row.push({ x: startX + c * colGap, y: topPad + r * rowGap, key: `${r}:${c}` });
      }
      this.pegs.push(row);
    }
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (action === 'drop' || action === 'primaryAction') this.onAction('drop');
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0) {
        this.bet = ev.detail.bet;
        this.syncBetButtons();
      }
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

  syncBetButtons() {
    for (const [k, btn] of Object.entries(this.betButtons || {})) {
      btn.dataset.active = String(Number(k) === this.bet);
    }
  }

  renderBalance() {
    if (this.balanceEl) this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  renderBuckets(activeIdx) {
    const mults = MULTIPLIERS[this.risk];
    this.bucketEls = mults.map((m, idx) => {
      const el = document.createElement('span');
      const isEdge = idx === 0 || idx === mults.length - 1;
      const isMid = idx >= 2 && idx <= 6;
      el.className = `bc-bucket${isEdge ? ' is-edge' : isMid ? ' is-mid' : ''}`;
      el.dataset.active = String(idx === activeIdx);
      el.textContent = `${m}x`;
      return el;
    });
    this.bucketsEl.replaceChildren(...this.bucketEls);
  }

  renderHistory() {
    this.historyEl.replaceChildren(
      ...this.history.map((m) => {
        const chip = document.createElement('span');
        const cls = m >= 5 ? 'is-mega' : m >= 1.2 ? 'is-win' : m < 1 ? 'is-low' : '';
        chip.className = `pk-chip ${cls}`.trim();
        chip.textContent = `${m}x`;
        return chip;
      })
    );
  }

  drawBoard(now = 0) {
    const ctx = this.canvas?.getContext('2d');
    if (!ctx) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle vertical guides
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 9; i += 1) {
      const gx = (w / 9) * i;
      ctx.beginPath();
      ctx.moveTo(gx, 26);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }

    // Pegs
    for (const row of this.pegs) {
      for (const peg of row) {
        const hitAt = this.hitPegs.get(peg.key) || 0;
        const glow = Math.max(0, 1 - (now - hitAt) / 380);
        if (glow > 0.02) {
          ctx.beginPath();
          ctx.arc(peg.x, peg.y, 11 + glow * 6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(45, 212, 191, ${(glow * 0.45).toFixed(2)})`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = glow > 0.1 ? '#5eead4' : '#cbd5e1';
        ctx.fill();
      }
    }

    // Glowing trail
    for (let i = 0; i < this.trail.length; i += 1) {
      const pt = this.trail[i];
      const alpha = ((i + 1) / this.trail.length) * 0.42;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3 + (i / this.trail.length) * 5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(251, 191, 36, ${alpha.toFixed(2)})`;
      ctx.fill();
    }

    // Golden ball
    if (this.ball) {
      ctx.beginPath();
      ctx.arc(this.ball.x, this.ball.y, 15, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(this.ball.x, this.ball.y, 8.8, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(this.ball.x - 3, this.ball.y - 3, 1, this.ball.x, this.ball.y, 9);
      grad.addColorStop(0, '#fef9c3');
      grad.addColorStop(1, '#d97706');
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) {
      this.bet = payload.bet;
      this.syncBetButtons();
    }
    if (this.dropping) return;
    if (action && action !== 'drop' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.balance <= 0) this.balance = 1000;
    const stake = Math.min(this.bet, this.balance);
    this.balance -= stake;
    this.renderBalance();
    this.renderBuckets(-1);

    this.dropping = true;
    this.dropBtn.disabled = true;
    this.trail = [];
    this.hitPegs.clear();

    const mults = MULTIPLIERS[this.risk];
    const path = [{ x: this.canvas.width / 2, y: 12, pegKey: null }];
    let rights = 0;

    for (let r = 0; r < ROWS; r += 1) {
      const dir = Math.random() < 0.5 ? 0 : 1;
      rights += dir;
      const pegCol = Math.min(this.pegs[r].length - 1, Math.max(0, rights + 1));
      const peg = this.pegs[r][pegCol];
      path.push({ x: peg.x + (dir === 0 ? -10 : 10), y: peg.y - 8, pegKey: peg.key });
    }

    const slot = Math.max(0, Math.min(mults.length - 1, rights));
    const bucketX = (this.canvas.width / mults.length) * (slot + 0.5);
    path.push({ x: bucketX, y: this.canvas.height - 6, pegKey: null });

    const segDuration = 125;
    const startTime = performance.now();
    let lastSeg = -1;

    const animate = (now) => {
      const elapsed = now - startTime;
      const totalSegs = path.length - 1;
      const segFloat = elapsed / segDuration;
      const segIdx = Math.min(totalSegs - 1, Math.floor(segFloat));
      const t = Math.min(1, segFloat - segIdx);

      const a = path[segIdx];
      const b = path[segIdx + 1];
      const easeX = t;
      const bounceY = Math.sin(t * Math.PI) * -14;
      const x = a.x + (b.x - a.x) * easeX;
      const y = a.y + (b.y - a.y) * (t * t) + bounceY;

      if (segIdx !== lastSeg) {
        if (b.pegKey) this.hitPegs.set(b.pegKey, now);
        lastSeg = segIdx;
      }

      this.ball = { x, y };
      this.trail.push({ x, y });
      if (this.trail.length > 16) this.trail.shift();
      this.drawBoard(now);

      if (segFloat < totalSegs) {
        this.raf = requestAnimationFrame(animate);
        return;
      }

      const mult = mults[slot];
      const payout = Math.round(stake * mult);
      this.balance += payout;
      this.dropping = false;
      this.dropBtn.disabled = false;
      this.history.unshift(mult);
      this.history = this.history.slice(0, 10);
      this.renderHistory();
      this.renderBuckets(slot);
      this.renderBalance();
      this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'plinko-baja' });
      this.emitUI('vip:round', { gameId: this.manifest?.id || 'plinko-baja', bet: stake, payout });
      this.statusEl.textContent = `Bucket ${mult}x — Returned ${payout} VC (net ${payout - stake >= 0 ? '+' : ''}${payout - stake} VC)`;
    };

    this.raf = requestAnimationFrame(animate);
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
    cancelAnimationFrame(this.raf);
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}