const ROWS = 3;
const COLS = 5;

const FALLBACK_SYMBOLS = [
  'phantom-wild',
  'ectoplasm-scatter',
  'lantern-777',
  'glove-token',
  'key-relic',
  'coin-wisp'
];

const SYMBOL_LABELS = {
  'phantom-wild': 'Wild Mask',
  'ectoplasm-scatter': 'Ecto Scatter',
  'lantern-777': 'Lantern 777',
  'glove-token': 'Glove Token',
  'key-relic': 'Key Relic',
  'coin-wisp': 'Coin Wisp'
};

const SYMBOL_WEIGHTS = {
  'phantom-wild': 3,
  'ectoplasm-scatter': 2,
  'lantern-777': 5,
  'glove-token': 8,
  'key-relic': 11,
  'coin-wisp': 14
};

const PAYTABLE = {
  'phantom-wild': { 3: 9.5, 4: 28, 5: 70 },
  'lantern-777': { 3: 4.8, 4: 14, 5: 36 },
  'glove-token': { 3: 2.4, 4: 7.2, 5: 17 },
  'key-relic': { 3: 1.4, 4: 3.8, 5: 9.5 },
  'coin-wisp': { 3: 0.72, 4: 1.9, 5: 4.8 }
};

const PAYTABLE_DISPLAY = [
  ['phantom-wild', 'Wild Mask', 'Sub / 5× 70x'],
  ['ectoplasm-scatter', 'Scatter', '3+ → Haunt 2×'],
  ['lantern-777', 'Lantern 777', '3–5× up to 36x'],
  ['glove-token', 'Glove Token', '3–5× up to 17x'],
  ['key-relic', 'Key Relic', '3–5× up to 9.5x'],
  ['coin-wisp', 'Coin Wisp', '3–5× up to 4.8x']
];

const TOTAL_WEIGHT = FALLBACK_SYMBOLS.reduce((s, sym) => s + SYMBOL_WEIGHTS[sym], 0);

function pickWeightedSymbol() {
  let r = Math.floor(Math.random() * TOTAL_WEIGHT);
  for (const sym of FALLBACK_SYMBOLS) {
    if (r < SYMBOL_WEIGHTS[sym]) return sym;
    r -= SYMBOL_WEIGHTS[sym];
  }
  return 'coin-wisp';
}

function evaluateRowLocal(row) {
  if (!Array.isArray(row) || row[0] === 'ectoplasm-scatter') return null;
  let target = null;
  for (let c = 0; c < COLS; c += 1) {
    if (row[c] === 'ectoplasm-scatter') break;
    if (row[c] !== 'phantom-wild') {
      target = row[c];
      break;
    }
  }
  if (!target) target = 'phantom-wild';
  let count = 0;
  for (let c = 0; c < COLS; c += 1) {
    if (row[c] === target || row[c] === 'phantom-wild') count += 1;
    else break;
  }
  if (count < 3) return null;
  const mult = PAYTABLE[target]?.[count] || 0;
  return mult > 0 ? { symbol: target, count, multiplier: mult } : null;
}

class HauntAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }
  unlock() {
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      try { this.ctx = new AC(); } catch { return; }
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
  tone(freq, dur, type = 'sine', vol = 0.05) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {}
  }
  spinStart() { this.tone(240, 0.14, 'triangle', 0.04); this.tone(360, 0.18, 'sine', 0.03); }
  rowStop(i) { this.tone(300 + i * 75, 0.09, 'triangle', 0.04); }
  win() { this.tone(523, 0.16, 'sine', 0.06); this.tone(659, 0.22, 'sine', 0.06); this.tone(784, 0.28, 'sine', 0.05); }
  haunt() { this.tone(392, 0.24, 'triangle', 0.07); this.tone(587, 0.34, 'sine', 0.06); }
}

