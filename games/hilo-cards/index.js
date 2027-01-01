const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['♠', '♥', '♦', '♣'];
const HOUSE_RTP = 0.97; // 3% house edge on dynamic probabilities
const MIN_SHOE_CARDS = 8;

class HiLoAudio {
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

  flip() {
    this.playTone(300, 0.085, 'sine', 0.06, 0, 680);
  }

  shuffle() {
    for (let i = 0; i < 4; i += 1) {
      this.playTone(220 + i * 55, 0.045, 'triangle', 0.04, i * 0.05, 420);
    }
  }

  hit(streak = 1, exact = false) {
    const base = Math.min(880, 420 + streak * 55);
    this.playTone(base, 0.16, 'triangle', 0.075, 0);
    this.playTone(base * 1.25, 0.2, 'triangle', 0.07, 0.065);
    if (exact) {
      this.playTone(base * 1.5, 0.26, 'sine', 0.085, 0.13);
      this.playTone(base * 2, 0.28, 'sine', 0.07, 0.19);
    }
  }

  bust() {
    this.playTone(210, 0.18, 'sawtooth', 0.045, 0, 95);
    this.playTone(135, 0.22, 'triangle', 0.04, 0.08, 70);
  }

  cashOut() {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      this.playTone(n, 0.18, 'triangle', 0.075, i * 0.06);
    });
  }

  chip() {
    this.playTone(860, 0.05, 'sine', 0.05, 0, 1040);
  }
}

