/* ==========================================================================
   Tenochtitlan: Sun Stone — Visual Slot Machine
   ========================================================================== */

const SYMBOL_EMOJIS = {
  sunstone: '☀️',
  jaguar: '🐆',
  eagle: '🦅',
  feather: '🪶',
  a: 'A',
  k: 'K',
  q: 'Q',
  j: 'J',
  wild: '🌟'
};

const SYMBOL_COLORS = {
  sunstone: '#f59e0b',
  jaguar: '#ef6c74',
  eagle: '#38bdf8',
  feather: '#2fd08a',
  a: '#9aa4b6',
  k: '#9aa4b6',
  q: '#9aa4b6',
  j: '#9aa4b6',
  wild: '#f2ca74'
};

const DEFAULT_BETS = [10, 25, 50, 100, 250];
const NUM_REELS = 5;
const NUM_ROWS = 3;
const SPIN_DURATION = 1500;

const PAYOUTS = {
  sunstone: [25, 100, 500],
  jaguar: [15, 75, 300],
  eagle: [10, 50, 200],
  feather: [8, 40, 150],
  a: [5, 25, 100],
  k: [5, 25, 100],
  q: [5, 20, 75],
  j: [5, 20, 75],
  wild: [50, 250, 1000]
};

const SYMBOL_TYPES = {
  sunstone: 'premium',
  jaguar: 'premium',
  eagle: 'standard',
  feather: 'standard',
  a: 'low',
  k: 'low',
  q: 'low',
  j: 'low',
  wild: 'wild'
};

export default class SunStoneSlot {
  constructor(manifestOrOptions = {}, context = {}) {
    // Support both: new Cartridge(manifest) and new Cartridge({manifest, mountEl, dockEl, gateway})
    let manifest = manifestOrOptions;
    if (manifestOrOptions && manifestOrOptions.manifest) {
      manifest = manifestOrOptions.manifest;
      this.mountEl = manifestOrOptions.mountEl || null;
      this.dockEl = manifestOrOptions.dockEl || null;
      this.gateway = manifestOrOptions.gateway || null;
      context = manifestOrOptions.context || context;
    } else {
      this.mountEl = null;
      this.dockEl = null;
      this.gateway = context.gateway || null;
    }

    this.manifest = manifest;
    this.context = context;
    this.container = null;

    this.symbols = Array.isArray(manifest.symbols) && manifest.symbols.length
      ? manifest.symbols.map((s) => (typeof s === 'string' ? s : s?.id)).filter(Boolean)
      : Object.keys(SYMBOL_EMOJIS);
    this.paylines = manifest.paylines || [];
    this.bets = Array.isArray(manifest.economy?.availableBets)
      ? [...manifest.economy.availableBets]
      : DEFAULT_BETS;

    this.state = {
      balance: 0,
      bet: this.bets[0] || 10,
      spinning: false,
      win: 0,
      lastWin: 0,
      grid: [],
      winningPaylines: []
    };

    this.elements = {};
    this.animationFrame = null;
    this.spinStartTime = 0;
    this.spinTargets = [];
    this.spinOffsets = [];
    this.destroyed = false;
  }

  async mount(container, ctx = {}) {
    await this.unmount();
    this.destroyed = false;

    // Handle CartridgeAdapter calling mount() with no args
    if (!container && ctx.mountEl) {
      container = ctx.mountEl;
    }
    if (!container && this.mountEl) {
      container = this.mountEl;
    }

    this.container = container;
    this.mountEl = ctx.mountEl || this.mountEl || container;
    this.dockEl = ctx.dockEl || this.dockEl || null;
    this.gateway = ctx.gateway || this.gateway || null;
    if (ctx.balance !== undefined) {
      this.state.balance = ctx.balance;
    } else if (!this.gateway && this.state.balance <= 0) {
      this.state.balance = 1000;
    }

    this.buildUI();
    this.renderGrid();
    this.updateDisplay();
    this.renderDock();

    if (this.mountEl && typeof this.mountEl.replaceChildren === 'function') {
      this.mountEl.replaceChildren();
    }
    if (this.dockEl && this.dockEl !== container) {
      this.mountEl.appendChild(this.elements.stage);
      this.dockEl.appendChild(this.elements.dock);
    } else if (this.mountEl) {
      this.mountEl.appendChild(this.elements.stage);
    }
  }