export default class PhantomTouchmanCartridge {
  constructor(manifestOrOpts = {}) {
    if (manifestOrOpts && (manifestOrOpts.manifest || manifestOrOpts.gateway)) {
      this.manifest = manifestOrOpts.manifest || {};
      this.gateway = manifestOrOpts.gateway || null;
    } else {
      this.manifest = manifestOrOpts || {};
      this.gateway = null;
    }
    this.bets = Array.isArray(this.manifest?.economy?.availableBets) && this.manifest.economy.availableBets.length
      ? this.manifest.economy.availableBets
      : (Array.isArray(this.manifest?.bets) && this.manifest.bets.length ? this.manifest.bets : [10, 25, 50, 100, 250]);
    const defBet = this.manifest?.economy?.defaultBet;
    this.bet = this.bets.includes(defBet) ? defBet : this.bets[0];
    this.balance = 1000;
    this.root = null;
    this.stage = null;
    this.rowEls = [];
    this.timers = new Set();
    this.unsubs = [];
    this.busy = false;
    this.lockedRows = new Set();
    this.hauntSpins = 0;
    this.hauntMultiplier = 1;
    this.audio = new HauntAudio();
  }

  emitUI(eventName, payload) {
    if (typeof this.gateway?.emitUI === 'function') this.gateway.emitUI(eventName, payload);
    else if (typeof this.gateway?.emit === 'function') this.gateway.emit(eventName, payload);
    else if (typeof window !== 'undefined' && window.eventBus?.emit) window.eventBus.emit(eventName, payload);
  }

