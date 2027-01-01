const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];

function drawCard() {
  const rankIdx = Math.floor(Math.random() * RANKS.length);
  const suit = SUITS[Math.floor(Math.random() * SUITS.length)];
  return { rank: RANKS[rankIdx], value: rankIdx + 1, suit, red: suit === '♥' || suit === '♦' };
}

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.current = drawCard();
    this.streak = 0;
    this.pot = 0;
    this.initialStake = 0;
    this.guess = 'higher';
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
    root.className = 'game-root bc-hilo';

    const header = document.createElement('div');
    header.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'Hi-Lo Cards (Demo)';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    header.append(title, this.balanceEl);

    this.cardEl = document.createElement('div');
    this.cardEl.className = 'bc-card';

    const controls = document.createElement('div');
    controls.className = 'bc-picks';
    this.hiBtn = document.createElement('button');
    this.hiBtn.type = 'button';
    this.hiBtn.className = 'bc-btn';
    this.hiBtn.textContent = 'HIGHER (↑)';
    this.hiBtn.addEventListener('click', () => { this.guess = 'higher'; this.syncGuess(); });

    this.loBtn = document.createElement('button');
    this.loBtn.type = 'button';
    this.loBtn.className = 'bc-btn';
    this.loBtn.textContent = 'LOWER (↓)';
    this.loBtn.addEventListener('click', () => { this.guess = 'lower'; this.syncGuess(); });

    this.cashBtn = document.createElement('button');
    this.cashBtn.type = 'button';
    this.cashBtn.className = 'bc-btn';
    this.cashBtn.textContent = 'CASH OUT';
    this.cashBtn.addEventListener('click', () => this.cashOut());

    const dealBtn = document.createElement('button');
    dealBtn.type = 'button';
    dealBtn.className = 'bc-btn bc-btn--primary';
    dealBtn.textContent = 'DEAL';
    dealBtn.addEventListener('click', () => this.onAction('deal'));

    controls.append(this.hiBtn, this.loBtn, this.cashBtn, dealBtn);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Pick HIGHER or LOWER and press DEAL.';

    root.append(header, this.cardEl, controls, this.statusEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.syncGuess();
    this.renderCard();
    this.renderBalance();
    this.bindHostListeners();
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (action === 'deal' || action === 'primaryAction') this.onAction('deal');
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0) this.bet = ev.detail.bet;
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:deal']) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }
  }

  syncGuess() {
    this.hiBtn.dataset.active = String(this.guess === 'higher');
    this.loBtn.dataset.active = String(this.guess === 'lower');
  }

  renderCard() {
    this.cardEl.className = `bc-card ${this.current.red ? 'bc-card--red' : ''}`;
    this.cardEl.textContent = `${this.current.rank}${this.current.suit}`;
  }

  renderBalance() {
    this.balanceEl.textContent = `${this.balance.toLocaleString()} VC | Pot: ${this.pot} VC`;
  }

  cashOut() {
    if (this.pot <= 0) return;
    this.balance += this.pot;
    const cashed = this.pot;
    const stake = this.initialStake || cashed;
    this.pot = 0;
    this.initialStake = 0;
    this.streak = 0;
    this.renderBalance();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'hilo-cards' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'hilo-cards', bet: stake, payout: cashed });
    this.statusEl.textContent = `Cashed out +${cashed} VC!`;
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (action && action !== 'deal' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.pot === 0) {
      if (this.balance <= 0) this.balance = 1000;
      const stake = Math.min(this.bet, this.balance);
      this.balance -= stake;
      this.pot = stake;
      this.initialStake = stake;
      this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'hilo-cards' });
    }

    const next = drawCard();
    const hit =
      (this.guess === 'higher' && next.value >= this.current.value) ||
      (this.guess === 'lower' && next.value <= this.current.value);

    this.current = next;
    this.renderCard();

    if (hit) {
      this.streak += 1;
      this.pot = Math.round(this.pot * 1.45);
      this.statusEl.textContent = `Hit ${next.rank}${next.suit}! Streak ${this.streak} — Pot ${this.pot} VC.`;
    } else {
      const lost = this.pot;
      const stake = this.initialStake || lost;
      this.pot = 0;
      this.initialStake = 0;
      this.streak = 0;
      this.emitUI('vip:round', { gameId: this.manifest?.id || 'hilo-cards', bet: stake, payout: 0 });
      this.statusEl.textContent = `Busted on ${next.rank}${next.suit} (-${lost} VC).`;
    }
    this.renderBalance();
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      const action = payload?.action || this.manifest?.ui?.primaryAction || 'deal';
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