  buildUI() {
    const doc = this.container?.ownerDocument ?? document;

    this.elements.stage = doc.createElement('div');
    this.elements.stage.className = 'slot-machine';
    this.elements.stage.dataset.gameId = 'sun-stone';

    if (this.manifest.demoOnly) {
      const badge = doc.createElement('div');
      badge.className = 'demo-badge';
      badge.textContent = 'VC DEMO';
      this.elements.stage.appendChild(badge);
    }

    this.elements.winDisplay = doc.createElement('div');
    this.elements.winDisplay.className = 'win-display';

    const winIcon = doc.createElement('span');
    winIcon.className = 'win-icon';
    winIcon.textContent = '🎰';

    const winLabel = doc.createElement('span');
    winLabel.textContent = 'WIN ';

    this.elements.winAmount = doc.createElement('span');
    this.elements.winAmount.className = 'win-amount';
    this.elements.winAmount.textContent = '0';

    const winVC = doc.createElement('span');
    winVC.textContent = ' VC';

    winLabel.appendChild(this.elements.winAmount);
    winLabel.appendChild(winVC);

    this.elements.winDisplay.appendChild(winIcon);
    this.elements.winDisplay.appendChild(winLabel);
    this.elements.stage.appendChild(this.elements.winDisplay);

    this.elements.reelContainer = doc.createElement('div');
    this.elements.reelContainer.className = 'reel-strip-container';

    this.elements.paylineOverlay = doc.createElement('div');
    this.elements.paylineOverlay.className = 'payline-overlay';
    this.elements.reelContainer.appendChild(this.elements.paylineOverlay);

    this.elements.reels = [];
    for (let r = 0; r < NUM_REELS; r++) {
      const reel = doc.createElement('div');
      reel.className = `reel-strip reel-${r + 1}`;
      reel.style.transform = 'translateY(0)';
      for (let row = 0; row < NUM_ROWS * 3; row++) {
        const rowEl = doc.createElement('div');
        rowEl.className = 'reel-row';
        const cell = doc.createElement('div');
        cell.className = 'reel-cell';
        const symbol = doc.createElement('div');
        symbol.className = 'symbol';
        cell.appendChild(symbol);
        rowEl.appendChild(cell);
        reel.appendChild(rowEl);
      }
      this.elements.reels.push(reel);
      this.elements.reelContainer.appendChild(reel);
    }

    this.elements.stage.appendChild(this.elements.reelContainer);

    this.elements.status = doc.createElement('div');
    this.elements.status.className = 'slot-status demo';
    this.elements.status.textContent = 'Virtual Credits Demo — Spin to play';
    this.elements.stage.appendChild(this.elements.status);

    this.elements.dock = doc.createElement('div');
    this.elements.dock.className = 'slot-controls';

    const betRow = doc.createElement('div');
    betRow.className = 'bet-row';

    const betLabel = doc.createElement('span');
    betLabel.className = 'bet-label';
    betLabel.textContent = 'BET';

    const betValue = doc.createElement('span');
    betValue.className = 'bet-value';
    betValue.textContent = this.state.bet;

    const betAdjust = doc.createElement('div');
    betAdjust.className = 'bet-adjust';

    const btnDown = doc.createElement('button');
    btnDown.className = 'btn-bet-adjust';
    btnDown.textContent = '−';
    btnDown.addEventListener('click', () => this.adjustBet(-1));

    const btnUp = doc.createElement('button');
    btnUp.className = 'btn-bet-adjust';
    btnUp.textContent = '＋';
    btnUp.addEventListener('click', () => this.adjustBet(1));

    betAdjust.append(btnDown, btnUp);
    betRow.append(betLabel, betValue, betAdjust);

    const spinBtn = doc.createElement('button');
    spinBtn.className = 'spin-button';
    spinBtn.textContent = 'SPIN';
    spinBtn.addEventListener('click', () => this.spin());

    this.elements.dock.append(betRow, spinBtn);
    this.elements.betValue = betValue;
    this.elements.spinBtn = spinBtn;
    this.elements.winAmount = this.elements.winDisplay.querySelector('.win-amount');
  }

  adjustBet(delta) {
    if (this.state.spinning) return;
    const idx = this.bets.indexOf(this.state.bet);
    let newIdx = idx + delta;
    if (newIdx < 0) newIdx = this.bets.length - 1;
    if (newIdx >= this.bets.length) newIdx = 0;
    this.state.bet = this.bets[newIdx];
    this.elements.betValue.textContent = this.state.bet;
    this.gateway?.playSfx?.('click');
  }

  renderGrid() {
    this.state.grid = this.generateGrid();
    this.state.winningPaylines = [];
    this.state.lastWin = 0;
    this.drawReels();
  }

