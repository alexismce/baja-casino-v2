const SVG_NS = 'http://www.w3.org/2000/svg';
const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];
const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const BET_OPTIONS = [
  { key: 'red', label: 'Red (1:1)', mult: 2, cls: 'rl-bet--red' },
  { key: 'black', label: 'Black (1:1)', mult: 2, cls: 'rl-bet--black' },
  { key: 'even', label: 'Even (1:1)', mult: 2, cls: '' },
  { key: 'odd', label: 'Odd (1:1)', mult: 2, cls: '' },
  { key: 'low', label: '1–18 (1:1)', mult: 2, cls: '' },
  { key: 'high', label: '19–36 (1:1)', mult: 2, cls: '' },
  { key: 'dozen1', label: '1st 12 (2:1)', mult: 3, cls: '' },
  { key: 'dozen2', label: '2nd 12 (2:1)', mult: 3, cls: '' },
  { key: 'dozen3', label: '3rd 12 (2:1)', mult: 3, cls: 'rl-bet--wide' },
  { key: 'zero', label: 'Green 0 (35:1)', mult: 36, cls: 'rl-bet--green rl-bet--wide' }
];
const CHIP_VALUES = [10, 25, 50, 100, 250];

function pocketColor(n) {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

function pocketHex(n) {
  if (n === 0) return '#059669';
  return RED_NUMBERS.has(n) ? '#b91c1c' : '#111827';
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function buildWheelSvg() {
  const svg = svgEl('svg', { viewBox: '-160 -160 320 320', class: 'rl-wheel-svg', 'aria-hidden': 'true' });
  const outer = svgEl('circle', { r: 156, fill: '#2a1810', stroke: '#d4a648', 'stroke-width': 4 });
  svg.append(outer);

  const count = WHEEL_ORDER.length;
  const stepRad = (Math.PI * 2) / count;
  const rOuter = 146;
  const rInner = 86;

  WHEEL_ORDER.forEach((num, idx) => {
    const startAngle = -Math.PI / 2 - stepRad / 2 + idx * stepRad;
    const endAngle = startAngle + stepRad;
    const x1 = Math.cos(startAngle) * rOuter;
    const y1 = Math.sin(startAngle) * rOuter;
    const x2 = Math.cos(endAngle) * rOuter;
    const y2 = Math.sin(endAngle) * rOuter;
    const x3 = Math.cos(endAngle) * rInner;
    const y3 = Math.sin(endAngle) * rInner;
    const x4 = Math.cos(startAngle) * rInner;
    const y4 = Math.sin(startAngle) * rInner;

    const d = [
      `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
      `A ${rOuter} ${rOuter} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
      `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
      `A ${rInner} ${rInner} 0 0 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
      'Z'
    ].join(' ');

    const slice = svgEl('path', {
      d,
      fill: pocketHex(num),
      stroke: '#d4a648',
      'stroke-width': 1
    });
    svg.append(slice);

    const midDeg = idx * (360 / count);
    const labelGroup = svgEl('g', { transform: `rotate(${midDeg.toFixed(2)})` });
    const text = svgEl('text', {
      x: 0,
      y: -120,
      fill: '#f8fafc',
      'font-size': 10.5,
      'font-weight': 800,
      'text-anchor': 'middle',
      'dominant-baseline': 'central'
    });
    text.textContent = String(num);
    labelGroup.append(text);
    svg.append(labelGroup);
  });

  svg.append(svgEl('circle', { r: rInner, fill: '#1f120b', stroke: '#e5b856', 'stroke-width': 3 }));
  svg.append(svgEl('circle', { r: 62, fill: '#2c1910', stroke: 'rgba(229,184,86,0.45)', 'stroke-width': 2 }));
  return svg;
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
    this.wheelDeg = 0;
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

    const layout = document.createElement('div');
    layout.className = 'rl-layout';

    const wheelCol = document.createElement('div');
    wheelCol.className = 'rl-wheel-col';
    const frame = document.createElement('div');
    frame.className = 'rl-wheel-frame';
    const pointer = document.createElement('div');
    pointer.className = 'rl-pointer';
    this.wheelSvg = buildWheelSvg();
    this.pocketEl = document.createElement('div');
    this.pocketEl.className = 'rl-center-badge bc-pocket--green';
    this.pocketEl.textContent = '0';
    frame.append(pointer, this.wheelSvg, this.pocketEl);

    const histLabel = document.createElement('div');
    histLabel.className = 'rl-section-label';
    histLabel.textContent = 'Recent Spins';
    this.historyEl = document.createElement('div');
    this.historyEl.className = 'bc-road';
    wheelCol.append(frame, histLabel, this.historyEl);

    const panel = document.createElement('div');
    panel.className = 'rl-panel';

    const zoneWrap = document.createElement('div');
    const zoneLabel = document.createElement('div');
    zoneLabel.className = 'rl-section-label';
    zoneLabel.textContent = 'Bet Zone';
    const betBar = document.createElement('div');
    betBar.className = 'bc-picks';
    this.betButtons = {};
    for (const opt of BET_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bc-btn ${opt.cls}`.trim();
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        if (this.spinning) return;
        this.betType = opt.key;
        this.syncButtons();
      });
      this.betButtons[opt.key] = btn;
      betBar.append(btn);
    }
    zoneWrap.append(zoneLabel, betBar);

    const chipWrap = document.createElement('div');
    const chipLabel = document.createElement('div');
    chipLabel.className = 'rl-section-label';
    chipLabel.textContent = 'Wager (VC)';
    const chipRow = document.createElement('div');
    chipRow.className = 'rl-chips';
    this.chipButtons = {};
    for (const amt of CHIP_VALUES) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'bc-btn';
      chip.textContent = `${amt} VC`;
      chip.addEventListener('click', () => {
        if (this.spinning) return;
        this.bet = amt;
        this.syncChips();
      });
      this.chipButtons[amt] = chip;
      chipRow.append(chip);
    }
    chipWrap.append(chipLabel, chipRow);

    this.spinBtn = document.createElement('button');
    this.spinBtn.type = 'button';
    this.spinBtn.className = 'bc-btn bc-btn--primary';
    this.spinBtn.textContent = 'SPIN WHEEL';
    this.spinBtn.addEventListener('click', () => this.onAction('spin'));

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Choose a bet zone, pick a chip wager, and press SPIN WHEEL.';

    panel.append(zoneWrap, chipWrap, this.spinBtn, this.statusEl);
    layout.append(wheelCol, panel);

    root.append(top, layout);
    this.stage.replaceChildren(root);
    this.root = root;

    this.syncButtons();
    this.syncChips();
    this.renderBalance();
    this.bindHostListeners();
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      if (action === 'spin' || action === 'primaryAction') this.onAction('spin');
      if (typeof ev?.detail?.bet === 'number' && ev.detail.bet > 0) {
        this.bet = ev.detail.bet;
        this.syncChips();
      }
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

  syncChips() {
    for (const [k, btn] of Object.entries(this.chipButtons || {})) {
      btn.dataset.active = String(Number(k) === this.bet);
    }
  }

  renderBalance() {
    if (this.balanceEl) this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
  }

  isWin(n) {
    if (this.betType === 'zero') return n === 0;
    if (n === 0) return false;
    switch (this.betType) {
      case 'red': return pocketColor(n) === 'red';
      case 'black': return pocketColor(n) === 'black';
      case 'even': return n % 2 === 0;
      case 'odd': return n % 2 === 1;
      case 'low': return n >= 1 && n <= 18;
      case 'high': return n >= 19 && n <= 36;
      case 'dozen1': return n >= 1 && n <= 12;
      case 'dozen2': return n >= 13 && n <= 24;
      case 'dozen3': return n >= 25 && n <= 36;
      default: return false;
    }
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && payload.bet > 0) {
      this.bet = payload.bet;
      this.syncChips();
    }
    if (this.spinning) return;
    if (action && action !== 'spin' && action !== 'primaryAction' && action !== 'Space') return;

    if (this.balance <= 0) this.balance = 1000;
    const stake = Math.min(this.bet, this.balance);
    this.balance -= stake;
    this.renderBalance();

    this.spinning = true;
    this.spinBtn.disabled = true;
    this.pocketEl.classList.remove('is-win');
    this.statusEl.textContent = `Spinning for ${stake} VC on ${this.betType.toUpperCase()}…`;

    const targetIdx = Math.floor(Math.random() * WHEEL_ORDER.length);
    const sliceDeg = 360 / WHEEL_ORDER.length;
    const desiredMod = (360 - targetIdx * sliceDeg) % 360;
    const currentMod = ((this.wheelDeg % 360) + 360) % 360;
    const delta = (desiredMod - currentMod + 360) % 360;
    this.wheelDeg += 360 * 5 + delta;
    if (this.wheelSvg) this.wheelSvg.style.transform = `rotate(${this.wheelDeg.toFixed(2)}deg)`;

    let previewStep = 0;
    const previewTick = () => {
      if (!this.spinning) return;
      const previewNum = WHEEL_ORDER[(previewStep * 5 + targetIdx) % WHEEL_ORDER.length];
      this.pocketEl.className = `rl-center-badge bc-pocket--${pocketColor(previewNum)}`;
      this.pocketEl.textContent = String(previewNum);
      previewStep += 1;
      if (previewStep < 22) {
        this.timer = setTimeout(previewTick, 80 + previewStep * 8);
      }
    };
    previewTick();

    this.settleTimer = setTimeout(() => {
      const finalNum = WHEEL_ORDER[targetIdx];
      const won = this.isWin(finalNum);
      const opt = BET_OPTIONS.find((b) => b.key === this.betType);
      const mult = opt ? opt.mult : 2;
      const payout = won ? stake * mult : 0;
      this.balance += payout;
      this.spinning = false;
      this.spinBtn.disabled = false;

      this.pocketEl.className = `rl-center-badge bc-pocket--${pocketColor(finalNum)}${won ? ' is-win' : ''}`;
      this.pocketEl.textContent = String(finalNum);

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
        ? `Pocket ${finalNum} (${pocketColor(finalNum)}) — Won +${payout - stake} VC!`
        : `Pocket ${finalNum} (${pocketColor(finalNum)}) — No hit (-${stake} VC).`;
    }, 3850);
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
    clearTimeout(this.settleTimer);
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}