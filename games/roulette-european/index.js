const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];
const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function pocketColor(n) {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.betType = 'red';
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.spinning = false;
    this.history = [];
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
    root.className = 'game-root bc-roulette';

    const top = document.createElement('div');
    top.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'European Roulette (Single 0)';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    top.append(title, this.balanceEl);

    this.wheelEl = document.createElement('div');
    this.wheelEl.className = 'bc-wheel';
    this.pocketEl = document.createElement('div');
    this.pocketEl.className = 'bc-pocket bc-pocket--green';
    this.pocketEl.textContent = '0';
    this.wheelEl.append(this.pocketEl);

    const betBar = document.createElement('div');
    betBar.className = 'bc-picks';
    this.betButtons = {};
    const options = [
      ['red', 'Red (1:1)'],
      ['black', 'Black (1:1)'],
      ['even', 'Even (1:1)'],
      ['odd', 'Odd (1:1)'],
      ['low', '1–18 (1:1)'],
      ['dozen1', '1st 12 (2:1)']
    ];
    for (const [key, label] of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bc-btn';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.betType = key;
        this.syncButtons();
      });
      this.betButtons[key] = btn;
      betBar.append(btn);
    }

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Choose a bet zone and press SPIN.';

    const spinBtn = document.createElement('button');
    spinBtn.type = 'button';
    spinBtn.className = 'bc-btn bc-btn--primary';
    spinBtn.textContent = 'SPIN';
    spinBtn.addEventListener('click', () => this.onAction('spin'));

    this.historyEl = document.createElement('div');
    this.historyEl.className = 'bc-road';

    root.append(top, this.wheelEl, betBar, this.statusEl, spinBtn, this.historyEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.syncButtons();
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

  syncButtons() {
    for (const [k, btn] of Object.entries(this.betButtons || {})) {
      btn.dataset.active = String(k === this.betType);
    }
  }

  renderBalance() {
    if (this.balanceEl) this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  isWin(n) {
    if (n === 0) return false;
    switch (this.betType) {
      case 'red': return pocketColor(n) === 'red';
      case 'black': return pocketColor(n) === 'black';
      case 'even': return n % 2 === 0;
      case 'odd': return n % 2 === 1;
      case 'low': return n >= 1 && n <= 18;
      case 'dozen1': return n >= 1 && n <= 12;
      default: return false;
    }
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (this.spinning) return;
    if (action && action !== 'spin' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.balance <= 0) this.balance = 1000;
    const stake = Math.min(this.bet, this.balance);
    this.balance -= stake;
    this.renderBalance();

    this.spinning = true;
    const targetIdx = Math.floor(Math.random() * WHEEL_ORDER.length);
    let step = 0;
    const totalSteps = 18;

    const tick = () => {
      const idx = (targetIdx - (totalSteps - step) + WHEEL_ORDER.length * 4) % WHEEL_ORDER.length;
      const num = WHEEL_ORDER[idx];
      this.pocketEl.className = `bc-pocket bc-pocket--${pocketColor(num)}`;
      this.pocketEl.textContent = String(num);
      step += 1;

      if (step <= totalSteps) {
        this.timer = setTimeout(tick, 55 + step * 14);
        return;
      }

      const finalNum = WHEEL_ORDER[targetIdx];
      const won = this.isWin(finalNum);
      const mult = this.betType === 'dozen1' ? 3 : 2;
      const payout = won ? stake * mult : 0;
      this.balance += payout;
      this.spinning = false;

      this.history.unshift(finalNum);
      this.history = this.history.slice(0, 12);
      this.historyEl.replaceChildren(
        ...this.history.map((n) => {
          const chip = document.createElement('span');
          chip.className = `bc-dot bc-dot--${pocketColor(n)}`;
          chip.textContent = String(n);
          return chip;
        })
      );

      this.renderBalance();
      this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'roulette-european' });
      this.emitUI('vip:round', { gameId: this.manifest?.id || 'roulette-european', bet: stake, payout });
      this.statusEl.textContent = won
        ? `Pocket ${finalNum} (${pocketColor(finalNum)}) — Won +${payout - stake} VC`
        : `Pocket ${finalNum} (${pocketColor(finalNum)}) — No hit (-${stake} VC)`;
    };

    tick();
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