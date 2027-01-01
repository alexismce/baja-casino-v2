const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const SUITS = ['♠', '♥', '♦', '♣'];
const RANK_VAL = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));
const FACE_RANKS = new Set(['J', 'Q', 'K', 'A']);

const PAYTABLE = [
  { key: 'royal', label: 'Royal Flush', payouts: [250, 500, 750, 1000, 4000] },
  { key: 'straight_flush', label: 'Straight Flush', payouts: [50, 100, 150, 200, 250] },
  { key: 'quads', label: 'Four of a Kind', payouts: [25, 50, 75, 100, 125] },
  { key: 'full_house', label: 'Full House', payouts: [9, 18, 27, 36, 45] },
  { key: 'flush', label: 'Flush', payouts: [6, 12, 18, 24, 30] },
  { key: 'straight', label: 'Straight', payouts: [4, 8, 12, 16, 20] },
  { key: 'trips', label: 'Three of a Kind', payouts: [3, 6, 9, 12, 15] },
  { key: 'two_pair', label: 'Two Pair', payouts: [2, 4, 6, 8, 10] },
  { key: 'jacks', label: 'Jacks or Better', payouts: [1, 2, 3, 4, 5] }
];

const PAY_INDEX = Object.fromEntries(PAYTABLE.map((row, idx) => [row.key, idx]));

class VideoPokerAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try { this.ctx = new AudioCtx(); } catch { return null; }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration, type = 'triangle', gainPeak = 0.08, delay = 0, endFreq = null) {
    const ctx = this.unlock();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  dealCard(delay = 0) {
    this.playTone(290, 0.08, 'sine', 0.055, delay, 620);
  }

  holdToggle(held) {
    if (held) this.playTone(760, 0.065, 'triangle', 0.075, 0, 980);
    else this.playTone(520, 0.06, 'triangle', 0.055, 0, 380);
  }

  hint() {
    this.playTone(620, 0.07, 'sine', 0.05, 0);
    this.playTone(880, 0.09, 'sine', 0.05, 0.06);
  }

  lose() {
    this.playTone(220, 0.14, 'sawtooth', 0.035, 0, 140);
  }

  win(rankIdx) {
    // rankIdx: 0 = Royal Flush, 8 = Jacks or Better
    const isBig = rankIdx <= 4;
    const notes = rankIdx === 0
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
      : isBig
        ? [523.25, 659.25, 783.99, 1046.5]
        : [523.25, 659.25, 783.99];
    notes.forEach((n, i) => {
      this.playTone(n, isBig ? 0.24 : 0.16, 'triangle', isBig ? 0.08 : 0.06, i * 0.075);
    });
  }

  doubleWin() {
    [587.33, 783.99, 1174.66].forEach((n, i) => {
      this.playTone(n, 0.18, 'triangle', 0.07, i * 0.07);
    });
  }

  collect() {
    [740, 987.77].forEach((n, i) => {
      this.playTone(n, 0.12, 'sine', 0.06, i * 0.055);
    });
  }
}

