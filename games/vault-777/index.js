/* ==========================================================================
   Lounge Vault 777 — Full 3-Reel Animated Luxury Slot Machine
   Safe DOM only · Real WebP sprites · VC-only
   ========================================================================== */

const SYMBOLS = [
  { id: '777', label: 'Triple 7', src: '/games/vault-777/assets/symbols/777.png', weight: 2, pay3: 50 },
  { id: 'wild', label: 'Wild', src: '/games/vault-777/assets/symbols/wild.png', weight: 2, pay3: 30, wild: true },
  { id: 'vault', label: 'Vault', src: '/games/vault-777/assets/symbols/vault.png', weight: 3, pay3: 25 },
  { id: 'crown', label: 'Crown', src: '/games/vault-777/assets/symbols/crown.png', weight: 4, pay3: 15 },
  { id: 'dice', label: 'Dice', src: '/games/vault-777/assets/symbols/dice.png', weight: 5, pay3: 10 },
  { id: 'cocktail', label: 'Cocktail', src: '/games/vault-777/assets/symbols/cocktail.png', weight: 6, pay3: 6 },
];

const SYMBOL_MAP = new Map(SYMBOLS.map((s) => [s.id, s]));
const WEIGHTED_POOL = SYMBOLS.flatMap((s) => Array.from({ length: s.weight }, () => s.id));
const DEFAULT_BETS = [10, 25, 50, 100, 250];
const REEL_STOP_DELAYS = [760, 1140, 1560];

/** Synthesized Web Audio sound engine for brushed-steel Lounge Vault 777 */
class VaultAudio {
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
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  tone(freq, dur, type = 'sine', vol = 0.05, delay = 0, freqEnd = null) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {}
  }
  betClick() { this.tone(1450, 0.036, 'triangle', 0.04, 0, 820); }
  spinStart() { this.tone(210, 0.14, 'sawtooth', 0.04, 0, 440); this.tone(980, 0.045, 'triangle', 0.05, 0.02, 480); }
  reelTick() { this.tone(860 + Math.random() * 240, 0.02, 'triangle', 0.022, 0, 420); }
  reelStop(i) { this.tone(128 + i * 26, 0.13, 'sine', 0.12, 0, 46); this.tone(1620 + i * 160, 0.038, 'triangle', 0.06, 0.008, 560); }
  pairWin() { this.tone(587, 0.16, 'sine', 0.05, 0); this.tone(880, 0.22, 'sine', 0.055, 0.08); }
  tripleWin() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, i % 2 ? 'sine' : 'triangle', 0.06, i * 0.08)); }
  jackpot() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.07, i * 0.075)); }
}

function pickSymbol() {
  return WEIGHTED_POOL[Math.floor(Math.random() * WEIGHTED_POOL.length)];
}

function evaluatePayline(lineIds, bet) {
  const [a, b, c] = lineIds;
  const nonWild = lineIds.filter((id) => id !== 'wild');

  // All 3 wilds
  if (nonWild.length === 0) {
    return { kind: 'jackpot', multiplier: SYMBOL_MAP.get('wild').pay3, payout: bet * 30, label: 'TRIPLE WILD MEGA WIN!' };
  }

  // All 3 match (with wild substitution)
  if (nonWild.every((id) => id === nonWild[0])) {
    const sym = SYMBOL_MAP.get(nonWild[0]);
    const mult = sym?.pay3 || 10;
    const isJackpot = sym?.id === '777' || mult >= 25;
    return {
      kind: isJackpot ? 'jackpot' : 'win',
      multiplier: mult,
      payout: bet * mult,
      label: isJackpot ? `${sym.label.toUpperCase()} JACKPOT!` : `3× ${sym.label}`,
    };
  }

  // Any 2 match (or 1 wild + any 2 different counts as a wild pair)
  if (a === b || b === c || a === c || nonWild.length < 3) {
    const payout = bet * 2;
    return { kind: 'pair', multiplier: 2, payout, label: 'Matching Pair!' };
  }

  return { kind: 'loss', multiplier: 0, payout: 0, label: 'No match — spin again' };
}

