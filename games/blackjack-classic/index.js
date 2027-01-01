/* ==========================================================================
   Blackjack Classic — Full Interactive Single-Deck Casino Table
   Safe DOM only · Real 52-card shoe · Hit / Stand / Double · 3:2 Blackjack
   ========================================================================== */

const SUITS = [
  { key: 'S', symbol: '♠', color: 'black' },
  { key: 'H', symbol: '♥', color: 'red' },
  { key: 'D', symbol: '♦', color: 'red' },
  { key: 'C', symbol: '♣', color: 'black' },
];

const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const DEFAULT_BETS = [10, 25, 50, 100, 250, 500];

function buildShuffledDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit: suit.symbol, color: suit.color, key: `${rank}${suit.key}` });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function handValue(cards) {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.rank === 'A') {
      total += 11;
      aces += 1;
    } else if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J') {
      total += 10;
    } else {
      total += Number(card.rank);
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 && total <= 21 };
}

function formatHandScore(cards, hideSecond = false) {
  if (cards.length === 0) return '—';
  if (hideSecond && cards.length >= 2) {
    const { total } = handValue([cards[0]]);
    return String(total);
  }
  const { total, soft } = handValue(cards);
  if (total === 21 && cards.length === 2) return '21 · BJ';
  return soft && total < 21 ? `Soft ${total}` : String(total);
}

function createCardElement(card, faceDown = false, dealIndex = 0) {
  const el = document.createElement('div');
  el.className = faceDown ? 'bj-card is-back' : `bj-card is-${card.color}`;
  el.style.animationDelay = `${dealIndex * 60}ms`;

  if (faceDown) {
    const pattern = document.createElement('div');
    pattern.className = 'bj-card-back-pattern';
    const emblem = document.createElement('span');
    emblem.textContent = 'BC';
    pattern.append(emblem);
    el.append(pattern);
    return el;
  }

  const top = document.createElement('div');
  top.className = 'bj-card-corner is-top';
  const topRank = document.createElement('span');
  topRank.textContent = card.rank;
  const topSuit = document.createElement('span');
  topSuit.textContent = card.suit;
  top.append(topRank, topSuit);

  const center = document.createElement('div');
  center.className = 'bj-card-center';
  center.textContent = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K' ? `${card.rank}${card.suit}` : card.suit;

  const bot = document.createElement('div');
  bot.className = 'bj-card-corner is-bottom';
  const botRank = document.createElement('span');
  botRank.textContent = card.rank;
  const botSuit = document.createElement('span');
  botSuit.textContent = card.suit;
  bot.append(botRank, botSuit);

  el.append(top, center, bot);
  return el;
}

export default class BlackjackClassicGame {
  constructor(manifestOrOptions = {}, context = {}) {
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

    this.manifest = manifest || {};
    this.context = context || {};
    this.bets = Array.isArray(manifest?.economy?.availableBets) && manifest.economy.availableBets.length
      ? [...manifest.economy.availableBets]
      : DEFAULT_BETS;

    this.state = {
      balance: 1000,
      bet: this.bets[0] || 10,
      activeBet: 0,
      phase: 'idle', // idle | player | dealer | done
      deck: buildShuffledDeck(),
      playerHand: [],
      dealerHand: [],
      hideHoleCard: true,
      wins: 0,
      losses: 0,
      pushes: 0,
      lastDelta: 0,
      statusText: 'Place your bet and press Deal!',
      statusTone: '',
    };

    this.el = {};
    this._timers = new Set();
    this.destroyed = false;
  }

  _setTimer(fn, ms) {
    const id = window.setTimeout(() => {
      this._timers.delete(id);
      if (!this.destroyed) fn();
    }, ms);
    this._timers.add(id);
    return id;
  }

  _draw() {
    if (this.state.deck.length === 0) {
      this.state.deck = buildShuffledDeck();
    }
    return this.state.deck.pop();
  }

