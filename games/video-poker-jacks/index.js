const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♠', '♥', '♦', '♣'];
const RANK_VAL = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));

function createDeck() {
  const deck = [];
  for (const s of SUITS) {
    for (const r of RANKS) deck.push({ rank: r, suit: s, red: s === '♥' || s === '♦' });
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function evaluateHand(hand) {
  const counts = new Map();
  for (const c of hand) counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
  const vals = [...counts.values()].sort((a, b) => b - a);
  const flush = hand.every((c) => c.suit === hand[0].suit);
  const sorted = hand.map((c) => RANK_VAL[c.rank]).sort((a, b) => a - b);
  const wheel = JSON.stringify(sorted) === JSON.stringify([2, 3, 4, 5, 14]);
  const straight = wheel || sorted.every((v, i) => i === 0 || v === sorted[i - 1] + 1);

  if (flush && straight && sorted[4] === 14) return { label: 'Royal Flush', mult: 250 };
  if (flush && straight) return { label: 'Straight Flush', mult: 50 };
  if (vals[0] === 4) return { label: 'Four of a Kind', mult: 25 };
  if (vals[0] === 3 && vals[1] === 2) return { label: 'Full House', mult: 9 };
  if (flush) return { label: 'Flush', mult: 6 };
  if (straight) return { label: 'Straight', mult: 4 };
  if (vals[0] === 3) return { label: 'Three of a Kind', mult: 3 };
  if (vals[0] === 2 && vals[1] === 2) return { label: 'Two Pair', mult: 2 };
  const jackOrBetter = [...counts.entries()].some(([r, n]) => n === 2 && RANK_VAL[r] >= 11);
  if (jackOrBetter) return { label: 'Jacks or Better', mult: 1 };
  return { label: 'No Pair', mult: 0 };
}

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.deck = [];
    this.hand = [];
    this.held = [false, false, false, false, false];
    this.phase = 'idle'; // 'idle' | 'drawn'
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
    root.className = 'game-root bc-vp';

    const header = document.createElement('div');
    header.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'Jacks or Better (Demo)';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    header.append(title, this.balanceEl);

    this.cardsRow = document.createElement('div');
    this.cardsRow.className = 'bc-cards';

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Press DEAL for 5 cards, toggle HOLD, then DEAL again to draw.';

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'bc-btn bc-btn--primary';
    actionBtn.textContent = 'DEAL / DRAW';
    actionBtn.addEventListener('click', () => this.onAction('deal'));

    root.append(header, this.cardsRow, this.statusEl, actionBtn);
    this.stage.replaceChildren(root);
    this.root = root;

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

  renderBalance() {
    if (this.balanceEl) this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  renderHand() {
    const nodes = this.hand.map((card, i) => {
      const wrap = document.createElement('div');
      wrap.className = 'bc-hand-col';

      const cardEl = document.createElement('div');
      cardEl.className = `bc-card ${card.red ? 'bc-card--red' : ''}`;
      cardEl.textContent = `${card.rank}${card.suit}`;

      const holdBtn = document.createElement('button');
      holdBtn.type = 'button';
      holdBtn.className = 'bc-btn';
      holdBtn.dataset.active = String(this.held[i]);
      holdBtn.textContent = this.held[i] ? 'HELD' : 'HOLD';
      holdBtn.disabled = this.phase !== 'drawn';
      holdBtn.addEventListener('click', () => {
        if (this.phase !== 'drawn') return;
        this.held[i] = !this.held[i];
        this.renderHand();
      });

      wrap.append(cardEl, holdBtn);
      return wrap;
    });
    this.cardsRow.replaceChildren(...nodes);
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (action && action !== 'deal' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.phase !== 'drawn') {
      if (this.balance <= 0) this.balance = 1000;
      const stake = Math.min(this.bet, this.balance);
      this.lastStake = stake;
      this.balance -= stake;
      this.deck = createDeck();
      this.hand = this.deck.splice(0, 5);
      this.held = [false, false, false, false, false];
      this.phase = 'drawn';
      this.renderBalance();
      this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'video-poker-jacks' });
      this.renderHand();
      this.statusEl.textContent = `Dealt for ${stake} VC — select HOLD cards and press DEAL.`;
      return;
    }

    for (let i = 0; i < 5; i += 1) {
      if (!this.held[i]) this.hand[i] = this.deck.pop();
    }
    this.phase = 'idle';
    const result = evaluateHand(this.hand);
    const payout = this.lastStake * result.mult;
    this.balance += payout;
    this.renderHand();
    this.renderBalance();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'video-poker-jacks' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'video-poker-jacks', bet: this.lastStake, payout });
    this.statusEl.textContent = `${result.label} — Payout ${payout} VC (net ${payout - this.lastStake >= 0 ? '+' : ''}${payout - this.lastStake} VC)`;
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