  generateGrid() {
    const grid = [];
    const symbolIds = this.symbols.length ? this.symbols : Object.keys(SYMBOL_EMOJIS);
    for (let r = 0; r < NUM_REELS; r++) {
      const col = [];
      for (let row = 0; row < NUM_ROWS; row++) {
        col.push(this.randomSymbol(symbolIds));
      }
      grid.push(col);
    }
    return grid;
  }

  randomSymbol(symbolIds) {
    const weights = {
      j: 20, q: 20, a: 18, k: 18,
      feather: 12, eagle: 10,
      jaguar: 8, sunstone: 6,
      wild: 2
    };
    const total = symbolIds.reduce((sum, id) => sum + (weights[id] || 5), 0);
    let roll = Math.random() * total;
    for (const id of symbolIds) {
      roll -= (weights[id] || 5);
      if (roll <= 0) return id;
    }
    return symbolIds[0];
  }

  drawReels() {
    for (let r = 0; r < NUM_REELS; r++) {
      const reel = this.elements.reels[r];
      const rows = reel.querySelectorAll('.reel-row');
      for (let row = 0; row < NUM_ROWS; row++) {
        const cell = rows[row].querySelector('.symbol');
        const symbolId = this.state.grid[r][row];
        cell.textContent = SYMBOL_EMOJIS[symbolId] || '?';
        cell.style.color = SYMBOL_COLORS[symbolId] || '#9aa4b6';
        cell.className = `symbol ${SYMBOL_TYPES[symbolId] || ''}`;
        cell.classList.remove('win');
      }
    }
  }

  updateDisplay() {
    if (this.elements.winAmount) {
      this.elements.winAmount.textContent = this.state.lastWin.toLocaleString();
    }
    if (this.elements.spinBtn) {
      this.elements.spinBtn.disabled = this.state.spinning;
      this.elements.spinBtn.classList.toggle('spinning', this.state.spinning);
      this.elements.spinBtn.textContent = this.state.spinning ? 'SPINNING...' : 'SPIN';
    }
  }

  renderDock() {
    if (!this.dockEl) return;
    this.dockEl.replaceChildren();
    this.dockEl.appendChild(this.elements.dock);
  }

  async spin() {
    if (this.state.spinning || this.destroyed) return;

    if (this.gateway && this.gateway.placeAction) {
      try {
        const result = await this.gateway.placeAction({
          gameId: this.manifest.id,
          action: 'spin',
          payload: { bet: this.state.bet },
          idempotencyKey: crypto.randomUUID()
        });
        if (result && result.newBalance !== undefined) {
          this.state.balance = result.newBalance;
        }
        if (result && result.win !== undefined) {
          this.state.lastWin = result.win;
        }
        if (result && result.grid) {
          this.state.grid = result.grid;
        }
        if (result && result.winningPaylines) {
          this.state.winningPaylines = result.winningPaylines;
        }
      } catch (err) {
        this.elements.status.textContent = 'Spin failed — try again';
        return;
      }
    } else {
      if (this.state.balance < this.state.bet) {
        this.state.balance = 1000;
      }
      this.state.grid = this.generateGrid();
      this.state.winningPaylines = this.evaluatePaylines(this.state.grid);
      this.state.lastWin = this.calculateWin(this.state.grid, this.state.winningPaylines);
      this.state.balance -= this.state.bet;
      this.state.balance += this.state.lastWin;
    }

    this.state.spinning = true;
    this.updateDisplay();
    this.elements.status.textContent = '';
    this.elements.winDisplay.classList.remove('visible');
    this.clearPaylines();

    this.spinStartTime = performance.now();
    this.spinTargets = [];
    this.spinOffsets = [];

    for (let r = 0; r < NUM_REELS; r++) {
      this.spinTargets.push(SPIN_DURATION + r * 200);
      this.spinOffsets.push(0);
    }

    this.gateway?.playSfx?.('spin');
    this.animateSpin();
  }

  evaluatePaylines(grid) {
    const winning = [];
    for (const pl of this.paylines) {
      const symbols = [];
      for (let r = 0; r < NUM_REELS; r++) {
        symbols.push(grid[r][pl[r]]);
      }
      const first = symbols[0];
      const allMatch = symbols.every(s => s === first || s === 'wild' || first === 'wild');
      if (allMatch && symbols.length >= 3) {
        const payout = PAYOUTS[first] || [0, 0, 0];
        const count = Math.min(symbols.length, 3);
        const multiplier = payout[count - 1] || 0;
        const winAmount = Math.floor((multiplier * this.state.bet) / 100);
        winning.push({
          line: pl,
          cells: pl.map((row, idx) => [idx, row]),
          symbol: first,
          count: symbols.length,
          win: winAmount
        });
      }
    }
    return winning;
  }