  async mount(container, ctx = {}) {
    await this.unmount();
    this.destroyed = false;

    const target = container || ctx.mountEl || this.mountEl;
    if (!target) throw new Error('Missing stage container for blackjack-classic');

    this.mountEl = target;
    this.dockEl = ctx.dockEl || this.dockEl || null;
    this.gateway = ctx.gateway || this.gateway || null;

    if (typeof ctx.balance === 'number' && Number.isFinite(ctx.balance) && ctx.balance >= 0) {
      this.state.balance = Math.floor(ctx.balance);
    }

    target.replaceChildren();

    const root = document.createElement('div');
    root.className = 'bj-root';
    root.dataset.gameId = this.manifest?.id || 'blackjack-classic';

    // Header
    const header = document.createElement('div');
    header.className = 'bj-header';

    const brand = document.createElement('div');
    brand.className = 'bj-brand';
    const title = document.createElement('h2');
    title.className = 'bj-title';
    title.textContent = this.manifest?.title || 'Blackjack Classic';
    const sub = document.createElement('span');
    sub.className = 'bj-subtitle';
    sub.textContent = 'Blackjack Pays 3 to 2 · Dealer Stands on 17 · Single Deck';
    brand.append(title, sub);

    const metaWrap = document.createElement('div');
    metaWrap.className = 'bj-meta-wrap';
    const shoeBadge = document.createElement('span');
    shoeBadge.className = 'bj-meta-pill';
    this.el.shoeBadge = shoeBadge;
    const scoreBadge = document.createElement('span');
    scoreBadge.className = 'bj-meta-pill';
    this.el.scoreBadge = scoreBadge;
    metaWrap.append(shoeBadge, scoreBadge);
    header.append(brand, metaWrap);

    // Emerald Felt Table
    const table = document.createElement('div');
    table.className = 'bj-table';

    const dealerZone = document.createElement('div');
    dealerZone.className = 'bj-zone';
    const dealerHead = document.createElement('div');
    dealerHead.className = 'bj-zone-head';
    const dealerLabel = document.createElement('span');
    dealerLabel.textContent = 'DEALER';
    const dealerScore = document.createElement('strong');
    dealerScore.className = 'bj-score-pill';
    this.el.dealerScore = dealerScore;
    dealerHead.append(dealerLabel, dealerScore);
    const dealerCards = document.createElement('div');
    dealerCards.className = 'bj-hand';
    this.el.dealerCards = dealerCards;
    dealerZone.append(dealerHead, dealerCards);

    const centerBanner = document.createElement('div');
    centerBanner.className = 'bj-banner';
    const statusText = document.createElement('div');
    statusText.className = 'bj-status';
    this.el.status = statusText;
    const betTag = document.createElement('div');
    betTag.className = 'bj-active-bet';
    this.el.betTag = betTag;
    centerBanner.append(statusText, betTag);

    const playerZone = document.createElement('div');
    playerZone.className = 'bj-zone';
    const playerHead = document.createElement('div');
    playerHead.className = 'bj-zone-head';
    const playerLabel = document.createElement('span');
    playerLabel.textContent = 'YOUR HAND';
    const playerScore = document.createElement('strong');
    playerScore.className = 'bj-score-pill is-player';
    this.el.playerScore = playerScore;
    playerHead.append(playerLabel, playerScore);
    const playerCards = document.createElement('div');
    playerCards.className = 'bj-hand';
    this.el.playerCards = playerCards;
    playerZone.append(playerHead, playerCards);

    table.append(dealerZone, centerBanner, playerZone);

    // Controls
    const controls = document.createElement('div');
    controls.className = 'bj-controls';

    const betGroup = document.createElement('div');
    betGroup.className = 'bj-bet-group';
    const betLabel = document.createElement('span');
    betLabel.className = 'bj-ctrl-label';
    betLabel.textContent = 'Wager (VC)';
    const chipsWrap = document.createElement('div');
    chipsWrap.className = 'bj-chips';
    this.el.betButtons = [];

    for (const amount of this.bets) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'bj-chip';
      chip.textContent = String(amount);
      chip.dataset.bet = String(amount);
      chip.addEventListener('click', () => this.setBet(amount));
      chipsWrap.append(chip);
      this.el.betButtons.push(chip);
    }
    betGroup.append(betLabel, chipsWrap);

    const actions = document.createElement('div');
    actions.className = 'bj-actions';

    const balBox = document.createElement('div');
    balBox.className = 'bj-balance';
    const balLabel = document.createElement('span');
    balLabel.className = 'bj-ctrl-label';
    balLabel.textContent = 'Balance';
    const balVal = document.createElement('strong');
    balVal.className = 'bj-balance-val';
    this.el.balanceVal = balVal;
    balBox.append(balLabel, balVal);