function createShuffledDeck() {
  const deck = [];
  for (const s of SUITS) {
    for (const r of RANKS) {
      deck.push({ rank: r, suit: s, red: s === '♥' || s === '♦' });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function evaluateHand(hand) {
  if (!Array.isArray(hand) || hand.length !== 5) {
    return { key: null, label: 'No Pair', winIndices: [], rankIdx: -1 };
  }
  const counts = new Map();
  const byRank = new Map();
  hand.forEach((c, i) => {
    counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
    if (!byRank.has(c.rank)) byRank.set(c.rank, []);
    byRank.get(c.rank).push(i);
  });

  const sortedEntries = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const topCount = sortedEntries[0][1];
  const secondCount = sortedEntries[1]?.[1] || 0;
  const flush = hand.every((c) => c.suit === hand[0].suit);
  const sortedVals = hand.map((c) => RANK_VAL[c.rank]).sort((a, b) => a - b);
  const wheel = sortedVals[0] === 2 && sortedVals[1] === 3 && sortedVals[2] === 4 && sortedVals[3] === 5 && sortedVals[4] === 14;
  const straight = wheel || sortedVals.every((v, i) => i === 0 || v === sortedVals[i - 1] + 1);
  const all = [0, 1, 2, 3, 4];

  if (flush && straight && sortedVals[0] === 10 && sortedVals[4] === 14) {
    return { key: 'royal', label: 'Royal Flush', winIndices: all, rankIdx: PAY_INDEX.royal };
  }
  if (flush && straight) {
    return { key: 'straight_flush', label: 'Straight Flush', winIndices: all, rankIdx: PAY_INDEX.straight_flush };
  }
  if (topCount === 4) {
    return { key: 'quads', label: 'Four of a Kind', winIndices: byRank.get(sortedEntries[0][0]), rankIdx: PAY_INDEX.quads };
  }
  if (topCount === 3 && secondCount === 2) {
    return { key: 'full_house', label: 'Full House', winIndices: all, rankIdx: PAY_INDEX.full_house };
  }
  if (flush) {
    return { key: 'flush', label: 'Flush', winIndices: all, rankIdx: PAY_INDEX.flush };
  }
  if (straight) {
    return { key: 'straight', label: 'Straight', winIndices: all, rankIdx: PAY_INDEX.straight };
  }
  if (topCount === 3) {
    return { key: 'trips', label: 'Three of a Kind', winIndices: byRank.get(sortedEntries[0][0]), rankIdx: PAY_INDEX.trips };
  }
  if (topCount === 2 && secondCount === 2) {
    const idx = [...byRank.get(sortedEntries[0][0]), ...byRank.get(sortedEntries[1][0])];
    return { key: 'two_pair', label: 'Two Pair', winIndices: idx, rankIdx: PAY_INDEX.two_pair };
  }
  if (topCount === 2 && RANK_VAL[sortedEntries[0][0]] >= 11) {
    return { key: 'jacks', label: 'Jacks or Better', winIndices: byRank.get(sortedEntries[0][0]), rankIdx: PAY_INDEX.jacks };
  }
  return { key: null, label: 'No Win', winIndices: [], rankIdx: -1 };
}

function suggestHolds(hand) {
  const held = [false, false, false, false, false];
  const ev = evaluateHand(hand);
  if (ev.key && ev.winIndices.length > 0) {
    for (const i of ev.winIndices) held[i] = true;
    return held;
  }
  // Check low pair
  const byRank = new Map();
  hand.forEach((c, i) => {
    if (!byRank.has(c.rank)) byRank.set(c.rank, []);
    byRank.get(c.rank).push(i);
  });
  for (const indices of byRank.values()) {
    if (indices.length >= 2) {
      for (const i of indices) held[i] = true;
      return held;
    }
  }
  // Check 4-card flush draw
  const bySuit = new Map();
  hand.forEach((c, i) => {
    if (!bySuit.has(c.suit)) bySuit.set(c.suit, []);
    bySuit.get(c.suit).push(i);
  });
  for (const indices of bySuit.values()) {
    if (indices.length === 4) {
      for (const i of indices) held[i] = true;
      return held;
    }
  }
  // Hold high cards (J, Q, K, A)
  hand.forEach((c, i) => {
    if (RANK_VAL[c.rank] >= 11) held[i] = true;
  });
  return held;
}

function payoutFor(key, bet, coins = 1) {
  const row = PAYTABLE.find((r) => r.key === key);
  if (!row) return 0;
  const idx = Math.max(0, Math.min(4, coins - 1));
  return Math.floor(bet * row.payouts[idx] / coins);
}

function buildCardFace(card) {
  const front = document.createElement('div');
  front.className = `vp-card-face vp-card-front${card.red ? ' is-red' : ''}${FACE_RANKS.has(card.rank) ? ' is-face' : ''}`;

  const top = document.createElement('div');
  top.className = 'vp-corner';
  const tr = document.createElement('span');
  tr.className = 'vp-corner-rank';
  tr.textContent = card.rank;
  const ts = document.createElement('span');
  ts.className = 'vp-corner-suit';
  ts.textContent = card.suit;
  top.append(tr, ts);

  const center = document.createElement('div');
  center.className = 'vp-center-emblem';
  center.textContent = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K'
    ? `${card.rank}${card.suit}`
    : card.suit;

  const bot = document.createElement('div');
  bot.className = 'vp-corner vp-corner--br';
  const br = document.createElement('span');
  br.className = 'vp-corner-rank';
  br.textContent = card.rank;
  const bs = document.createElement('span');
  bs.className = 'vp-corner-suit';
  bs.textContent = card.suit;
  bot.append(br, bs);

  front.append(top, center, bot);
  return front;
}

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest;
    this.availableBets = Array.isArray(manifest?.economy?.availableBets) && manifest.economy.availableBets.length
      ? manifest.economy.availableBets
      : [10, 25, 50, 100, 250, 500];
    this.bet = manifest?.economy?.defaultBet || this.availableBets[0] || 10;
    this.coins = 5; // Highlights max Royal Flush bonus column cleanly
    this.balance = 1000;
    this.gateway = null;
    this.audio = new VideoPokerAudio();

    this.deck = [];
    this.hand = [
      { rank: 'A', suit: '♠', red: false },
      { rank: 'K', suit: '♠', red: false },
      { rank: 'Q', suit: '♠', red: false },
      { rank: 'J', suit: '♠', red: false },
      { rank: '10', suit: '♠', red: false }
    ];
    this.held = [false, false, false, false, false];
    this.hinted = [false, false, false, false, false];
    this.winIndices = new Set();
    this.activePayKey = null;
    this.previewPayKey = null;
    this.phase = 'idle'; // 'idle' | 'drawn' | 'settled' | 'double'
    this.lastStake = 0;
    this.pendingWin = 0;
    this.doubleCount = 0;
    this.doubleDealer = null;
    this.doubleChoices = [];
    this.doublePicked = -1;
    this.dealFlipToken = 0;

    this.stats = { hands: 0, wins: 0, streak: 0, bestHand: '—' };
    this.particles = [];
    this.rafId = null;
    this.timers = new Set();
    this.unsubs = [];
    this.stage = null;
    this.root = null;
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

  mount(container, ctx = {}) {
    const stage = container && typeof container.replaceChildren === 'function' ? container : container?.stage || null;
    const opts = container && typeof container.replaceChildren === 'function' ? (ctx || {}) : (container || {});
    this.stage = stage;
    this.gateway = opts.gateway || this.gateway || null;
    if (typeof opts.balance === 'number' && Number.isFinite(opts.balance)) this.balance = opts.balance;
    if (!this.stage) return;

    const root = document.createElement('div');
    root.className = 'game-root bc-vp';

    // Particle canvas
    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.className = 'vp-fx-canvas';

    // Header
    const header = document.createElement('div');
    header.className = 'vp-header';
    const brand = document.createElement('div');
    brand.className = 'vp-brand';
    const title = document.createElement('h2');
    title.className = 'vp-title';
    title.textContent = 'Jacks or Better';
    const meta = document.createElement('span');
    meta.className = 'vp-meta';
    meta.textContent = '9/6 Video Poker · Keys 1–5 Hold · Space Deal';
    brand.append(title, meta);

    const hRight = document.createElement('div');
    hRight.className = 'vp-header-right';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'vp-balance';
    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'vp-mute-btn';
    this.muteBtn.textContent = 'Sound On';
    this.muteBtn.addEventListener('click', () => {
      this.audio.muted = !this.audio.muted;
      this.muteBtn.dataset.muted = String(this.audio.muted);
      this.muteBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
    });
    hRight.append(this.balanceEl, this.muteBtn);
    header.append(brand, hRight);

    // Paytable
    const ptWrap = document.createElement('div');
    ptWrap.className = 'vp-paytable-wrap';
    this.paytableEl = document.createElement('table');
    this.paytableEl.className = 'vp-paytable';
    ptWrap.append(this.paytableEl);

    // Arena
    const arena = document.createElement('div');
    arena.className = 'vp-arena';
    this.bannerEl = document.createElement('div');
    this.bannerEl.className = 'vp-banner';
    this.bannerEl.textContent = 'Set your bet and press Deal to start.';

    this.cardsRow = document.createElement('div');
    this.cardsRow.className = 'vp-cards';

    this.doublePanel = document.createElement('div');
    this.doublePanel.className = 'vp-double-panel';
    this.doublePanel.hidden = true;

    arena.append(this.bannerEl, this.cardsRow, this.doublePanel);

    // Controls
    const controls = document.createElement('div');
    controls.className = 'vp-controls';
    this.betGroup = document.createElement('div');
    this.betGroup.className = 'vp-bet-group';
    this.betButtons = this.availableBets.map((amount) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vp-chip-btn';
      btn.textContent = `${amount}`;
      btn.addEventListener('click', () => {
        if (this.phase === 'drawn' || this.phase === 'double') return;
        this.bet = amount;
        this.audio.holdToggle(true);
        this.renderBetButtons();
        this.renderPaytable();
        this.emitUI('cartridge:bet', { bet: amount, gameId: this.manifest?.id || 'video-poker-jacks' });
      });
      this.betGroup.append(btn);
      return { amount, btn };
    });

    const actions = document.createElement('div');
    actions.className = 'vp-actions';

    this.hintBtn = document.createElement('button');
    this.hintBtn.type = 'button';
    this.hintBtn.className = 'vp-btn-sec';
    this.hintBtn.textContent = 'Hint';
    this.hintBtn.addEventListener('click', () => this.applyHint());

    this.doubleBtn = document.createElement('button');
    this.doubleBtn.type = 'button';
    this.doubleBtn.className = 'vp-btn-sec vp-btn-double';
    this.doubleBtn.textContent = 'Double Up';
    this.doubleBtn.hidden = true;
    this.doubleBtn.addEventListener('click', () => this.enterDoubleUp());

    this.primaryBtn = document.createElement('button');
    this.primaryBtn.type = 'button';
    this.primaryBtn.className = 'vp-btn-primary';
    this.primaryBtn.textContent = 'Deal';
    this.primaryBtn.addEventListener('click', () => this.onAction('deal'));

    actions.append(this.hintBtn, this.doubleBtn, this.primaryBtn);
    controls.append(this.betGroup, actions);

    // Stats Footer
    this.statsEl = document.createElement('div');
    this.statsEl.className = 'vp-stats';

    root.append(this.fxCanvas, header, ptWrap, arena, controls, this.statsEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.renderBalance();
    this.renderBetButtons();
    this.renderPaytable();
    this.renderHand(false, true);
    this.renderControls();
    this.renderStats();
    this.bindHostListeners();
  }

  bindHostListeners() {
    const onHostAction = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0 && this.phase !== 'drawn' && this.phase !== 'double') {
        this.bet = ev.detail.bet;
        this.renderBetButtons();
        this.renderPaytable();
      }
      if (action === 'deal' || action === 'primaryAction') this.onAction('deal');
    };
    const onBet = (ev) => {
      const b = ev?.detail?.bet ?? ev?.detail?.amount;
      if (typeof b === 'number' && b > 0 && this.phase !== 'drawn' && this.phase !== 'double') {
        this.bet = b;
        this.renderBetButtons();
        this.renderPaytable();
      }
    };
    const onKey = (ev) => {
      const tag = ev.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ev.code === 'Space') {
        ev.preventDefault();
        this.onAction('deal');
      } else if (ev.key >= '1' && ev.key <= '5') {
        this.toggleHold(Number(ev.key) - 1);
      } else if (ev.key === 'h' || ev.key === 'H') {
        this.applyHint();
      } else if (ev.key === 'd' || ev.key === 'D') {
        if (this.phase === 'settled' && this.pendingWin > 0) this.enterDoubleUp();
      } else if (ev.key === 'm' || ev.key === 'M') {
        this.muteBtn?.click();
      }
    };

    for (const evt of ['cartridge:action', 'game:action', 'dock:deal']) {
      window.addEventListener(evt, onHostAction);
      this.unsubs.push(() => window.removeEventListener(evt, onHostAction));
    }
    window.addEventListener('cartridge:bet', onBet);
    this.unsubs.push(() => window.removeEventListener('cartridge:bet', onBet));
    window.addEventListener('keydown', onKey);
    this.unsubs.push(() => window.removeEventListener('keydown', onKey));
  }

  renderBalance() {
    if (!this.balanceEl) return;
    this.balanceEl.replaceChildren();
    const label = document.createTextNode('Balance ');
    const val = document.createElement('strong');
    val.textContent = `${this.balance.toLocaleString()} VC`;
    this.balanceEl.append(label, val);
  }

  renderBetButtons() {
    const locked = this.phase === 'drawn' || this.phase === 'double';
    for (const { amount, btn } of this.betButtons) {
      btn.dataset.active = String(amount === this.bet);
      btn.disabled = locked;
    }
  }

  renderPaytable() {
    const thead = document.createElement('thead');
    const hRow = document.createElement('tr');
    const hName = document.createElement('th');
    hName.textContent = 'Hand';
    hRow.append(hName);
    for (let c = 1; c <= 5; c += 1) {
      const th = document.createElement('th');
      th.textContent = `${c}×`;
      if (c === this.coins) th.className = 'vp-col-active';
      hRow.append(th);
    }
    thead.append(hRow);

    const tbody = document.createElement('tbody');
    for (const row of PAYTABLE) {
      const tr = document.createElement('tr');
      if (this.activePayKey === row.key) tr.className = 'is-win';
      else if (this.previewPayKey === row.key && this.phase === 'drawn') tr.className = 'is-preview';

      const nameTd = document.createElement('td');
      nameTd.textContent = row.label;
      tr.append(nameTd);

      for (let c = 1; c <= 5; c += 1) {
        const td = document.createElement('td');
        td.textContent = `${Math.floor(this.bet * row.payouts[c - 1] / c).toLocaleString()}`;
        if (c === this.coins) td.className = 'vp-col-active';
        tr.append(td);
      }
      tbody.append(tr);
    }
    this.paytableEl.replaceChildren(thead, tbody);
  }

  renderHand(animate = false, faceDown = false) {
    this.cardsRow.hidden = this.phase === 'double';
    this.doublePanel.hidden = this.phase !== 'double';

    const nodes = this.hand.map((card, i) => {
      const slot = document.createElement('div');
      slot.className = 'vp-slot';

      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      const isHeld = this.held[i];
      const isWin = this.winIndices.has(i) && this.phase === 'settled';
      const isHint = this.hinted[i] && this.phase === 'drawn' && !isHeld;
      cardBtn.className = 'vp-card-btn';
      if (isHeld) cardBtn.classList.add('is-held');
      if (isWin) cardBtn.classList.add('is-win');
      if (isHint) cardBtn.classList.add('is-hint');
      if (faceDown) cardBtn.classList.add('is-facedown');
      if (animate && !isHeld) {
        cardBtn.classList.add('is-dealing');
        cardBtn.style.setProperty('animation-delay', `${i * 55}ms`);
      }
      cardBtn.disabled = this.phase !== 'drawn';
      cardBtn.setAttribute('aria-label', `${card.rank}${card.suit}${isHeld ? ', held' : ''}`);
      cardBtn.addEventListener('click', () => this.toggleHold(i));

      const inner = document.createElement('div');
      inner.className = 'vp-card-inner';
      if (animate && !isHeld) inner.style.setProperty('animation-delay', `${i * 55}ms`);

      const front = buildCardFace(card);
      const back = document.createElement('div');
      back.className = 'vp-card-face vp-card-back';
      inner.append(front, back);
      cardBtn.append(inner);

      if (isHeld) {
        const tag = document.createElement('span');
        tag.className = 'vp-hold-tag';
        tag.textContent = 'HELD';
        cardBtn.append(tag);
      }

      const holdBtn = document.createElement('button');
      holdBtn.type = 'button';
      holdBtn.className = 'vp-hold-btn';
      holdBtn.dataset.active = String(isHeld);
      holdBtn.textContent = isHeld ? 'Held' : 'Hold';
      holdBtn.disabled = this.phase !== 'drawn';
      holdBtn.addEventListener('click', () => this.toggleHold(i));

      slot.append(cardBtn, holdBtn);
      return slot;
    });
    this.cardsRow.replaceChildren(...nodes);
  }

  renderDoubleUp() {
    this.cardsRow.hidden = true;
    this.doublePanel.hidden = false;
    this.doublePanel.replaceChildren();

    const heading = document.createElement('p');
    heading.className = 'vp-double-title';
    heading.textContent = `Double Up · Stake ${this.pendingWin.toLocaleString()} VC · Beat the dealer's card (Round ${this.doubleCount + 1}/5)`;

    const grid = document.createElement('div');
    grid.className = 'vp-double-grid';

    // Dealer slot
    const dSlot = document.createElement('div');
    dSlot.className = 'vp-slot';
    const dBtn = document.createElement('div');
    dBtn.className = 'vp-card-btn';
    const dInner = document.createElement('div');
    dInner.className = 'vp-card-inner';
    dInner.append(buildCardFace(this.doubleDealer), Object.assign(document.createElement('div'), { className: 'vp-card-face vp-card-back' }));
    dBtn.append(dInner);
    const dLbl = document.createElement('span');
    dLbl.className = 'vp-double-label';
    dLbl.textContent = 'DEALER';
    dSlot.append(dBtn, dLbl);
    grid.append(dSlot);

    // 4 pickable cards
    this.doubleChoices.forEach((card, idx) => {
      const slot = document.createElement('div');
      slot.className = 'vp-slot';
      const revealed = this.doublePicked === idx || this.doublePicked !== -1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `vp-card-btn${revealed ? '' : ' is-facedown'}`;
      if (this.doublePicked === idx && RANK_VAL[card.rank] > RANK_VAL[this.doubleDealer.rank]) {
        btn.classList.add('is-win');
      }
      btn.disabled = this.doublePicked !== -1;
      btn.setAttribute('aria-label', revealed ? `${card.rank}${card.suit}` : `Hidden card ${idx + 1}`);
      btn.addEventListener('click', () => this.pickDoubleCard(idx));

      const inner = document.createElement('div');
      inner.className = 'vp-card-inner';
      inner.append(buildCardFace(card), Object.assign(document.createElement('div'), { className: 'vp-card-face vp-card-back' }));
      btn.append(inner);

      const lbl = document.createElement('span');
      lbl.className = 'vp-double-label';
      lbl.textContent = this.doublePicked === idx ? 'PICKED' : `PICK ${idx + 1}`;
      slot.append(btn, lbl);
      grid.append(slot);
    });

    this.doublePanel.append(heading, grid);
  }

  renderControls() {
    this.renderBetButtons();
    if (this.phase === 'drawn') {
      this.primaryBtn.textContent = 'Draw';
      this.primaryBtn.disabled = false;
      this.hintBtn.disabled = false;
      this.doubleBtn.hidden = true;
    } else if (this.phase === 'settled' && this.pendingWin > 0 && this.doubleCount < 5) {
      this.primaryBtn.textContent = `Collect ${this.pendingWin.toLocaleString()} VC`;
      this.primaryBtn.disabled = false;
      this.hintBtn.disabled = true;
      this.doubleBtn.hidden = false;
      this.doubleBtn.textContent = 'Double Up';
    } else if (this.phase === 'double') {
      this.primaryBtn.textContent = `Collect ${this.pendingWin.toLocaleString()} VC`;
      this.primaryBtn.disabled = this.doublePicked !== -1;
      this.hintBtn.disabled = true;
      this.doubleBtn.hidden = true;
    } else {
      this.primaryBtn.textContent = `Deal · ${this.bet}`;
      this.primaryBtn.disabled = false;
      this.hintBtn.disabled = true;
      this.doubleBtn.hidden = true;
    }
  }

  renderStats() {
    const left = document.createElement('div');
    left.className = 'vp-stats-group';
    const items = [
      ['Hands', String(this.stats.hands)],
      ['Wins', String(this.stats.wins)],
      ['Streak', String(this.stats.streak)],
      ['Best', this.stats.bestHand]
    ];
    items.forEach(([k, v], idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.textContent = '·';
        sep.setAttribute('aria-hidden', 'true');
        left.append(sep);
      }
      const span = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = v;
      span.append(`${k} `, strong);
      left.append(span);
    });

    const right = document.createElement('span');
    right.textContent = 'Demo table · Royal Flush 800× at max';
    this.statsEl.replaceChildren(left, right);
  }

  toggleHold(index) {
    if (this.phase !== 'drawn') return;
    if (index < 0 || index > 4) return;
    this.held[index] = !this.held[index];
    this.hinted[index] = false;
    this.audio.holdToggle(this.held[index]);
    this.renderHand(false, false);
  }

  applyHint() {
    if (this.phase !== 'drawn') return;
    const suggested = suggestHolds(this.hand);
    this.hinted = suggested.slice();
    this.held = suggested.slice();
    this.audio.hint();
    this.renderHand(false, false);
    const heldCount = suggested.filter(Boolean).length;
    this.bannerEl.className = 'vp-banner';
    this.bannerEl.textContent = heldCount > 0
      ? `Suggested hold applied (${heldCount} card${heldCount === 1 ? '' : 's'}). Press Draw.`
      : 'No strong hold — draw all 5 fresh cards.';
  }

  collectPending(thenDeal = false) {
    if (this.pendingWin <= 0) return;
    const payout = this.pendingWin;
    this.balance += payout;
    this.pendingWin = 0;
    this.doubleCount = 0;
    this.audio.collect();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'video-poker-jacks' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'video-poker-jacks', bet: this.lastStake, payout });
    this.renderBalance();
    this.phase = 'idle';
    this.activePayKey = null;
    this.winIndices.clear();
    this.renderPaytable();
    this.renderHand(false, false);
    this.renderControls();
    this.bannerEl.className = 'vp-banner is-win';
    this.bannerEl.textContent = `Collected ${payout.toLocaleString()} VC!`;
    if (thenDeal) this.startDeal();
  }

  enterDoubleUp() {
    if (this.phase !== 'settled' || this.pendingWin <= 0 || this.doubleCount >= 5) return;
    this.clearTimers();
    this.deck = createShuffledDeck();
    this.doubleDealer = this.deck.pop();
    this.doubleChoices = [this.deck.pop(), this.deck.pop(), this.deck.pop(), this.deck.pop()];
    this.doublePicked = -1;
    this.phase = 'double';
    this.audio.dealCard(0);
    this.bannerEl.className = 'vp-banner';
    this.bannerEl.textContent = 'Pick a hidden card higher than the dealer to double your win.';
    this.renderDoubleUp();
    this.renderControls();
  }

  pickDoubleCard(idx) {
    if (this.phase !== 'double' || this.doublePicked !== -1) return;
    this.doublePicked = idx;
    const picked = this.doubleChoices[idx];
    const pVal = RANK_VAL[picked.rank];
    const dVal = RANK_VAL[this.doubleDealer.rank];
    this.renderDoubleUp();
    this.renderControls();

    if (pVal > dVal) {
      this.pendingWin *= 2;
      this.doubleCount += 1;
      this.audio.doubleWin();
      this.spawnSparks(48, '#f5d36d');
      this.bannerEl.className = 'vp-banner is-win is-big';
      this.bannerEl.textContent = `You beat ${this.doubleDealer.rank}${this.doubleDealer.suit} with ${picked.rank}${picked.suit}! Win doubled to ${this.pendingWin.toLocaleString()} VC.`;
      this.schedule(() => {
        if (this.phase !== 'double') return;
        if (this.doubleCount >= 5) {
          this.collectPending(false);
        } else {
          this.phase = 'settled';
          this.renderHand(false, false);
          this.renderControls();
        }
      }, 1250);
    } else if (pVal === dVal) {
      this.audio.holdToggle(true);
      this.bannerEl.className = 'vp-banner';
      this.bannerEl.textContent = `Tie (${picked.rank} vs ${this.doubleDealer.rank})! Win stays ${this.pendingWin.toLocaleString()} VC.`;
      this.schedule(() => {
        if (this.phase !== 'double') return;
        this.phase = 'settled';
        this.renderHand(false, false);
        this.renderControls();
      }, 1150);
    } else {
      const lost = this.pendingWin;
      this.pendingWin = 0;
      this.doubleCount = 0;
      this.audio.lose();
      this.bannerEl.className = 'vp-banner is-lose';
      this.bannerEl.textContent = `Dealer wins (${picked.rank}${picked.suit} vs ${this.doubleDealer.rank}${this.doubleDealer.suit}). Lost ${lost.toLocaleString()} VC double-up.`;
      this.emitUI('vip:round', { gameId: this.manifest?.id || 'video-poker-jacks', bet: this.lastStake, payout: 0 });
      this.schedule(() => {
        if (this.phase !== 'double') return;
        this.phase = 'idle';
        this.activePayKey = null;
        this.winIndices.clear();
        this.renderPaytable();
        this.renderHand(false, false);
        this.renderControls();
      }, 1250);
    }
  }

  startDeal() {
    if (this.balance <= 0) this.balance = 1000;
    const stake = Math.min(this.bet, this.balance);
    this.lastStake = stake;
    this.balance -= stake;
    this.deck = createShuffledDeck();
    this.hand = this.deck.splice(0, 5);
    this.held = [false, false, false, false, false];
    this.hinted = [false, false, false, false, false];
    this.winIndices.clear();
    this.activePayKey = null;
    this.doubleCount = 0;

    const preview = evaluateHand(this.hand);
    this.previewPayKey = preview.key;
    this.phase = 'drawn';

    for (let i = 0; i < 5; i += 1) this.audio.dealCard(i * 0.055);
    this.renderBalance();
    this.renderPaytable();
    this.renderHand(true, false);
    this.renderControls();
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'video-poker-jacks' });

    this.bannerEl.className = 'vp-banner';
    this.bannerEl.textContent = preview.key
      ? `Dealt ${preview.label}! Click cards to Hold, then press Draw.`
      : `Select cards to Hold (1–5) or press Hint, then Draw.`;
  }

  finishDraw() {
    for (let i = 0; i < 5; i += 1) {
      if (!this.held[i]) {
        this.hand[i] = this.deck.pop();
        this.audio.dealCard(i * 0.04);
      }
    }
    this.previewPayKey = null;
    this.hinted = [false, false, false, false, false];
    const result = evaluateHand(this.hand);
    this.stats.hands += 1;

    this.phase = 'settled';
    this.activePayKey = result.key;
    this.winIndices = new Set(result.winIndices);

    if (result.key) {
      const payout = payoutFor(result.key, this.lastStake, this.coins);
      this.pendingWin = payout;
      this.stats.wins += 1;
      this.stats.streak += 1;
      if (this.stats.bestHand === '—' || result.rankIdx < (PAY_INDEX[this.stats.bestHandKey] ?? 99)) {
        this.stats.bestHand = result.label;
        this.stats.bestHandKey = result.key;
      }
      this.audio.win(result.rankIdx);
      this.spawnSparks(result.rankIdx <= 4 ? 72 : 34, result.rankIdx === 0 ? '#fef08a' : '#f5d36d');
      this.bannerEl.className = `vp-banner is-win${result.rankIdx <= 4 ? ' is-big' : ''}`;
      this.bannerEl.textContent = `${result.label}! Won ${payout.toLocaleString()} VC — Collect or Double Up.`;
    } else {
      this.pendingWin = 0;
      this.stats.streak = 0;
      this.audio.lose();
      this.emitUI('vip:round', { gameId: this.manifest?.id || 'video-poker-jacks', bet: this.lastStake, payout: 0 });
      this.bannerEl.className = 'vp-banner is-lose';
      this.bannerEl.textContent = `No winning hand (-${this.lastStake.toLocaleString()} VC). Press Deal to play again.`;
    }

    this.renderPaytable();
    this.renderHand(true, false);
    this.renderControls();
    this.renderStats();
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0 && this.phase !== 'drawn' && this.phase !== 'double') {
      this.bet = payload.bet;
      this.renderBetButtons();
      this.renderPaytable();
    }
    if (action && action !== 'deal' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.phase === 'idle') {
      this.startDeal();
    } else if (this.phase === 'drawn') {
      this.finishDraw();
    } else if (this.phase === 'settled') {
      if (this.pendingWin > 0) this.collectPending(false);
      else this.startDeal();
    } else if (this.phase === 'double' && this.doublePicked === -1) {
      this.collectPending(false);
    }
  }

  spawnSparks(count = 36, color = '#f5d36d') {
    if (!this.fxCanvas || !this.root) return;
    const rect = this.root.getBoundingClientRect();
    this.fxCanvas.width = Math.max(1, Math.floor(rect.width));
    this.fxCanvas.height = Math.max(1, Math.floor(rect.height));
    const cx = this.fxCanvas.width * 0.5;
    const cy = this.fxCanvas.height * 0.56;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.2 + Math.random() * 5.8;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 260,
        y: cy + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.1,
        life: 1,
        decay: 0.015 + Math.random() * 0.018,
        size: 2 + Math.random() * 3.5,
        color
      });
    }
    if (!this.rafId) this.tickParticles();
  }

  tickParticles() {
    const canvas = this.fxCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.life -= p.decay;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.particles.length > 0) {
      this.rafId = requestAnimationFrame(() => this.tickParticles());
    } else {
      this.rafId = null;
    }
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
    this.clearTimers();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.particles = [];
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}