export default class Vault777Slot {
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
      spinning: false,
      autoSpin: false,
      lastWin: 0,
      spins: 0,
      wins: 0,
      paytableOpen: false,
      reels: [
        [pickSymbol(), '777', pickSymbol()],
        [pickSymbol(), 'vault', pickSymbol()],
        [pickSymbol(), '777', pickSymbol()],
      ],
    };

    this.el = {};
    this._timers = new Set();
    this._spinIntervals = [];
    this._unsubs = [];
    this.audio = new VaultAudio();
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

  _clearSpinTimers() {
    for (const iv of this._spinIntervals) window.clearInterval(iv);
    this._spinIntervals = [];
  }

  async mount(container, ctx = {}) {
    await this.unmount();
    this.destroyed = false;

    const target = container || ctx.mountEl || this.mountEl;
    if (!target) throw new Error('Missing stage container for vault-777');

    this.mountEl = target;
    this.dockEl = ctx.dockEl || this.dockEl || null;
    this.gateway = ctx.gateway || this.gateway || null;

    if (typeof ctx.balance === 'number' && Number.isFinite(ctx.balance) && ctx.balance >= 0) {
      this.state.balance = Math.floor(ctx.balance);
    }

    target.replaceChildren();

    const root = document.createElement('div');
    root.className = 'v7-root';
    root.dataset.gameId = this.manifest?.id || 'vault-777';

    // Top bar inside cabinet
    const header = document.createElement('div');
    header.className = 'v7-header';

    const brand = document.createElement('div');
    brand.className = 'v7-brand';
    const brandArt = document.createElement('img');
    brandArt.className = 'v7-brand-art';
    brandArt.src = this.manifest?.assets?.splash || '/games/vault-777/assets/splash-cover.webp';
    brandArt.alt = 'Lounge Vault 777';
    const brandText = document.createElement('div');
    brandText.className = 'v7-brand-text';
    const title = document.createElement('h2');
    title.className = 'v7-title';
    title.textContent = this.manifest?.title || 'Lounge Vault 777';
    const subtitle = document.createElement('span');
    subtitle.className = 'v7-subtitle';
    subtitle.textContent = 'Gunmetal 3-Reel Vault · Wild Substitution · VC Mode';
    brandText.append(title, subtitle);
    brand.append(brandArt, brandText);

    const headerActions = document.createElement('div');
    headerActions.className = 'v7-header-actions';

    const soundBtn = document.createElement('button');
    soundBtn.type = 'button';
    soundBtn.className = 'v7-chip-btn';
    soundBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
    soundBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.muted = !this.audio.muted;
      soundBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
    });
    this.el.soundBtn = soundBtn;

    const paytableBtn = document.createElement('button');
    paytableBtn.type = 'button';
    paytableBtn.className = 'v7-chip-btn';
    paytableBtn.textContent = 'Paytable';
    paytableBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.betClick();
      this.state.paytableOpen = !this.state.paytableOpen;
      this.el.paytable.classList.toggle('is-open', this.state.paytableOpen);
      paytableBtn.classList.toggle('is-active', this.state.paytableOpen);
    });

    const statsBadge = document.createElement('div');
    statsBadge.className = 'v7-stats-badge';
    this.el.statsBadge = statsBadge;

    headerActions.append(statsBadge, soundBtn, paytableBtn);
    header.append(brand, headerActions);

    // Cabinet frame
    const cabinet = document.createElement('div');
    cabinet.className = 'v7-cabinet';

    const megaBanner = document.createElement('img');
    megaBanner.src = '/assets/aistudio/lv/banner-megawin.webp';
    megaBanner.alt = 'Mega Win';
    megaBanner.className = 'v7-mega-banner';
    this.el.megaBanner = megaBanner;

    const paylineGuideLeft = document.createElement('span');
    paylineGuideLeft.className = 'v7-payline-arrow v7-payline-left';
    paylineGuideLeft.textContent = '▶';
    const paylineGuideRight = document.createElement('span');
    paylineGuideRight.className = 'v7-payline-arrow v7-payline-right';
    paylineGuideRight.textContent = '◀';

    const paylineBeam = document.createElement('div');
    paylineBeam.className = 'v7-payline-beam';
    this.el.paylineBeam = paylineBeam;

    const reelsWrap = document.createElement('div');
    reelsWrap.className = 'v7-reels';
    this.el.reelEls = [];
    this.el.cellImgs = [];

    for (let r = 0; r < 3; r++) {
      const reelEl = document.createElement('div');
      reelEl.className = 'v7-reel';
      const imgs = [];
      for (let row = 0; row < 3; row++) {
        const cell = document.createElement('div');
        cell.className = row === 1 ? 'v7-cell is-center' : 'v7-cell is-outer';
        const img = document.createElement('img');
        img.className = 'v7-symbol-img';
        img.draggable = false;
        cell.append(img);
        reelEl.append(cell);
        imgs.push({ cell, img });
      }
      reelsWrap.append(reelEl);
      this.el.reelEls.push(reelEl);
      this.el.cellImgs.push(imgs);
    }

    cabinet.append(megaBanner, paylineGuideLeft, paylineGuideRight, paylineBeam, reelsWrap);

    // Status bar
    const statusBar = document.createElement('div');
    statusBar.className = 'v7-status-bar';
    const statusText = document.createElement('div');
    statusText.className = 'v7-status';
    statusText.textContent = 'Ready — set your bet and spin!';
    const winTag = document.createElement('div');
    winTag.className = 'v7-win-tag';
    this.el.status = statusText;
    this.el.winTag = winTag;
    statusBar.append(statusText, winTag);

    // Controls strip
    const controls = document.createElement('div');
    controls.className = 'v7-controls';

    const betGroup = document.createElement('div');
    betGroup.className = 'v7-bet-group';
    const betLabel = document.createElement('span');
    betLabel.className = 'v7-ctrl-label';
    betLabel.textContent = 'Bet (VC)';
    const betButtonsWrap = document.createElement('div');
    betButtonsWrap.className = 'v7-bet-chips';
    this.el.betButtons = [];

    for (const amount of this.bets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'v7-chip-btn';
      btn.textContent = String(amount);
      btn.dataset.bet = String(amount);
      btn.addEventListener('click', () => this.setBet(amount));
      betButtonsWrap.append(btn);
      this.el.betButtons.push(btn);
    }
    betGroup.append(betLabel, betButtonsWrap);

    const actionGroup = document.createElement('div');
    actionGroup.className = 'v7-action-group';

    const balanceBox = document.createElement('div');
    balanceBox.className = 'v7-balance-box';
    const balLabel = document.createElement('span');
    balLabel.className = 'v7-ctrl-label';
    balLabel.textContent = 'Balance';
    const balVal = document.createElement('strong');
    balVal.className = 'v7-balance-val';
    this.el.balanceVal = balVal;
    balanceBox.append(balLabel, balVal);

    const maxBtn = document.createElement('button');
    maxBtn.type = 'button';
    maxBtn.className = 'v7-chip-btn';
    maxBtn.textContent = 'MAX';
    maxBtn.addEventListener('click', () => {
      const top = this.bets[this.bets.length - 1] || 500;
      this.setBet(top);
    });

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'v7-chip-btn';
    autoBtn.textContent = 'AUTO';
    autoBtn.addEventListener('click', () => {
      this.state.autoSpin = !this.state.autoSpin;
      autoBtn.classList.toggle('is-active', this.state.autoSpin);
      autoBtn.textContent = this.state.autoSpin ? 'STOP' : 'AUTO';
      if (this.state.autoSpin && !this.state.spinning) this.spin();
    });
    this.el.autoBtn = autoBtn;

    const refillBtn = document.createElement('button');
    refillBtn.type = 'button';
    refillBtn.className = 'v7-chip-btn v7-refill-btn';
    refillBtn.textContent = '+1,000 VC';
    refillBtn.addEventListener('click', () => {
      this.state.balance += 1000;
      this._setStatus('Added +1,000 demo VC!', 'win');
      this._syncWallet(1000);
      this._updateUI();
    });
    this.el.refillBtn = refillBtn;

    const spinBtn = document.createElement('button');
    spinBtn.type = 'button';
    spinBtn.className = 'v7-spin-btn';
    spinBtn.textContent = 'SPIN';
    spinBtn.addEventListener('click', () => this.spin());
    this.el.spinBtn = spinBtn;

    actionGroup.append(balanceBox, refillBtn, maxBtn, autoBtn, spinBtn);
    controls.append(betGroup, actionGroup);

    // Collapsible paytable
    const paytable = document.createElement('div');
    paytable.className = 'v7-paytable';
    for (const sym of SYMBOLS) {
      const item = document.createElement('div');
      item.className = 'v7-pay-item';
      const icon = document.createElement('img');
      icon.src = sym.src;
      icon.alt = sym.label;
      const meta = document.createElement('div');
      meta.className = 'v7-pay-meta';
      const name = document.createElement('strong');
      name.textContent = sym.wild ? 'Wild (Sub)' : sym.label;
      const mult = document.createElement('span');
      mult.textContent = `3× = ${sym.pay3}× bet`;
      meta.append(name, mult);
      item.append(icon, meta);
      paytable.append(item);
    }
    const pairItem = document.createElement('div');
    pairItem.className = 'v7-pay-item v7-pay-pair';
    const pairMeta = document.createElement('div');
    pairMeta.className = 'v7-pay-meta';
    const pairName = document.createElement('strong');
    pairName.textContent = 'Any Pair';
    const pairMult = document.createElement('span');
    pairMult.textContent = '2× bet';
    pairMeta.append(pairName, pairMult);
    pairItem.append(pairMeta);
    paytable.append(pairItem);
    this.el.paytable = paytable;

    root.append(header, cabinet, statusBar, controls, paytable);
    target.append(root);
    this.el.root = root;

    this._renderReels();
    this._updateUI();
    this._bindHostListeners();
  }

  _bindHostListeners() {
    if (typeof window === 'undefined') return;
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      const nextBet = typeof ev?.detail?.bet === 'number'
        ? ev.detail.bet
        : ev?.detail?.payload?.bet;
      if (typeof nextBet === 'number' && this.bets.includes(nextBet) && !this.state.spinning) {
        this.state.bet = nextBet;
        this._updateUI();
      }
      if (action === 'spin' || action === 'primaryAction') {
        this.audio.unlock();
        this.spin(ev?.detail);
      }
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:spin', 'cartridge:bet']) {
      window.addEventListener(evt, handler);
      this._unsubs.push(() => window.removeEventListener(evt, handler));
    }
    const muteHandler = (ev) => {
      if (typeof ev?.detail?.muted === 'boolean') {
        this.audio.muted = ev.detail.muted;
        if (this.el.soundBtn) this.el.soundBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
      }
    };
    window.addEventListener('bc:sound-mute', muteHandler);
    this._unsubs.push(() => window.removeEventListener('bc:sound-mute', muteHandler));

    const keyHandler = (ev) => {
      if (ev.code === 'Space' && !ev.repeat) {
        const tag = ev.target?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
        ev.preventDefault();
        this.audio.unlock();
        this.spin();
      }
    };
    window.addEventListener('keydown', keyHandler);
    this._unsubs.push(() => window.removeEventListener('keydown', keyHandler));
  }

  setBet(amount, notifyDock = true) {
    if (this.state.spinning) return;
    if (Number.isInteger(amount) && amount > 0 && this.bets.includes(amount)) {
      this.audio.unlock();
      this.audio.betClick();
      this.state.bet = amount;
      this._updateUI();
      if (notifyDock && typeof window !== 'undefined') {
        try {
          window.dispatchEvent(new CustomEvent('cartridge:bet', {
            detail: { gameId: 'vault-777', bet: amount }
          }));
        } catch {}
      }
    }
  }

  _renderReels() {
    for (let r = 0; r < 3; r++) {
      for (let row = 0; row < 3; row++) {
        const id = this.state.reels[r][row];
        const sym = SYMBOL_MAP.get(id) || SYMBOLS[0];
        const { img } = this.el.cellImgs[r][row];
        if (img.getAttribute('src') !== sym.src) {
          img.src = sym.src;
        }
        img.alt = sym.label;
      }
    }
  }

  _setStatus(text, tone = '') {
    if (!this.el.status) return;
    this.el.status.textContent = text;
    this.el.status.className = tone ? `v7-status is-${tone}` : 'v7-status';
  }

  _updateUI() {
    if (!this.el.balanceVal) return;
    this.el.balanceVal.textContent = `${this.state.balance.toLocaleString()} VC`;
    this.el.statsBadge.textContent = `${this.state.wins}/${this.state.spins} Wins`;
    this.el.refillBtn.classList.toggle('is-needed', this.state.balance < this.state.bet);
    this.el.spinBtn.disabled = this.state.spinning;
    this.el.spinBtn.textContent = this.state.spinning ? 'SPINNING…' : `SPIN · ${this.state.bet}`;
    for (const btn of this.el.betButtons) {
      btn.classList.toggle('is-active', Number(btn.dataset.bet) === this.state.bet);
      btn.disabled = this.state.spinning;
    }
    this.el.winTag.textContent = this.state.lastWin > 0 ? `+${this.state.lastWin.toLocaleString()} VC` : '';
    this.el.winTag.classList.toggle('is-visible', this.state.lastWin > 0);
  }

  _syncWallet(deltaVC) {
    this.gateway?.emitUI?.('wallet:sync', {
      balance: this.state.balance,
      deltaVC,
      roundId: Date.now(),
    });
  }

  spin(payload = {}) {
    if (this.destroyed || this.state.spinning) return;

    if (Number.isInteger(payload?.bet) && payload.bet > 0) {
      this.state.bet = payload.bet;
    }

    if (this.state.balance < this.state.bet) {
      this.state.autoSpin = false;
      if (this.el.autoBtn) {
        this.el.autoBtn.classList.remove('is-active');
        this.el.autoBtn.textContent = 'AUTO';
      }
      this._setStatus('Low VC balance — click +1,000 VC to refill!', 'warn');
      this._updateUI();
      return;
    }

    const bet = this.state.bet;
    this.state.balance -= bet;
    this.state.lastWin = 0;
    this.state.spinning = true;
    this.state.spins += 1;

    this.el.megaBanner.classList.remove('is-visible');
    this.el.paylineBeam.classList.remove('is-win', 'is-jackpot');
    for (let r = 0; r < 3; r++) {
      this.el.cellImgs[r][1].cell.classList.remove('is-win');
      this.el.reelEls[r].classList.remove('is-stopping');
      this.el.reelEls[r].classList.add('is-spinning');
    }

    this.audio.unlock();
    this.audio.spinStart();
    this._setStatus('Spinning vault reels…');
    this._updateUI();
    this._syncWallet(-bet);

    const finals = [
      [pickSymbol(), pickSymbol(), pickSymbol()],
      [pickSymbol(), pickSymbol(), pickSymbol()],
      [pickSymbol(), pickSymbol(), pickSymbol()],
    ];

    this._clearSpinTimers();

    for (let r = 0; r < 3; r++) {
      const iv = window.setInterval(() => {
        if (this.destroyed) return;
        this.state.reels[r] = [pickSymbol(), pickSymbol(), pickSymbol()];
        for (let row = 0; row < 3; row++) {
          const sym = SYMBOL_MAP.get(this.state.reels[r][row]) || SYMBOLS[0];
          this.el.cellImgs[r][row].img.src = sym.src;
        }
        if (r === 2) this.audio.reelTick();
      }, 65);
      this._spinIntervals.push(iv);

      this._setTimer(() => {
        window.clearInterval(iv);
        this.state.reels[r] = finals[r];
        this._renderReels();
        this.audio.reelStop(r);
        this.el.reelEls[r].classList.remove('is-spinning');
        this.el.reelEls[r].classList.add('is-stopping');
        if (r === 2) {
          this._finishSpin(bet, finals.map((col) => col[1]));
        }
      }, REEL_STOP_DELAYS[r]);
    }
  }

  _finishSpin(bet, centerLine) {
    this.state.spinning = false;
    const outcome = evaluatePayline(centerLine, bet);

    if (outcome.payout > 0) {
      this.state.balance += outcome.payout;
      this.state.lastWin = outcome.payout;
      this.state.wins += 1;
      for (let r = 0; r < 3; r++) {
        this.el.cellImgs[r][1].cell.classList.add('is-win');
      }
      this.el.paylineBeam.classList.add(outcome.kind === 'jackpot' ? 'is-jackpot' : 'is-win');
      if (outcome.kind === 'jackpot') {
        this.el.megaBanner.classList.add('is-visible');
        this.audio.jackpot();
      } else if (outcome.kind === 'win') {
        this.audio.tripleWin();
      } else {
        this.audio.pairWin();
      }
      this._setStatus(`${outcome.label} (+${outcome.payout.toLocaleString()} VC)`, outcome.kind === 'jackpot' ? 'jackpot' : 'win');
      this._syncWallet(outcome.payout);
    } else {
      this._setStatus(outcome.label);
    }

    this.gateway?.emitUI?.('vip:round', {
      gameId: 'vault-777',
      bet,
      payout: outcome.payout,
    });

    this._updateUI();

    if (this.state.autoSpin && !this.destroyed) {
      this._setTimer(() => {
        if (this.state.autoSpin && !this.state.spinning) this.spin();
      }, outcome.kind === 'jackpot' ? 1400 : 850);
    }
  }

  onAction(action, payload = {}) {
    if (this.destroyed) return { ok: false, code: 'DESTROYED' };
    if (action === 'bet') {
      const nextBet = payload?.payload?.bet ?? payload?.bet;
      if (Number.isInteger(nextBet) && this.bets.includes(nextBet)) {
        this.setBet(nextBet, false);
      }
      return { ok: true };
    }
    if (action === 'spin' || action === 'primary' || action === 'primaryAction') {
      this.spin(payload?.payload || payload);
      return { ok: true };
    }
    return { ok: false, code: 'UNSUPPORTED_ACTION', action };
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      return this.onAction(payload?.action || 'spin', payload?.payload || {});
    }
    if (name === 'wallet:sync' && typeof payload?.balance === 'number') {
      this.state.balance = Math.floor(payload.balance);
      this._updateUI();
    }
    return undefined;
  }

  async unmount() {
    this.destroy();
  }

  destroy() {
    this.destroyed = true;
    this.state.autoSpin = false;
    this._clearSpinTimers();
    for (const id of this._timers) window.clearTimeout(id);
    this._timers.clear();
    for (const off of this._unsubs) off();
    this._unsubs = [];
    if (this.mountEl) this.mountEl.replaceChildren();
    this.el = {};
  }
}