  calculateWin(grid, winningPaylines) {
    return winningPaylines.reduce((sum, pl) => sum + pl.win, 0);
  }

  animateSpin() {
    if (this.destroyed || !Array.isArray(this.elements.reels)) return;
    const now = performance.now();
    const elapsed = now - this.spinStartTime;
    let allStopped = true;

    for (let r = 0; r < NUM_REELS; r++) {
      const reelEl = this.elements.reels[r];
      if (!reelEl) continue;
      if (elapsed < this.spinTargets[r]) {
        allStopped = false;
        const progress = elapsed / this.spinTargets[r];
        const ease = 1 - Math.pow(1 - progress, 3);
        this.spinOffsets[r] = (ease * 1000) % 100;
        reelEl.style.transform = `translateY(${this.spinOffsets[r]}%)`;
      } else {
        this.spinOffsets[r] = 0;
        reelEl.style.transform = 'translateY(0)';
        this.gateway?.playSfx?.('stop');
      }
    }

    if (!allStopped && !this.destroyed) {
      this.animationFrame = requestAnimationFrame((t) => this.animateSpin());
    } else if (!this.destroyed) {
      this.finishSpin();
    }
  }

  finishSpin() {
    this.state.spinning = false;
    this.drawReels();
    this.updateDisplay();

    if (this.state.winningPaylines.length > 0) {
      this.elements.status.textContent = `Winner! +${this.state.lastWin} VC`;
      this.elements.status.className = 'slot-status demo';
      this.elements.winDisplay.classList.add('visible');
      this.highlightPaylines();
      this.gateway?.playSfx?.('win');
    } else {
      this.elements.status.textContent = 'No win — spin again';
      this.elements.status.className = 'slot-status';
      this.gateway?.playSfx?.('click');
    }

    if (this.gateway && this.gateway.emitUI) {
      this.gateway.emitUI('wallet:sync', {
        balance: this.state.balance,
        deltaVC: this.state.lastWin - this.state.bet,
        roundId: Date.now()
      });
      this.gateway.emitUI('vip:round', {
        gameId: 'sun-stone',
        bet: this.state.bet,
        payout: this.state.lastWin,
      });
    }
  }

  highlightPaylines() {
    this.elements.paylineOverlay.replaceChildren();
    this.state.winningPaylines.forEach((pl, idx) => {
      const line = document.createElement('div');
      line.className = 'payline active';
      const midRow = Math.floor(NUM_ROWS / 2);
      line.style.top = `${(midRow + 0.5) * 33.33}%`;
      line.style.left = '0';
      line.style.right = '0';
      line.style.transitionDelay = `${idx * 100}ms`;
      this.elements.paylineOverlay.appendChild(line);
    });
  }

  clearPaylines() {
    this.elements.paylineOverlay.replaceChildren();
    for (const reel of this.elements.reels) {
      const cells = reel.querySelectorAll('.symbol');
      for (const cell of cells) {
        cell.classList.remove('win');
      }
    }
  }

  onAction(action, payload = {}) {
    if (this.destroyed) return { ok: false, code: 'DESTROYED' };
    if (action === 'bet') {
      const nextBet = payload?.payload?.bet ?? payload?.bet;
      if (Number.isInteger(nextBet) && this.bets.includes(nextBet) && !this.state.spinning) {
        this.state.bet = nextBet;
        if (this.elements.betValue) this.elements.betValue.textContent = String(nextBet);
      }
      return { ok: true };
    }
    if (action === 'spin' || action === 'primaryAction') {
      const nextBet = payload?.payload?.bet ?? payload?.bet;
      if (Number.isInteger(nextBet) && nextBet > 0) {
        this.state.bet = nextBet;
      }
      this.spin();
      return { ok: true };
    }
    return { ok: false, code: 'UNSUPPORTED_ACTION', action };
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      return this.onAction(payload.action || 'spin', payload.payload || {});
    }
    if (name === 'wallet:sync' && typeof payload.balance === 'number') {
      this.state.balance = payload.balance;
      this.updateDisplay();
    }
  }

  async unmount() {
    this.destroyed = true;
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame);
      this.animationFrame = null;
    }
    if (this.elements.stage && this.elements.stage.parentNode) {
      this.elements.stage.parentNode.removeChild(this.elements.stage);
    }
    if (this.elements.dock && this.elements.dock.parentNode) {
      this.elements.dock.parentNode.removeChild(this.elements.dock);
    }
    this.elements = {};
  }

  destroy() {
    this.unmount();
  }
}
