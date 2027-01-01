const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];

function cardValue(rank) {
  if (rank === 'A') return 1;
  if (['10', 'J', 'Q', 'K'].includes(rank)) return 0;
  return Number(rank);
}

function handTotal(cards) {
  return cards.reduce((sum, c) => sum + cardValue(c.rank), 0) % 10;
}

function drawCard() {
  const rank = RANKS[Math.floor(Math.random() * RANKS.length)];
  const suit = SUITS[Math.floor(Math.random() * SUITS.length)];
  return { rank, suit, red: suit === '♥' || suit === '♦' };
}

function makeCardEl(card) {
  const el = document.createElement('div');
  el.className = `bc-card ${card.red ? 'bc-card--red' : 'bc-card--dark'}`;
  const r = document.createElement('span');
  r.className = 'bc-card__rank';
  r.textContent = card.rank;
  const s = document.createElement('span');
  s.className = 'bc-card__suit';
  s.textContent = card.suit;
  el.append(r, s);
  return el;
}

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.pick = 'banker';
    this.bet = manifest?.economy?.defaultBet || 10;
    this.balance = 1000;
    this.gateway = null;
    this.history = [];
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
    root.className = 'game-root bc-baccarat';

    const header = document.createElement('div');
    header.className = 'bc-header';
    const title = document.createElement('h2');
    title.textContent = 'Baccarat Punto Banco';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    header.append(title, this.balanceEl);

    const picks = document.createElement('div');
    picks.className = 'bc-picks';
    this.pickButtons = {};
    for (const [key, label] of [['player', 'Player (1:1)'], ['banker', 'Banker (0.95:1)'], ['tie', 'Tie (8:1)']]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bc-btn';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.pick = key;
        this.syncPickButtons();
      });
      this.pickButtons[key] = btn;
      picks.append(btn);
    }

    const table = document.createElement('div');
    table.className = 'bc-table';

    const playerCol = document.createElement('div');
    playerCol.className = 'bc-hand-col';
    this.playerLabel = document.createElement('div');
    this.playerLabel.className = 'bc-hand-label';
    this.playerCardsEl = document.createElement('div');
    this.playerCardsEl.className = 'bc-cards';
    playerCol.append(this.playerLabel, this.playerCardsEl);

    const bankerCol = document.createElement('div');
    bankerCol.className = 'bc-hand-col';
    this.bankerLabel = document.createElement('div');
    this.bankerLabel.className = 'bc-hand-label';
    this.bankerCardsEl = document.createElement('div');
    this.bankerCardsEl.className = 'bc-cards';
    bankerCol.append(this.bankerLabel, this.bankerCardsEl);

    table.append(playerCol, bankerCol);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Select Player, Banker, or Tie and press DEAL.';

    const dealBtn = document.createElement('button');
    dealBtn.type = 'button';
    dealBtn.className = 'bc-btn bc-btn--primary';
    dealBtn.textContent = 'DEAL';
    dealBtn.addEventListener('click', () => this.onAction('deal'));

    this.roadEl = document.createElement('div');
    this.roadEl.className = 'bc-road';

    root.append(header, picks, table, this.statusEl, dealBtn, this.roadEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.syncPickButtons();
    this.renderBalance();
    this.renderCards([], []);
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

  syncPickButtons() {
    for (const [k, btn] of Object.entries(this.pickButtons || {})) {
      btn.dataset.active = String(k === this.pick);
    }
  }

  renderBalance() {
    if (this.balanceEl) this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  renderCards(player, banker) {
    this.playerCardsEl.replaceChildren(...player.map(makeCardEl));
    this.bankerCardsEl.replaceChildren(...banker.map(makeCardEl));
    this.playerLabel.textContent = `Player: ${player.length ? handTotal(player) : '-'}`;
    this.bankerLabel.textContent = `Banker: ${banker.length ? handTotal(banker) : '-'}`;
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) this.bet = payload.bet;
    if (action && action !== 'deal' && action !== 'primaryAction' && action !== 'Space') return;

    const wager = Math.min(this.bet, this.balance);
    if (wager <= 0) {
      this.balance = 1000;
      this.renderBalance();
    }
    const stake = Math.min(this.bet, this.balance);
    this.balance -= stake;

    const player = [drawCard(), drawCard()];
    const banker = [drawCard(), drawCard()];

    let pTotal = handTotal(player);
    let bTotal = handTotal(banker);

    let playerThird = null;
    if (pTotal <= 5 && bTotal < 8) {
      playerThird = drawCard();
      player.push(playerThird);
      pTotal = handTotal(player);
    }

    if (pTotal < 8 && bTotal < 8) {
      if (!playerThird) {
        if (bTotal <= 5) banker.push(drawCard());
      } else {
        const v = cardValue(playerThird.rank);
        const drawBanker =
          bTotal <= 2 ||
          (bTotal === 3 && v !== 8) ||
          (bTotal === 4 && v >= 2 && v <= 7) ||
          (bTotal === 5 && v >= 4 && v <= 7) ||
          (bTotal === 6 && (v === 6 || v === 7));
        if (drawBanker) banker.push(drawCard());
      }
      bTotal = handTotal(banker);
    }

    const outcome = pTotal > bTotal ? 'player' : bTotal > pTotal ? 'banker' : 'tie';
    let payout = 0;
    if (this.pick === outcome) {
      if (outcome === 'player') payout = stake * 2;
      if (outcome === 'banker') payout = stake + Math.floor(stake * 0.95);
      if (outcome === 'tie') payout = stake * 9;
    } else if (outcome === 'tie' && this.pick !== 'tie') {
      payout = stake; // push on tie
    }

    this.balance += payout;
    this.history.unshift(outcome[0].toUpperCase());
    this.history = this.history.slice(0, 14);

    this.renderCards(player, banker);
    this.renderBalance();
    this.roadEl.replaceChildren(
      ...this.history.map((code) => {
        const dot = document.createElement('span');
        dot.className = `bc-dot bc-dot--${code.toLowerCase()}`;
        dot.textContent = code;
        return dot;
      })
    );

    const net = payout - stake;
    const summary = net > 0 ? `Won +${net} VC` : net === 0 ? 'Push (0 VC)' : `Lost ${net} VC`;
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'baccarat-lounge' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'baccarat-lounge', bet: stake, payout });
    this.statusEl.textContent = `${outcome.toUpperCase()} wins (${pTotal} vs ${bTotal}) — ${summary}`;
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