  schedule(fn, ms) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  clearTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
  }

  symbolUrl(name) {
    return this.manifest?.assets?.symbols?.[name] || `/assets/phantom-touchman/symbols/${name}.jpg`;
  }

  mount(container, ctx = {}) {
    const stageEl = container && typeof container.replaceChildren === 'function' ? container : container?.stage || null;
    const opts = container && typeof container.replaceChildren === 'function' ? (ctx || {}) : (container || {});
    if (!stageEl) return;
    this.clearTimers();
    this.stage = stageEl;
    this.gateway = opts.gateway || this.gateway || null;
    if (typeof opts.balance === 'number' && Number.isFinite(opts.balance)) this.balance = opts.balance;

    const root = document.createElement('div');
    root.className = 'game-root pt-stage';

    const scrim = document.createElement('div');
    scrim.className = 'pt-scrim';

    const cabinet = document.createElement('div');
    cabinet.className = 'pt-cabinet';

    // Header
    const header = document.createElement('div');
    header.className = 'pt-header';
    const brand = document.createElement('div');
    brand.className = 'pt-brand';
    const brandArt = document.createElement('img');
    brandArt.className = 'pt-brand-art';
    brandArt.src = this.manifest?.assets?.splash || '/assets/phantom-touchman/fx/splash-cover.jpg';
    brandArt.alt = 'Phantom Touchman';
    const brandText = document.createElement('div');
    const title = document.createElement('h2');
    title.className = 'pt-title';
    title.textContent = 'Phantom Touchman';
    const sub = document.createElement('span');
    sub.className = 'pt-subtitle';
    sub.textContent = 'Horizontal Row-Spin · Free Spin Haunt';
    brandText.append(title, sub);
    brand.append(brandArt, brandText);

    const metrics = document.createElement('div');
    metrics.className = 'pt-metrics';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'pt-pill';
    this.hauntPillEl = document.createElement('span');
    this.hauntPillEl.className = 'pt-pill is-haunt';
    this.hauntPillEl.hidden = true;
    metrics.append(this.balanceEl, this.hauntPillEl);
    header.append(brand, metrics);

    this.hauntBannerEl = document.createElement('div');
    this.hauntBannerEl.className = 'pt-haunt-banner';
    this.hauntBannerEl.hidden = true;

    // 3x5 horizontal rows
    const rowsWrap = document.createElement('div');
    rowsWrap.className = 'pt-rows';
    this.rowEls = [];

    const initialGrid = [
      ['lantern-777', 'glove-token', 'phantom-wild', 'key-relic', 'coin-wisp'],
      ['coin-wisp', 'phantom-wild', 'ectoplasm-scatter', 'lantern-777', 'glove-token'],
      ['key-relic', 'coin-wisp', 'glove-token', 'phantom-wild', 'lantern-777']
    ];

    for (let r = 0; r < ROWS; r += 1) {
      const row = document.createElement('div');
      row.className = 'pt-row';
      row.dataset.row = String(r);

      const tag = document.createElement('span');
      tag.className = 'pt-row-tag';
      tag.textContent = 'Locked Wild Row';
      tag.hidden = true;
      row.append(tag);

      const cells = [];
      for (let c = 0; c < COLS; c += 1) {
        const sym = initialGrid[r][c];
        const cell = document.createElement('div');
        cell.className = 'pt-cell';
        if (sym === 'ectoplasm-scatter') cell.classList.add('is-scatter');
        const img = document.createElement('img');
        img.alt = SYMBOL_LABELS[sym] || sym;
        img.src = this.symbolUrl(sym);
        cell.append(img);
        row.append(cell);
        cells.push({ cell, img });
      }
      rowsWrap.append(row);
      this.rowEls.push({ row, tag, cells });
    }

    // HUD & controls
    const hud = document.createElement('div');
    hud.className = 'pt-hud';

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'pt-status';
    this.statusEl.textContent = '3+ Ecto Scatters trigger Free Spin Haunt (5 spins · 2× · Locked Wild Row).';

    const controls = document.createElement('div');
    controls.className = 'pt-controls';
    this.betButtons = {};
    for (const amount of this.bets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pt-bet-btn';
      btn.textContent = String(amount);
      btn.addEventListener('click', () => {
        if (this.busy) return;
        this.syncBet(amount, true);
      });
      this.betButtons[amount] = btn;
      controls.append(btn);
    }

    this.spinBtn = document.createElement('button');
    this.spinBtn.type = 'button';
    this.spinBtn.className = 'pt-spin-btn';
    this.spinBtn.textContent = 'Row Spin';
    this.spinBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.onAction('spin');
    });
    controls.append(this.spinBtn);
    hud.append(this.statusEl, controls);

    // Compact symbol paytable strip
    const paytable = document.createElement('div');
    paytable.className = 'pt-paytable';
    for (const [sym, label, detail] of PAYTABLE_DISPLAY) {
      const item = document.createElement('div');
      item.className = 'pt-pay-item';
      const icon = document.createElement('img');
      icon.src = this.symbolUrl(sym);
      icon.alt = label;
      const txt = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = label;
      const span = document.createElement('span');
      span.textContent = detail;
      txt.append(strong, span);
      item.append(icon, txt);
      paytable.append(item);
    }

    cabinet.append(header, this.hauntBannerEl, rowsWrap, hud, paytable);
    root.append(scrim, cabinet);
    stageEl.replaceChildren(root);
    this.root = root;

    this.syncBet(this.bet, false);
    this.renderBalance();
    this.syncHauntUI();
    this.bindHostListeners();
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      const nextBet = typeof ev?.detail?.bet === 'number'
        ? ev.detail.bet
        : ev?.detail?.payload?.bet;
      if (typeof nextBet === 'number' && this.bets.includes(nextBet) && !this.busy) {
        this.syncBet(nextBet, false);
      }
      if (action === 'spin' || action === 'primaryAction') {
        this.onAction('spin', ev?.detail);
      }
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:spin', 'cartridge:bet']) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }

    const muteHandler = (ev) => {
      if (typeof ev?.detail?.muted === 'boolean') this.audio.muted = ev.detail.muted;
    };
    window.addEventListener('bc:sound-mute', muteHandler);
    this.unsubs.push(() => window.removeEventListener('bc:sound-mute', muteHandler));
  }

  syncBet(amount, notifyDock = false) {
    this.bet = amount;
    for (const [k, btn] of Object.entries(this.betButtons || {})) {
      btn.classList.toggle('is-active', Number(k) === amount);
    }
    if (notifyDock) {
      try {
        window.dispatchEvent(new CustomEvent('cartridge:bet', {
          detail: { gameId: this.manifest?.id || 'phantom-touchman', bet: amount }
        }));
      } catch {}
    }
  }

  renderBalance() {
    if (this.balanceEl) {
      this.balanceEl.textContent = `${this.balance.toLocaleString()} VC${this.manifest?.demoOnly ? ' (Demo)' : ''}`;
    }
  }

  syncHauntUI() {
    const active = this.hauntSpins > 0;
    this.root?.classList.toggle('is-haunt', active);
    if (this.hauntPillEl) {
      this.hauntPillEl.hidden = !active;
      this.hauntPillEl.textContent = `Haunt: ${this.hauntSpins} Left · ${this.hauntMultiplier}×`;
    }
    if (this.hauntBannerEl) {
      this.hauntBannerEl.hidden = !active;
      this.hauntBannerEl.textContent = `Free Spin Haunt Active — ${this.hauntSpins} Free Spins Remaining · ${this.hauntMultiplier}× Wins · Locked Wild Row`;
    }
    if (this.spinBtn) {
      this.spinBtn.textContent = active ? `Free Spin (${this.hauntSpins})` : 'Row Spin';
    }
    this.rowEls?.forEach(({ row, tag }, idx) => {
      const locked = active && this.lockedRows.has(idx);
      row.classList.toggle('is-locked', locked);
      if (tag) tag.hidden = !locked;
    });
  }

  localSpin(bet) {
    const inHaunt = this.hauntSpins > 0;
    const locked = inHaunt ? Array.from(this.lockedRows).slice(0, 1) : [];
    const multFactor = inHaunt ? 2 : 1;

    const grid = Array.from({ length: ROWS }, (_, r) => {
      if (inHaunt && locked.includes(r)) {
        return Array.from({ length: COLS }, () => 'phantom-wild');
      }
      return Array.from({ length: COLS }, () => pickWeightedSymbol());
    });

    let scatterCount = 0;
    const wildRows = [];
    for (let r = 0; r < ROWS; r += 1) {
      let hasWild = false;
      for (let c = 0; c < COLS; c += 1) {
        if (grid[r][c] === 'ectoplasm-scatter') scatterCount += 1;
        if (grid[r][c] === 'phantom-wild') hasWild = true;
      }
      if (hasWild) wildRows.push(r);
    }

    const winningRows = [];
    let totalMult = 0;
    for (let r = 0; r < ROWS; r += 1) {
      const win = evaluateRowLocal(grid[r]);
      if (win) {
        winningRows.push(r);
        totalMult += win.multiplier * multFactor;
      }
    }

    const payout = Math.floor(bet * totalMult);
    const triggered = scatterCount >= 3;
    let nextSpins = inHaunt ? this.hauntSpins - 1 : 0;
    let nextLocked = nextSpins > 0 ? locked : [];
    if (triggered) {
      nextSpins = Math.min(20, nextSpins + 5);
      if (nextLocked.length === 0) nextLocked = wildRows.length > 0 ? [wildRows[0]] : [1];
    }

    return {
      payout,
      state: {
        grid,
        winningRows,
        scatterCount,
        haunt: {
          active: nextSpins > 0,
          triggered,
          spinsRemaining: nextSpins,
          multiplier: nextSpins > 0 ? 2 : 1,
          lockedRows: nextSpins > 0 ? nextLocked : []
        }
      }
    };
  }

  async onAction(action = 'spin', payload = {}) {
    if (typeof payload?.bet === 'number' && this.bets.includes(payload.bet) && !this.busy) {
      this.syncBet(payload.bet, false);
    }
    if (action === 'bet') return;
    if ((action !== 'spin' && action !== 'primaryAction' && action !== 'Space') || this.busy) return;

    const bet = this.bet;
    const isFreeSpin = this.hauntSpins > 0;
    if (!isFreeSpin) {
      if (this.balance < bet) this.balance = 1000;
      this.balance -= bet;
      this.renderBalance();
    }

    this.busy = true;
    this.audio.spinStart();
    if (this.spinBtn) this.spinBtn.disabled = true;

    this.rowEls.forEach(({ row }, idx) => {
      row.classList.remove('is-win');
      if (!(isFreeSpin && this.lockedRows.has(idx))) row.classList.add('is-spinning');
    });

    try {
      let result = null;
      if (typeof this.gateway?.spin === 'function') {
        result = await this.gateway.spin(bet, {
          lockedRows: Array.from(this.lockedRows),
          hauntActive: isFreeSpin,
          hauntSpins: this.hauntSpins
        });
      } else {
        result = this.localSpin(bet);
      }

      const grid = result?.state?.grid || result?.grid;
      const winningRows = Array.isArray(result?.state?.winningRows) ? result.state.winningRows : [];
      const haunt = result?.state?.haunt || null;
      const payout = Math.max(0, Number(result?.payout ?? 0));

      this.rowEls.forEach(({ row, cells }, idx) => {
        this.schedule(() => {
          row.classList.remove('is-spinning');
          this.audio.rowStop(idx);
          if (Array.isArray(grid?.[idx])) {
            cells.forEach(({ cell, img }, c) => {
              const sym = grid[idx][c] || FALLBACK_SYMBOLS[c % FALLBACK_SYMBOLS.length];
              img.alt = SYMBOL_LABELS[sym] || sym;
              img.src = this.symbolUrl(sym);
              cell.classList.toggle('is-scatter', sym === 'ectoplasm-scatter');
            });
          }
          if (winningRows.includes(idx)) row.classList.add('is-win');
        }, 260 + idx * 190);
      });

      this.schedule(() => {
        this.hauntSpins = Number(haunt?.spinsRemaining || 0);
        this.hauntMultiplier = Number(haunt?.multiplier || 1);
        this.lockedRows = new Set(Array.isArray(haunt?.lockedRows) ? haunt.lockedRows : []);
        this.syncHauntUI();

        this.balance += payout;
        this.renderBalance();
        this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'phantom-touchman' });
        this.emitUI('vip:round', {
          gameId: this.manifest?.id || 'phantom-touchman',
          bet: isFreeSpin ? 0 : bet,
          payout
        });

        if (haunt?.triggered) {
          this.audio.haunt();
          this.statusEl.textContent = `Free Spin Haunt Triggered! +5 Free Spins at 2× with Locked Wild Row${payout > 0 ? ` · Won +${payout} VC` : ''}`;
        } else if (payout > 0) {
          this.audio.win();
          this.statusEl.textContent = `Won +${payout.toLocaleString()} VC across ${winningRows.length} row${winningRows.length === 1 ? '' : 's'}!`;
        } else {
          this.statusEl.textContent = isFreeSpin
            ? `No match this Free Spin (${this.hauntSpins} left).`
            : 'No horizontal match — spin again for Phantom Wilds or 3+ Scatters.';
        }

        this.busy = false;
        if (this.spinBtn) this.spinBtn.disabled = false;
      }, 880);
    } catch (err) {
      this.rowEls.forEach(({ row }) => row.classList.remove('is-spinning'));
      this.statusEl.textContent = `Error: ${err?.message || 'SPIN_FAILED'}`;
      this.busy = false;
      if (this.spinBtn) this.spinBtn.disabled = false;
    }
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
    this.busy = false;
    this.clearTimers();
    this.lockedRows.clear();
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest, gateway } = {}) {
  return new PhantomTouchmanCartridge({ manifest, gateway });
}