    const refillBtn = document.createElement('button');
    refillBtn.type = 'button';
    refillBtn.className = 'bj-btn bj-btn-refill';
    refillBtn.textContent = '+1,000 VC';
    refillBtn.addEventListener('click', () => {
      this.state.balance += 1000;
      this.state.statusText = 'Added +1,000 demo VC — ready to deal!';
      this.state.statusTone = 'win';
      this._syncWallet(1000);
      this._render();
    });
    this.el.refillBtn = refillBtn;

    const dealBtn = document.createElement('button');
    dealBtn.type = 'button';
    dealBtn.className = 'bj-btn bj-btn-primary';
    dealBtn.textContent = 'DEAL';
    dealBtn.addEventListener('click', () => this.deal());
    this.el.dealBtn = dealBtn;

    const hitBtn = document.createElement('button');
    hitBtn.type = 'button';
    hitBtn.className = 'bj-btn bj-btn-hit';
    hitBtn.textContent = 'HIT';
    hitBtn.addEventListener('click', () => this.hit());
    this.el.hitBtn = hitBtn;

    const standBtn = document.createElement('button');
    standBtn.type = 'button';
    standBtn.className = 'bj-btn bj-btn-stand';
    standBtn.textContent = 'STAND';
    standBtn.addEventListener('click', () => this.stand());
    this.el.standBtn = standBtn;

    const doubleBtn = document.createElement('button');
    doubleBtn.type = 'button';
    doubleBtn.className = 'bj-btn bj-btn-double';
    doubleBtn.textContent = 'DOUBLE';
    doubleBtn.addEventListener('click', () => this.doubleDown());
    this.el.doubleBtn = doubleBtn;

    actions.append(balBox, refillBtn, dealBtn, hitBtn, standBtn, doubleBtn);
    controls.append(betGroup, actions);

    root.append(header, table, controls);
    target.append(root);
    this.el.root = root;