function createShuffledShoe() {
  const deck = [];
  for (const suit of SUITS) {
    for (let i = 0; i < RANKS.length; i += 1) {
      deck.push({
        rank: RANKS[i],
        value: i + 1, // A = 1 ... K = 13
        suit,
        red: suit === '♥' || suit === '♦'
      });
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

function computeOdds(shoe, currentValue) {
  const total = shoe.length;
  if (total <= 0) {
    return {
      higher: { count: 0, pct: 0, mult: 0 },
      same: { count: 0, pct: 0, mult: 0 },
      lower: { count: 0, pct: 0, mult: 0 }
    };
  }
  let higherCount = 0;
  let sameCount = 0;
  let lowerCount = 0;
  for (const card of shoe) {
    if (card.value > currentValue) higherCount += 1;
    else if (card.value === currentValue) sameCount += 1;
    else lowerCount += 1;
  }

  const makeEntry = (count) => {
    if (count <= 0) return { count: 0, pct: 0, mult: 0 };
    const prob = count / total;
    const mult = Math.max(1.04, Number(((HOUSE_RTP / prob)).toFixed(2)));
    return { count, pct: Math.round(prob * 100), mult };
  };

  return {
    higher: makeEntry(higherCount),
    same: makeEntry(sameCount),
    lower: makeEntry(lowerCount)
  };
}

function buildCardFront(card) {
  const front = document.createElement('div');
  front.className = `hl-card-face hl-card-front${card.red ? ' is-red' : ''}`;

  const top = document.createElement('div');
  top.className = 'hl-corner';
  const tr = document.createElement('span');
  tr.className = 'hl-corner-rank';
  tr.textContent = card.rank;
  const ts = document.createElement('span');
  ts.className = 'hl-corner-suit';
  ts.textContent = card.suit;
  top.append(tr, ts);

  const center = document.createElement('div');
  center.className = 'hl-center-emblem';
  center.textContent = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K'
    ? `${card.rank}${card.suit}`
    : card.suit;

  const bot = document.createElement('div');
  bot.className = 'hl-corner hl-corner--br';
  const br = document.createElement('span');
  br.className = 'hl-corner-rank';
  br.textContent = card.rank;
  const bs = document.createElement('span');
  bs.className = 'hl-corner-suit';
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
    this.balance = 1000;
    this.gateway = null;
    this.audio = new HiLoAudio();

    this.shoe = createShuffledShoe();
    this.current = this.shoe.pop();
    this.streak = 0;
    this.bestStreak = 0;
    this.pot = 0;
    this.initialStake = 0;
    this.lastGuess = 'higher';
    this.lastOutcome = ''; // '' | 'win' | 'exact' | 'bust'
    this.history = [{ card: this.current, outcome: 'start' }];
    this.busy = false;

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
    root.className = 'game-root bc-hilo';

    this.fxCanvas = document.createElement('canvas');
    this.fxCanvas.className = 'hl-fx-canvas';

    // Header
    const header = document.createElement('div');
    header.className = 'hl-header';
    const brand = document.createElement('div');
    brand.className = 'hl-brand';
    const title = document.createElement('h2');
    title.className = 'hl-title';
    title.textContent = 'Hi-Lo Cards';
    const meta = document.createElement('span');
    meta.className = 'hl-meta';
    meta.textContent = 'Ace Low · Live 52-Card Shoe Odds · ↑ / ↓ / = Keys';
    brand.append(title, meta);

    const hRight = document.createElement('div');
    hRight.className = 'hl-header-right';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'hl-balance';
    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'hl-mute-btn';
    this.muteBtn.textContent = 'Sound On';
    this.muteBtn.addEventListener('click', () => {
      this.audio.muted = !this.audio.muted;
      this.muteBtn.dataset.muted = String(this.audio.muted);
      this.muteBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
    });
    hRight.append(this.balanceEl, this.muteBtn);
    header.append(brand, hRight);

    // Rank Ruler
    this.rulerEl = document.createElement('div');
    this.rulerEl.className = 'hl-ruler';
    this.rulerCells = RANKS.map((r, i) => {
      const cell = document.createElement('div');
      cell.className = 'hl-ruler-cell';
      cell.textContent = r;
      this.rulerEl.append(cell);
      return { value: i + 1, cell };
    });

    // Arena
    const arena = document.createElement('div');
    arena.className = 'hl-arena';

    // Shoe stack
    const shoeWrap = document.createElement('div');
    shoeWrap.className = 'hl-shoe-wrap';
    this.shoeStack = document.createElement('div');
    this.shoeStack.className = 'hl-shoe-stack';
    for (let i = 0; i < 3; i += 1) {
      const layer = document.createElement('div');
      layer.className = 'hl-shoe-layer';
      this.shoeStack.append(layer);
    }
    this.shoeCountEl = document.createElement('span');
    this.shoeCountEl.className = 'hl-shoe-count';
    shoeWrap.append(this.shoeStack, this.shoeCountEl);

    // Active card
    const cardStage = document.createElement('div');
    cardStage.className = 'hl-card-stage';
    this.heroCardEl = document.createElement('div');
    this.heroCardEl.className = 'hl-hero-card';
    this.bannerEl = document.createElement('div');
    this.bannerEl.className = 'hl-banner';
    this.bannerEl.textContent = 'Pick Higher, Same, or Lower to start your streak.';
    cardStage.append(this.heroCardEl, this.bannerEl);

    // Streak & Pot meter
    const meter = document.createElement('div');
    meter.className = 'hl-meter';

    const potRow = document.createElement('div');
    potRow.className = 'hl-stat-row is-pot';
    const potLbl = document.createElement('span');
    potLbl.textContent = 'Pot';
    this.potValEl = document.createElement('strong');
    potRow.append(potLbl, this.potValEl);

    const streakRow = document.createElement('div');
    streakRow.className = 'hl-stat-row';
    const streakLbl = document.createElement('span');
    streakLbl.textContent = 'Streak';
    this.streakValEl = document.createElement('strong');
    streakRow.append(streakLbl, this.streakValEl);

    const bestRow = document.createElement('div');
    bestRow.className = 'hl-stat-row';
    const bestLbl = document.createElement('span');
    bestLbl.textContent = 'Best';
    this.bestValEl = document.createElement('strong');
    bestRow.append(bestLbl, this.bestValEl);

    this.cashBtn = document.createElement('button');
    this.cashBtn.type = 'button';
    this.cashBtn.className = 'hl-cashout-btn';
    this.cashBtn.textContent = 'Cash Out';
    this.cashBtn.addEventListener('click', () => this.cashOut());

    meter.append(potRow, streakRow, bestRow, this.cashBtn);
    arena.append(shoeWrap, cardStage, meter);

    // Choice buttons
    const choices = document.createElement('div');
    choices.className = 'hl-choices';

    this.hiBtn = this.makeChoiceBtn('higher', 'Higher ↑', 'hl-choice-btn--hi');
    this.eqBtn = this.makeChoiceBtn('same', 'Same =', 'hl-choice-btn--eq');
    this.loBtn = this.makeChoiceBtn('lower', 'Lower ↓', 'hl-choice-btn--lo');
    choices.append(this.hiBtn.btn, this.eqBtn.btn, this.loBtn.btn);

    // Controls row (chips + skip)
    const controls = document.createElement('div');
    controls.className = 'hl-controls';
    const betGroup = document.createElement('div');
    betGroup.className = 'hl-bet-group';
    this.betButtons = this.availableBets.map((amount) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hl-chip-btn';
      btn.textContent = `${amount}`;
      btn.addEventListener('click', () => {
        if (this.pot > 0) return;
        this.bet = amount;
        this.audio.chip();
        this.renderBetButtons();
        this.emitUI('cartridge:bet', { bet: amount, gameId: this.manifest?.id || 'hilo-cards' });
      });
      betGroup.append(btn);
      return { amount, btn };
    });

    this.skipBtn = document.createElement('button');
    this.skipBtn.type = 'button';
    this.skipBtn.className = 'hl-skip-btn';
    this.skipBtn.textContent = 'Skip Card';
    this.skipBtn.addEventListener('click', () => this.skipCard());
    controls.append(betGroup, this.skipBtn);

    // History ribbon
    this.historyEl = document.createElement('div');
    this.historyEl.className = 'hl-history-bar';

    root.append(this.fxCanvas, header, this.rulerEl, arena, choices, controls, this.historyEl);
    this.stage.replaceChildren(root);
    this.root = root;

    this.renderAll(false);
    this.bindHostListeners();
  }

  makeChoiceBtn(choice, labelText, modClass) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hl-choice-btn ${modClass}`;
    const label = document.createElement('span');
    label.className = 'hl-choice-label';
    label.textContent = labelText;
    const odds = document.createElement('span');
    odds.className = 'hl-choice-odds';
    btn.append(label, odds);
    btn.addEventListener('click', () => this.makeGuess(choice));
    return { btn, odds };
  }

  bindHostListeners() {
    const onHostAction = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0 && this.pot === 0) {
        this.bet = ev.detail.bet;
        this.renderBetButtons();
      }
      if (action === 'deal' || action === 'primaryAction') this.onAction('deal');
    };
    const onBet = (ev) => {
      const b = ev?.detail?.bet ?? ev?.detail?.amount;
      if (typeof b === 'number' && b > 0 && this.pot === 0) {
        this.bet = b;
        this.renderBetButtons();
      }
    };
    const onKey = (ev) => {
      const tag = ev.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ev.key === 'ArrowUp' || ev.key === 'w' || ev.key === 'W') {
        ev.preventDefault();
        this.makeGuess('higher');
      } else if (ev.key === 'ArrowDown' || ev.key === 's' || ev.key === 'S') {
        ev.preventDefault();
        this.makeGuess('lower');
      } else if (ev.key === '=' || ev.key === 'e' || ev.key === 'E') {
        ev.preventDefault();
        this.makeGuess('same');
      } else if (ev.key === 'c' || ev.key === 'C') {
        this.cashOut();
      } else if (ev.code === 'Space') {
        ev.preventDefault();
        this.onAction('deal');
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

  ensureShoe() {
    if (this.shoe.length < MIN_SHOE_CARDS) {
      this.shoe = createShuffledShoe().filter(
        (c) => !(c.rank === this.current?.rank && c.suit === this.current?.suit)
      );
      this.audio.shuffle();
      this.shoeStack?.classList.remove('is-shuffling');
      void this.shoeStack?.offsetWidth;
      this.shoeStack?.classList.add('is-shuffling');
    }
  }

  renderAll(flipCard = false) {
    this.renderBalance();
    this.renderRuler();
    this.renderCard(flipCard);
    this.renderMeter();
    this.renderChoices();
    this.renderBetButtons();
    this.renderHistory();
  }

  renderBalance() {
    if (!this.balanceEl) return;
    this.balanceEl.replaceChildren();
    const val = document.createElement('strong');
    val.textContent = `${this.balance.toLocaleString()} VC`;
    this.balanceEl.append('Balance ', val);
  }

  renderRuler() {
    const curVal = this.current.value;
    for (const { value, cell } of this.rulerCells) {
      cell.classList.remove('is-lower', 'is-higher', 'is-current');
      if (value === curVal) cell.classList.add('is-current');
      else if (value < curVal) cell.classList.add('is-lower');
      else cell.classList.add('is-higher');
    }
  }

  renderCard(flip = false) {
    this.heroCardEl.className = 'hl-hero-card';
    if (this.lastOutcome === 'win' || this.lastOutcome === 'exact') {
      this.heroCardEl.classList.add('is-win');
    } else if (this.lastOutcome === 'bust') {
      this.heroCardEl.classList.add('is-bust');
    }
    const front = buildCardFront(this.current);
    const back = document.createElement('div');
    back.className = 'hl-card-face hl-card-back';
    this.heroCardEl.replaceChildren(front, back);
    if (flip) {
      void this.heroCardEl.offsetWidth;
      this.heroCardEl.classList.add('is-flipping');
    }
    if (this.shoeCountEl) {
      this.shoeCountEl.textContent = `${this.shoe.length} cards left`;
    }
  }

  renderMeter() {
    this.potValEl.textContent = `${this.pot.toLocaleString()} VC`;
    this.streakValEl.textContent = `${this.streak}`;
    this.bestValEl.textContent = `${this.bestStreak}`;
    this.cashBtn.disabled = this.pot <= 0 || this.busy;
    this.cashBtn.textContent = this.pot > 0
      ? `Cash Out ${this.pot.toLocaleString()} VC`
      : 'Cash Out';
  }

  renderChoices() {
    const odds = computeOdds(this.shoe, this.current.value);
    this.hiBtn.btn.disabled = this.busy || odds.higher.count === 0;
    this.hiBtn.odds.textContent = odds.higher.count > 0
      ? `${odds.higher.pct}% · ${odds.higher.mult.toFixed(2)}×`
      : 'No higher cards';

    this.eqBtn.btn.disabled = this.busy || odds.same.count === 0;
    this.eqBtn.odds.textContent = odds.same.count > 0
      ? `${odds.same.pct}% · ${odds.same.mult.toFixed(2)}×`
      : 'None left';

    this.loBtn.btn.disabled = this.busy || odds.lower.count === 0;
    this.loBtn.odds.textContent = odds.lower.count > 0
      ? `${odds.lower.pct}% · ${odds.lower.mult.toFixed(2)}×`
      : 'No lower cards';
  }

  renderBetButtons() {
    const locked = this.pot > 0 || this.busy;
    for (const { amount, btn } of this.betButtons) {
      btn.dataset.active = String(amount === this.bet);
      btn.disabled = locked;
    }
    this.skipBtn.disabled = locked;
  }

  renderHistory() {
    const label = document.createElement('span');
    label.className = 'hl-history-label';
    label.textContent = 'Recent cards';
    const items = this.history.slice(-8).reverse().map((entry) => {
      const chip = document.createElement('span');
      chip.className = 'hl-history-chip';
      if (entry.card.red) chip.classList.add('is-red');
      if (entry.outcome === 'win' || entry.outcome === 'exact') chip.classList.add('is-win');
      if (entry.outcome === 'bust') chip.classList.add('is-bust');
      const marker = entry.outcome === 'win' ? ' ✓' : entry.outcome === 'exact' ? ' ★' : entry.outcome === 'bust' ? ' ✗' : '';
      chip.textContent = `${entry.card.rank}${entry.card.suit}${marker}`;
      return chip;
    });
    this.historyEl.replaceChildren(label, ...items);
  }

  skipCard() {
    if (this.pot > 0 || this.busy) return;
    this.ensureShoe();
    this.current = this.shoe.pop();
    this.lastOutcome = '';
    this.history.push({ card: this.current, outcome: 'start' });
    this.audio.flip();
    this.bannerEl.className = 'hl-banner';
    this.bannerEl.textContent = `Swapped to ${this.current.rank}${this.current.suit}. Make your call!`;
    this.renderAll(true);
  }

  cashOut() {
    if (this.pot <= 0 || this.busy) return;
    const payout = this.pot;
    const stake = this.initialStake || payout;
    this.balance += payout;
    this.pot = 0;
    this.initialStake = 0;
    this.streak = 0;
    this.lastOutcome = 'win';
    this.audio.cashOut();
    this.spawnSparks(54, '#f5d36d');
    this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'hilo-cards' });
    this.emitUI('vip:round', { gameId: this.manifest?.id || 'hilo-cards', bet: stake, payout });
    this.bannerEl.className = 'hl-banner is-exact';
    this.bannerEl.textContent = `Cashed out ${payout.toLocaleString()} VC!`;
    this.renderAll(false);
  }

  makeGuess(guess) {
    if (this.busy) return;
    this.ensureShoe();
    const odds = computeOdds(this.shoe, this.current.value);
    const chosenOdds = odds[guess];
    if (!chosenOdds || chosenOdds.count <= 0) return;

    this.lastGuess = guess;
    if (this.pot === 0) {
      if (this.balance <= 0) this.balance = 1000;
      const stake = Math.min(this.bet, this.balance);
      this.balance -= stake;
      this.pot = stake;
      this.initialStake = stake;
      this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'hilo-cards' });
    }

    const prev = this.current;
    const next = this.shoe.pop();
    this.current = next;
    this.audio.flip();

    const hit =
      (guess === 'higher' && next.value > prev.value) ||
      (guess === 'lower' && next.value < prev.value) ||
      (guess === 'same' && next.value === prev.value);

    if (hit) {
      this.streak += 1;
      if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      const exact = guess === 'same';
      this.pot = Math.max(this.pot + 1, Math.round(this.pot * chosenOdds.mult));
      this.lastOutcome = exact ? 'exact' : 'win';
      this.history.push({ card: next, outcome: this.lastOutcome });
      this.audio.hit(this.streak, exact);
      this.spawnSparks(exact ? 64 : 26 + Math.min(28, this.streak * 6), exact ? '#f5d36d' : '#34d399');
      this.bannerEl.className = `hl-banner ${exact ? 'is-exact' : 'is-win'}`;
      this.bannerEl.textContent = `${exact ? 'Exact Match!' : 'Hit!'} ${next.rank}${next.suit} (${chosenOdds.mult.toFixed(2)}×) · Pot ${this.pot.toLocaleString()} VC`;
    } else {
      const lost = this.pot;
      const stake = this.initialStake || lost;
      this.pot = 0;
      this.initialStake = 0;
      this.streak = 0;
      this.lastOutcome = 'bust';
      this.history.push({ card: next, outcome: 'bust' });
      this.audio.bust();
      this.spawnSparks(28, '#fb7185');
      this.root?.classList.remove('is-bust-shake');
      void this.root?.offsetWidth;
      this.root?.classList.add('is-bust-shake');
      this.emitUI('vip:round', { gameId: this.manifest?.id || 'hilo-cards', bet: stake, payout: 0 });
      this.bannerEl.className = 'hl-banner is-bust';
      this.bannerEl.textContent = `Missed on ${next.rank}${next.suit} (-${lost.toLocaleString()} VC). Try again!`;
    }

    this.ensureShoe();
    this.renderAll(true);
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0 && this.pot === 0) {
      this.bet = payload.bet;
      this.renderBetButtons();
    }
    if (action && action !== 'deal' && action !== 'primaryAction' && action !== 'Space') return;
    // Smart Space/Deal: repeats last valid guess, or defaults to the highest-odds option.
    const odds = computeOdds(this.shoe, this.current.value);
    if (odds[this.lastGuess]?.count > 0) {
      this.makeGuess(this.lastGuess);
    } else {
      this.makeGuess(odds.higher.count >= odds.lower.count ? 'higher' : 'lower');
    }
  }

  spawnSparks(count = 28, color = '#f5d36d') {
    if (!this.fxCanvas || !this.root) return;
    const rect = this.root.getBoundingClientRect();
    this.fxCanvas.width = Math.max(1, Math.floor(rect.width));
    this.fxCanvas.height = Math.max(1, Math.floor(rect.height));
    const cx = this.fxCanvas.width * 0.5;
    const cy = this.fxCanvas.height * 0.48;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 5.2;
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 90,
        y: cy + (Math.random() - 0.5) * 60,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.6,
        life: 1,
        decay: 0.017 + Math.random() * 0.02,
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