    this._render();
  }

  setBet(amount) {
    if (this.state.phase === 'player' || this.state.phase === 'dealer') return;
    if (Number.isInteger(amount) && amount > 0) {
      this.state.bet = amount;
      this._render();
    }
  }

  _syncWallet(deltaVC) {
    this.gateway?.emitUI?.('wallet:sync', {
      balance: this.state.balance,
      deltaVC,
      roundId: Date.now(),
    });
  }

  deal(payload = {}) {
    if (this.destroyed || this.state.phase === 'player' || this.state.phase === 'dealer') return;

    if (Number.isInteger(payload?.bet) && payload.bet > 0) {
      this.state.bet = payload.bet;
    }

    if (this.state.balance < this.state.bet) {
      this.state.statusText = 'Low VC balance — click +1,000 VC to refill!';
      this.state.statusTone = 'warn';
      this._render();
      return;
    }

    if (this.state.deck.length < 12) {
      this.state.deck = buildShuffledDeck();
    }

    const bet = this.state.bet;
    this.state.balance -= bet;
    this.state.activeBet = bet;
    this.state.playerHand = [this._draw(), this._draw()];
    this.state.dealerHand = [this._draw(), this._draw()];
    this.state.hideHoleCard = true;
    this.state.lastDelta = -bet;
    this.state.phase = 'player';
    this.state.statusText = 'Your turn — Hit, Stand, or Double!';
    this.state.statusTone = '';

    this._syncWallet(-bet);

    const playerEval = handValue(this.state.playerHand);
    const dealerEval = handValue(this.state.dealerHand);

    if (playerEval.total === 21 || dealerEval.total === 21) {
      this.state.hideHoleCard = false;
      this._resolveNatural(playerEval.total === 21, dealerEval.total === 21);
      return;
    }

    this._render();
  }

  _resolveNatural(playerBJ, dealerBJ) {
    const bet = this.state.activeBet;
    this.state.phase = 'done';
    if (playerBJ && dealerBJ) {
      this.state.balance += bet;
      this.state.pushes += 1;
      this.state.statusText = 'Both Blackjack — Push (bet returned)';
      this.state.statusTone = 'warn';
      this._syncWallet(bet);
    } else if (playerBJ) {
      const profit = Math.floor(bet * 1.5);
      const payout = bet + profit;
      this.state.balance += payout;
      this.state.wins += 1;
      this.state.statusText = `BLACKJACK! +${profit.toLocaleString()} VC (3:2)`;
      this.state.statusTone = 'jackpot';
      this._syncWallet(payout);
    } else {
      this.state.losses += 1;
      this.state.statusText = `Dealer has Blackjack (−${bet.toLocaleString()} VC)`;
      this.state.statusTone = 'loss';
    }
    const netPayout = playerBJ && dealerBJ ? bet : playerBJ ? bet + Math.floor(bet * 1.5) : 0;
    this.gateway?.emitUI?.('vip:round', {
      gameId: 'blackjack-classic',
      bet,
      payout: netPayout,
    });
    this._render();
  }

  hit() {
    if (this.destroyed || this.state.phase !== 'player') return;
    this.state.playerHand.push(this._draw());
    const { total } = handValue(this.state.playerHand);

    if (total > 21) {
      this.state.hideHoleCard = false;
      this.state.phase = 'done';
      this.state.losses += 1;
      this.state.statusText = `Bust (${total}) — Dealer wins (−${this.state.activeBet.toLocaleString()} VC)`;
      this.state.statusTone = 'loss';
      this.gateway?.emitUI?.('vip:round', {
        gameId: 'blackjack-classic',
        bet: this.state.activeBet,
        payout: 0,
      });
      this._render();
      return;
    }

    if (total === 21) {
      this._render();
      this._setTimer(() => this.stand(), 320);
      return;
    }

    this.state.statusText = `You have ${formatHandScore(this.state.playerHand)} — Hit or Stand?`;
    this._render();
  }

  doubleDown() {
    if (
      this.destroyed ||
      this.state.phase !== 'player' ||
      this.state.playerHand.length !== 2 ||
      this.state.balance < this.state.activeBet
    ) {
      return;
    }
    const extra = this.state.activeBet;
    this.state.balance -= extra;
    this.state.activeBet += extra;
    this._syncWallet(-extra);

    this.state.playerHand.push(this._draw());
    const { total } = handValue(this.state.playerHand);

    if (total > 21) {
      this.state.hideHoleCard = false;
      this.state.phase = 'done';
      this.state.losses += 1;
      this.state.statusText = `Double Bust (${total}) (−${this.state.activeBet.toLocaleString()} VC)`;
      this.state.statusTone = 'loss';
      this.gateway?.emitUI?.('vip:round', {
        gameId: 'blackjack-classic',
        bet: this.state.activeBet,
        payout: 0,
      });
      this._render();
      return;
    }

    this.state.statusText = `Doubled to ${this.state.activeBet} VC — Dealer plays…`;
    this._render();
    this._setTimer(() => this.stand(), 420);
  }

  stand() {
    if (this.destroyed || this.state.phase !== 'player') return;
    this.state.phase = 'dealer';
    this.state.hideHoleCard = false;
    this.state.statusText = 'Dealer reveals hole card…';
    this._render();

    const stepDealer = () => {
      if (this.destroyed) return;
      const d = handValue(this.state.dealerHand);
      if (d.total < 17) {
        this.state.dealerHand.push(this._draw());
        this._render();
        this._setTimer(stepDealer, 460);
      } else {
        this._finishRound();
      }
    };

    this._setTimer(stepDealer, 420);
  }

  _finishRound() {
    const pTotal = handValue(this.state.playerHand).total;
    const dTotal = handValue(this.state.dealerHand).total;
    const bet = this.state.activeBet;
    this.state.phase = 'done';

    if (dTotal > 21) {
      this.state.balance += bet * 2;
      this.state.wins += 1;
      this.state.statusText = `Dealer busts (${dTotal}) — You win +${bet.toLocaleString()} VC!`;
      this.state.statusTone = 'win';
      this._syncWallet(bet * 2);
    } else if (pTotal > dTotal) {
      this.state.balance += bet * 2;
      this.state.wins += 1;
      this.state.statusText = `You win ${pTotal} vs ${dTotal} (+${bet.toLocaleString()} VC)!`;
      this.state.statusTone = 'win';
      this._syncWallet(bet * 2);
    } else if (pTotal === dTotal) {
      this.state.balance += bet;
      this.state.pushes += 1;
      this.state.statusText = `Push ${pTotal} vs ${dTotal} — Bet returned`;
      this.state.statusTone = 'warn';
      this._syncWallet(bet);
    } else {
      this.state.losses += 1;
      this.state.statusText = `Dealer wins ${dTotal} vs ${pTotal} (−${bet.toLocaleString()} VC)`;
      this.state.statusTone = 'loss';
    }

    const payout = dTotal > 21 || pTotal > dTotal ? bet * 2 : pTotal === dTotal ? bet : 0;
    this.gateway?.emitUI?.('vip:round', {
      gameId: 'blackjack-classic',
      bet,
      payout,
    });

    this._render();
  }

  _render() {
    if (!this.el.dealerCards) return;

    this.el.dealerCards.replaceChildren();
    this.state.dealerHand.forEach((card, i) => {
      const hidden = i === 1 && this.state.hideHoleCard;
      this.el.dealerCards.append(createCardElement(card, hidden, i));
    });

    this.el.playerCards.replaceChildren();
    this.state.playerHand.forEach((card, i) => {
      this.el.playerCards.append(createCardElement(card, false, i));
    });

    this.el.dealerScore.textContent = formatHandScore(this.state.dealerHand, this.state.hideHoleCard);
    this.el.playerScore.textContent = formatHandScore(this.state.playerHand, false);
    this.el.balanceVal.textContent = `${this.state.balance.toLocaleString()} VC`;
    this.el.shoeBadge.textContent = `Deck: ${this.state.deck.length}`;
    this.el.scoreBadge.textContent = `W ${this.state.wins} · L ${this.state.losses} · P ${this.state.pushes}`;

    this.el.status.textContent = this.state.statusText;
    this.el.status.className = this.state.statusTone ? `bj-status is-${this.state.statusTone}` : 'bj-status';
    this.el.betTag.textContent = this.state.activeBet > 0 && (this.state.phase === 'player' || this.state.phase === 'dealer')
      ? `In Play: ${this.state.activeBet} VC`
      : '';

    const canDeal = this.state.phase === 'idle' || this.state.phase === 'done';
    const canAct = this.state.phase === 'player';
    const canDouble = canAct && this.state.playerHand.length === 2 && this.state.balance >= this.state.activeBet;

    this.el.dealBtn.disabled = !canDeal;
    this.el.dealBtn.textContent = this.state.phase === 'done' ? `NEW HAND · ${this.state.bet}` : `DEAL · ${this.state.bet}`;
    this.el.hitBtn.disabled = !canAct;
    this.el.standBtn.disabled = !canAct;
    this.el.doubleBtn.disabled = !canDouble;
    this.el.refillBtn.classList.toggle('is-needed', canDeal && this.state.balance < this.state.bet);

    for (const chip of this.el.betButtons) {
      chip.classList.toggle('is-active', Number(chip.dataset.bet) === this.state.bet);
      chip.disabled = !canDeal;
    }
  }

  onAction(action, payload = {}) {
    if (this.destroyed) return { ok: false, code: 'DESTROYED' };
    if (action === 'bet') {
      const nextBet = payload?.payload?.bet ?? payload?.bet;
      if (Number.isInteger(nextBet) && this.bets.includes(nextBet)) {
        this.setBet(nextBet);
      }
      return { ok: true };
    }
    if (action === 'deal' || action === 'primary' || action === 'primaryAction') {
      if (this.state.phase === 'player') {
        this.hit();
      } else {
        this.deal(payload?.payload || payload);
      }
      return { ok: true };
    }
    if (action === 'hit') {
      this.hit();
      return { ok: true };
    }
    if (action === 'stand') {
      this.stand();
      return { ok: true };
    }
    if (action === 'double') {
      this.doubleDown();
      return { ok: true };
    }
    return { ok: false, code: 'UNSUPPORTED_ACTION', action };
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      return this.onAction(payload?.action || 'deal', payload?.payload || {});
    }
    if (name === 'wallet:sync' && typeof payload?.balance === 'number') {
      this.state.balance = Math.floor(payload.balance);
      this._render();
    }
    return undefined;
  }

  async unmount() {
    this.destroy();
  }

  destroy() {
    this.destroyed = true;
    for (const id of this._timers) window.clearTimeout(id);
    this._timers.clear();
    if (this.mountEl) this.mountEl.replaceChildren();
    this.el = {};
  }
}
