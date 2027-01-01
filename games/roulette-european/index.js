const SVG_NS = 'http://www.w3.org/2000/svg';
const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];
const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const CHIP_VALUES = [10, 25, 50, 100, 250, 500];

function pocketColor(n) {
  if (n === 0) return 'green';
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

function pocketHex(n) {
  if (n === 0) return '#059669';
  return RED_NUMBERS.has(n) ? '#b91c1c' : '#111827';
}

function chipColorClass(amount) {
  if (amount >= 250) return 'is-purple';
  if (amount >= 100) return 'is-red';
  if (amount >= 50) return 'is-blue';
  if (amount >= 25) return 'is-green';
  return '';
}

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function buildWheelSvg() {
  const svg = svgEl('svg', { viewBox: '-220 -220 440 440', class: 'rl-wheel-svg', 'aria-hidden': 'true' });

  // Brass track & 8 diamond deflectors
  svg.append(svgEl('circle', { r: 214, fill: '#2c180e', stroke: '#d4a648', 'stroke-width': 6 }));
  svg.append(svgEl('circle', { r: 196, fill: '#1a0e08', stroke: 'rgba(253,230,138,0.45)', 'stroke-width': 2 }));
  for (let i = 0; i < 8; i += 1) {
    const g = svgEl('g', { transform: `rotate(${i * 45})` });
    g.append(svgEl('polygon', { points: '0,-206 5,-198 0,-190 -5,-198', fill: '#f3d796', stroke: '#78350f', 'stroke-width': 0.8 }));
    svg.append(g);
  }

  // 37 accurate European pockets
  const count = WHEEL_ORDER.length;
  const stepRad = (Math.PI * 2) / count;
  const rOuter = 186;
  const rInner = 114;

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

    svg.append(svgEl('path', { d, fill: pocketHex(num), stroke: '#e5b856', 'stroke-width': 1.25 }));

    const midDeg = idx * (360 / count);
    const labelGroup = svgEl('g', { transform: `rotate(${midDeg.toFixed(2)})` });
    const text = svgEl('text', {
      x: 0,
      y: -162,
      fill: '#f8fafc',
      'font-size': 13,
      'font-weight': 800,
      'text-anchor': 'middle',
      'dominant-baseline': 'central'
    });
    text.textContent = String(num);
    labelGroup.append(text);
    // Brass pocket divider peg
    labelGroup.append(svgEl('circle', { cx: 0, cy: -132, r: 2.2, fill: '#f3d796' }));
    svg.append(labelGroup);
  });

  // Inner brass rotor cone & spinning cross turret
  svg.append(svgEl('circle', { r: rInner, fill: '#22120a', stroke: '#f0c96e', 'stroke-width': 4 }));
  svg.append(svgEl('circle', { r: 92, fill: '#2e1a10', stroke: 'rgba(240,201,110,0.45)', 'stroke-width': 2 }));
  for (let i = 0; i < 4; i += 1) {
    const arm = svgEl('g', { transform: `rotate(${i * 90})` });
    arm.append(svgEl('rect', { x: -4, y: -86, width: 8, height: 172, rx: 4, fill: '#d4a648' }));
    arm.append(svgEl('circle', { cx: 0, cy: -84, r: 7, fill: '#fef3c7', stroke: '#92400e', 'stroke-width': 1.5 }));
    svg.append(arm);
  }
  svg.append(svgEl('circle', { r: 58, fill: '#1a0e08', stroke: '#e5b856', 'stroke-width': 3 }));
  return svg;
}

/** Synthesized Web Audio sound engine for rolling ivory ball, brass clacks, drop thunk, chips & fanfare */
class RouletteAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
        const len = Math.floor(this.ctx.sampleRate * 0.4);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      } catch {
        return;
      }
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  chipClick() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1950, t);
      osc.frequency.exponentialRampToValueAtTime(860, t + 0.032);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.05);
    } catch {}
  }

  ballLaunch() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2200, t);
        filter.frequency.exponentialRampToValueAtTime(900, t + 0.35);
        filter.Q.value = 3;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.11, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(t);
        src.stop(t + 0.4);
      }
      this.ballTick(1.0);
    } catch {}
  }

  /** Ivory ball clicking along the wooden/brass track; intensity 0..1 */
  ballTick(intensity = 0.7) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const vol = Math.max(0.015, Math.min(0.1, intensity * 0.095));
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const pitch = 2400 + Math.random() * 900;
      osc.frequency.setValueAtTime(pitch, t);
      osc.frequency.exponentialRampToValueAtTime(950 + Math.random() * 250, t + 0.018);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.03);
    } catch {}
  }

  /** Metallic rattle when ball strikes brass deflector or bounces over pocket dividers */
  deflectorClack(intensity = 0.8) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1400 + Math.random() * 500, t);
      osc.frequency.exponentialRampToValueAtTime(340, t + 0.04);
      gain.gain.setValueAtTime(0.085 * intensity, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.06);
    } catch {}
  }

  pocketDrop() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(290, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.14);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    } catch {}
  }

  winFanfare(big = false) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const notes = big ? [523, 659, 784, 1047, 1319] : [523, 659, 784];
    notes.forEach((freq, i) => {
      try {
        const t = this.ctx.currentTime + i * 0.09;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.075, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.4);
      } catch {}
    });
  }
}

function evalBetPayout(key, amount, winningNum) {
  if (key.startsWith('n:')) {
    const target = Number(key.slice(2));
    return target === winningNum ? amount * 36 : 0;
  }
  if (winningNum === 0) return 0;
  switch (key) {
    case 'red': return pocketColor(winningNum) === 'red' ? amount * 2 : 0;
    case 'black': return pocketColor(winningNum) === 'black' ? amount * 2 : 0;
    case 'even': return winningNum % 2 === 0 ? amount * 2 : 0;
    case 'odd': return winningNum % 2 === 1 ? amount * 2 : 0;
    case 'low': return winningNum >= 1 && winningNum <= 18 ? amount * 2 : 0;
    case 'high': return winningNum >= 19 && winningNum <= 36 ? amount * 2 : 0;
    case 'dozen1': return winningNum >= 1 && winningNum <= 12 ? amount * 3 : 0;
    case 'dozen2': return winningNum >= 13 && winningNum <= 24 ? amount * 3 : 0;
    case 'dozen3': return winningNum >= 25 && winningNum <= 36 ? amount * 3 : 0;
    case 'col1': return winningNum % 3 === 1 ? amount * 3 : 0;
    case 'col2': return winningNum % 3 === 2 ? amount * 3 : 0;
    case 'col3': return winningNum % 3 === 0 ? amount * 3 : 0;
    default: return 0;
  }
}

export default class Cartridge {
  constructor(manifest) {
    this.manifest = manifest || {};
    this.availableChips = Array.isArray(this.manifest?.economy?.availableBets)
      ? this.manifest.economy.availableBets
      : CHIP_VALUES;
    this.chipValue = this.availableChips.includes(this.manifest?.economy?.defaultBet)
      ? this.manifest.economy.defaultBet
      : 10;
    this.balance = 1000;
    this.gateway = null;
    this.spinning = false;
    this.inspectingWheel = false;
    this.bets = new Map();       // betKey -> total VC placed on that spot
    this.betHistory = [];        // undo stack of { key, amount }
    this.lastBets = new Map();   // for Rebet
    this.history = [];           // recent winning numbers
    this.wheelAngleDeg = 0;      // live SVG rotation angle (deg)
    this.ballAngleRad = -Math.PI / 2;
    this.ballRadiusFrac = 0.82;
    this.ballTrail = [];
    this.settledPocketIdx = null;
    this.idleRaf = 0;
    this.spinRaf = 0;
    this.lastFrameTime = 0;
    this.cellEls = new Map();    // betKey -> button element
    this.audio = new RouletteAudio();
    this.stage = null;
    this.root = null;
    this.unsubs = [];
  }

  emitUI(eventName, payload) {
    if (typeof this.gateway?.emitUI === 'function') this.gateway.emitUI(eventName, payload);
    else if (typeof this.gateway?.emit === 'function') this.gateway.emit(eventName, payload);
    else if (typeof window !== 'undefined' && window.eventBus?.emit) window.eventBus.emit(eventName, payload);
  }

  totalStaked() {
    let sum = 0;
    for (const v of this.bets.values()) sum += v;
    return sum;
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

    // === GIANT 4D PERSPECTIVE WHEEL BACKGROUND ===
    const bgStage = document.createElement('div');
    bgStage.className = 'rl-bg-stage';
    const ambientGlow = document.createElement('div');
    ambientGlow.className = 'rl-ambient-glow';

    const wheel4d = document.createElement('div');
    wheel4d.className = 'rl-wheel-4d';
    const bowlRim = document.createElement('div');
    bowlRim.className = 'rl-bowl-rim';
    this.wheelSvg = buildWheelSvg();
    const specular = document.createElement('div');
    specular.className = 'rl-specular';
    this.ballCanvas = document.createElement('canvas');
    this.ballCanvas.className = 'rl-ball-canvas';
    this.ballCanvas.width = 760;
    this.ballCanvas.height = 760;
    const pointer = document.createElement('div');
    pointer.className = 'rl-pointer';
    this.pocketEl = document.createElement('div');
    this.pocketEl.className = 'rl-center-hub bc-pocket--green';
    this.pocketEl.textContent = '0';

    wheel4d.append(bowlRim, this.wheelSvg, specular, this.ballCanvas, pointer, this.pocketEl);
    bgStage.append(ambientGlow, wheel4d);

    // Floating winner banner
    this.resultBannerEl = document.createElement('div');
    this.resultBannerEl.className = 'rl-result-banner';
    this.resultBannerEl.hidden = true;

    // === TOP BAR ===
    const topbar = document.createElement('div');
    topbar.className = 'rl-topbar';
    const titleGroup = document.createElement('div');
    titleGroup.className = 'rl-title-group';
    const titleWrap = document.createElement('div');
    const title = document.createElement('h2');
    title.textContent = 'European Roulette';
    const subtitle = document.createElement('span');
    subtitle.className = 'rl-subtitle';
    subtitle.textContent = '4D Perspective Wheel · Live Ball Physics';
    titleWrap.append(title, subtitle);
    titleGroup.append(titleWrap);

    this.historyEl = document.createElement('div');
    this.historyEl.className = 'bc-road';

    const topRight = document.createElement('div');
    topRight.className = 'rl-top-right';
    this.betTotalEl = document.createElement('span');
    this.betTotalEl.className = 'bc-pill rl-pill--muted';
    this.balanceEl = document.createElement('span');
    this.balanceEl.className = 'bc-pill';
    this.soundBtn = document.createElement('button');
    this.soundBtn.type = 'button';
    this.soundBtn.className = 'bc-btn';
    this.soundBtn.textContent = 'Sound On';
    this.soundBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.muted = !this.audio.muted;
      this.soundBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
    });
    this.viewBtn = document.createElement('button');
    this.viewBtn.type = 'button';
    this.viewBtn.className = 'bc-btn';
    this.viewBtn.textContent = 'View Wheel';
    this.viewBtn.addEventListener('click', () => {
      this.inspectingWheel = !this.inspectingWheel;
      this.root?.classList.toggle('is-inspecting', this.inspectingWheel);
      this.viewBtn.dataset.active = String(this.inspectingWheel);
      this.viewBtn.textContent = this.inspectingWheel ? 'Show Bets' : 'View Wheel';
    });
    topRight.append(this.betTotalEl, this.balanceEl, this.viewBtn, this.soundBtn);
    topbar.append(titleGroup, this.historyEl, topRight);

    // === TRANSLUCENT 2D EUROPEAN BETTING FELT ===
    const tableWrap = document.createElement('div');
    tableWrap.className = 'rl-table-wrap';
    this.cellEls.clear();

    const feltGrid = document.createElement('div');
    feltGrid.className = 'rl-felt-grid';

    // Zero cell spans all 3 rows
    const zeroBtn = this.createBetCell('n:0', '0', 'rl-cell rl-cell--green');
    feltGrid.append(zeroBtn);

    // Standard 3x12 layout: top row 3,6,9..36; mid row 2,5,8..35; bottom row 1,4,7..34
    const rowBases = [3, 2, 1];
    rowBases.forEach((base, rowIdx) => {
      for (let col = 0; col < 12; col += 1) {
        const n = base + col * 3;
        const colorCls = pocketColor(n) === 'red' ? 'rl-cell--red' : 'rl-cell--black';
        feltGrid.append(this.createBetCell(`n:${n}`, String(n), `rl-cell ${colorCls}`));
      }
      const colKey = rowIdx === 0 ? 'col3' : rowIdx === 1 ? 'col2' : 'col1';
      feltGrid.append(this.createBetCell(colKey, '2:1', 'rl-cell rl-cell--col'));
    });

    const dozensRow = document.createElement('div');
    dozensRow.className = 'rl-dozens-row';
    dozensRow.append(this.makeSpacer());
    dozensRow.append(this.createBetCell('dozen1', '1st 12 (2:1)', 'rl-cell rl-cell--outside'));
    dozensRow.append(this.createBetCell('dozen2', '2nd 12 (2:1)', 'rl-cell rl-cell--outside'));
    dozensRow.append(this.createBetCell('dozen3', '3rd 12 (2:1)', 'rl-cell rl-cell--outside'));
    dozensRow.append(this.makeSpacer());

    const outsideRow = document.createElement('div');
    outsideRow.className = 'rl-outside-row';
    outsideRow.append(this.makeSpacer());
    outsideRow.append(this.createBetCell('low', '1–18', 'rl-cell rl-cell--outside'));
    outsideRow.append(this.createBetCell('even', 'EVEN', 'rl-cell rl-cell--outside'));
    outsideRow.append(this.createBetCell('red', 'RED', 'rl-cell rl-cell--outside rl-cell--red'));
    outsideRow.append(this.createBetCell('black', 'BLACK', 'rl-cell rl-cell--outside rl-cell--black'));
    outsideRow.append(this.createBetCell('odd', 'ODD', 'rl-cell rl-cell--outside'));
    outsideRow.append(this.createBetCell('high', '19–36', 'rl-cell rl-cell--outside'));
    outsideRow.append(this.makeSpacer());

    tableWrap.append(feltGrid, dozensRow, outsideRow);

    // === BOTTOM CHIP TRAY & FUN CONTROLS ===
    const dock = document.createElement('div');
    dock.className = 'rl-dock';

    const chipTray = document.createElement('div');
    chipTray.className = 'rl-chip-tray';
    this.chipButtons = {};
    for (const val of this.availableChips) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'rl-chip-btn';
      chip.dataset.chip = String(val);
      chip.textContent = String(val);
      chip.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.chipClick();
        this.syncChipValue(val, true);
      });
      this.chipButtons[val] = chip;
      chipTray.append(chip);
    }

    const tools = document.createElement('div');
    tools.className = 'rl-tools';
    const mkTool = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bc-btn';
      b.textContent = label;
      b.addEventListener('click', () => {
        this.audio.unlock();
        fn();
      });
      return b;
    };
    tools.append(
      mkTool('Lucky 7s', () => this.applyPreset([['n:7', 1], ['n:17', 1], ['n:27', 1], ['red', 1]])),
      mkTool('Voisins', () => this.applyPreset([['n:0', 1], ['n:22', 1], ['n:25', 1], ['n:29', 1], ['n:32', 1]])),
      mkTool('Undo', () => this.undoBet()),
      mkTool('Double 2×', () => this.doubleBets()),
      mkTool('Rebet', () => this.rebet()),
      mkTool('Clear', () => this.clearBets())
    );

    this.spinBtn = document.createElement('button');
    this.spinBtn.type = 'button';
    this.spinBtn.className = 'bc-btn bc-btn--primary';
    this.spinBtn.textContent = 'SPIN WHEEL';
    this.spinBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.onAction('spin');
    });

    dock.append(chipTray, tools, this.spinBtn);

    this.statusEl = document.createElement('p');
    this.statusEl.className = 'game-status';
    this.statusEl.textContent = 'Place chips anywhere on the 2D felt (or tap Lucky 7s / Voisins), then press SPIN WHEEL!';

    root.append(bgStage, this.resultBannerEl, topbar, tableWrap, this.statusEl, dock);
    this.stage.replaceChildren(root);
    this.root = root;

    this.syncChipValue(this.chipValue, false);
    this.renderBalance();
    this.drawBallFrame();
    this.bindHostListeners();
    this.startIdleLoop();
  }

  makeSpacer() {
    const s = document.createElement('div');
    s.className = 'rl-spacer';
    return s;
  }

  createBetCell(key, label, className) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.dataset.betKey = key;
    const text = document.createElement('span');
    text.textContent = label;
    btn.append(text);
    btn.addEventListener('click', () => {
      this.audio.unlock();
      this.placeBet(key, this.chipValue);
    });
    this.cellEls.set(key, btn);
    return btn;
  }

  placeBet(key, amount, silent = false) {
    if (this.spinning) return false;
    const amt = Math.floor(Number(amount));
    if (!Number.isFinite(amt) || amt <= 0) return false;
    if (this.balance <= 0) this.balance = 1000;
    if (this.totalStaked() + amt > this.balance) {
      this.statusEl.textContent = 'Not enough VC left for that chip — press Spin or lower chip size.';
      return false;
    }
    this.clearWinners();
    this.bets.set(key, (this.bets.get(key) || 0) + amt);
    this.betHistory.push({ key, amount: amt });
    this.renderBetChips();
    this.renderBalance();
    if (!silent) this.audio.chipClick();
    return true;
  }

  applyPreset(pairs) {
    if (this.spinning) return;
    this.clearBets(true);
    let placed = 0;
    for (const [key, mult] of pairs) {
      if (this.placeBet(key, this.chipValue * mult, true)) placed += 1;
    }
    if (placed > 0) {
      this.audio.chipClick();
      this.statusEl.textContent = `Placed ${placed} chips (${this.totalStaked()} VC total). Ready to spin!`;
    }
  }

  undoBet() {
    if (this.spinning || this.betHistory.length === 0) return;
    const last = this.betHistory.pop();
    const cur = (this.bets.get(last.key) || 0) - last.amount;
    if (cur <= 0) this.bets.delete(last.key);
    else this.bets.set(last.key, cur);
    this.audio.chipClick();
    this.renderBetChips();
    this.renderBalance();
  }

  doubleBets() {
    if (this.spinning || this.bets.size === 0) return;
    const needed = this.totalStaked();
    if (needed * 2 > this.balance) {
      this.statusEl.textContent = 'Not enough VC to double current bets.';
      return;
    }
    for (const [k, v] of this.bets.entries()) {
      this.bets.set(k, v * 2);
      this.betHistory.push({ key: k, amount: v });
    }
    this.audio.chipClick();
    this.renderBetChips();
    this.renderBalance();
  }

  rebet() {
    if (this.spinning || this.lastBets.size === 0) return;
    let needed = 0;
    for (const v of this.lastBets.values()) needed += v;
    if (this.balance <= 0) this.balance = 1000;
    if (needed > this.balance) {
      this.statusEl.textContent = `Need ${needed.toLocaleString()} VC to repeat last bet — lower chips or place a new bet.`;
      return;
    }
    this.clearBets(true);
    for (const [k, v] of this.lastBets.entries()) {
      this.placeBet(k, v, true);
    }
    this.audio.chipClick();
    this.statusEl.textContent = `Rebet placed (${this.totalStaked().toLocaleString()} VC total).`;
  }

  clearBets(silent = false) {
    if (this.spinning) return;
    this.bets.clear();
    this.betHistory = [];
    this.clearWinners();
    this.renderBetChips();
    this.renderBalance();
    if (!silent) this.statusEl.textContent = 'Bets cleared — drop chips on the felt.';
  }

  clearWinners() {
    for (const el of this.cellEls.values()) el.classList.remove('is-winner');
    if (this.resultBannerEl) this.resultBannerEl.hidden = true;
  }

  renderBetChips() {
    for (const [key, btn] of this.cellEls.entries()) {
      const existing = btn.querySelector('.rl-placed-chip');
      const total = this.bets.get(key) || 0;
      if (total <= 0) {
        existing?.remove();
        continue;
      }
      const badge = existing || document.createElement('span');
      badge.className = `rl-placed-chip ${chipColorClass(total)}`.trim();
      badge.textContent = total >= 1000 ? `${(total / 1000).toFixed(1)}k` : String(total);
      if (!existing) btn.append(badge);
    }
  }

  syncChipValue(val, notifyDock = false) {
    this.chipValue = val;
    for (const [k, btn] of Object.entries(this.chipButtons || {})) {
      btn.dataset.active = String(Number(k) === val);
    }
    if (notifyDock) {
      try {
        window.dispatchEvent(new CustomEvent('cartridge:bet', {
          detail: { gameId: this.manifest?.id || 'roulette-european', bet: val }
        }));
      } catch {}
    }
  }

  renderBalance() {
    const staked = this.totalStaked();
    if (this.balanceEl) this.balanceEl.textContent = `${this.balance.toLocaleString()} VC (Demo)`;
    if (this.betTotalEl) this.betTotalEl.textContent = `Total Bet: ${staked.toLocaleString()} VC`;
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      const nextBet = typeof ev?.detail?.bet === 'number'
        ? ev.detail.bet
        : ev?.detail?.payload?.bet;
      if (typeof nextBet === 'number' && this.availableChips.includes(nextBet)) {
        this.syncChipValue(nextBet, false);
      }
      if (action === 'spin' || action === 'primaryAction') this.onAction('spin');
    };
    for (const evt of ['cartridge:action', 'game:action', 'dock:spin', 'cartridge:bet']) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }
    const muteHandler = (ev) => {
      if (typeof ev?.detail?.muted === 'boolean') {
        this.audio.muted = ev.detail.muted;
        if (this.soundBtn) this.soundBtn.textContent = this.audio.muted ? 'Sound Off' : 'Sound On';
      }
    };
    window.addEventListener('bc:sound-mute', muteHandler);
    this.unsubs.push(() => window.removeEventListener('bc:sound-mute', muteHandler));
  }

  startIdleLoop() {
    cancelAnimationFrame(this.idleRaf);
    this.lastFrameTime = performance.now();
    const tick = (now) => {
      if (!this.root) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      if (!this.spinning) {
        this.wheelAngleDeg = (this.wheelAngleDeg + dt * 11) % 360000;
        if (this.wheelSvg) {
          this.wheelSvg.style.transform = `rotate(${this.wheelAngleDeg.toFixed(2)}deg)`;
        }
        if (this.settledPocketIdx !== null) {
          const sliceDeg = 360 / WHEEL_ORDER.length;
          this.ballAngleRad = -Math.PI / 2 + ((this.wheelAngleDeg + this.settledPocketIdx * sliceDeg) * Math.PI) / 180;
        }
        this.drawBallFrame();
      }
      this.idleRaf = requestAnimationFrame(tick);
    };
    this.idleRaf = requestAnimationFrame(tick);
  }

  drawBallFrame() {
    const ctx = this.ballCanvas?.getContext('2d');
    if (!ctx) return;
    const w = this.ballCanvas.width;
    const h = this.ballCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) / 2;
    ctx.clearRect(0, 0, w, h);

    // Subtle ivory motion trail
    for (let i = 0; i < this.ballTrail.length; i += 1) {
      const pt = this.ballTrail[i];
      const frac = (i + 1) / this.ballTrail.length;
      const bx = cx + Math.cos(pt.angle) * (maxR * pt.r);
      const by = cy + Math.sin(pt.angle) * (maxR * pt.r);
      ctx.beginPath();
      ctx.arc(bx, by, 4 + frac * 7, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 250, 235, ${(frac * 0.28).toFixed(2)})`;
      ctx.fill();
    }

    // Ivory ball with shadow & specular highlight
    const bx = cx + Math.cos(this.ballAngleRad) * (maxR * this.ballRadiusFrac);
    const by = cy + Math.sin(this.ballAngleRad) * (maxR * this.ballRadiusFrac);

    ctx.beginPath();
    ctx.arc(bx + 3, by + 5, 11.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fill();

    const grad = ctx.createRadialGradient(bx - 4, by - 4, 1.5, bx, by, 12);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#f1f5f9');
    grad.addColorStop(1, '#94a3b8');
    ctx.beginPath();
    ctx.arc(bx, by, 11, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  onAction(action, payload) {
    if (typeof payload?.bet === 'number' && this.availableChips.includes(payload.bet)) {
      this.syncChipValue(payload.bet, false);
    }
    if (this.spinning) return;
    if (action && action !== 'spin' && action !== 'primaryAction' && action !== 'Space') return;

    this.audio.unlock();
    if (this.balance <= 0) {
      this.balance = 1000;
      this.renderBalance();
    }
    // If player presses SPIN without placing chips, automatically place a default chip on RED
    if (this.bets.size === 0) {
      this.placeBet('red', this.chipValue, true);
    }
    const stake = this.totalStaked();
    if (stake <= 0) return;
    if (stake > this.balance) {
      this.statusEl.textContent = `Need ${stake.toLocaleString()} VC for current bets — clear or lower your chips.`;
      return;
    }

    this.settledPocketIdx = null;
    this.lastBets = new Map(this.bets);
    this.balance -= stake;
    this.renderBalance();
    this.clearWinners();

    this.spinning = true;
    this.inspectingWheel = false;
    this.root?.classList.remove('is-inspecting');
    this.root?.classList.add('is-spinning');
    this.spinBtn.disabled = true;
    this.pocketEl.classList.remove('is-win');
    this.statusEl.textContent = `Ball launched! Total wager: ${stake.toLocaleString()} VC — watch the 4D wheel!`;
    this.audio.ballLaunch();

    const targetIdx = Math.floor(Math.random() * WHEEL_ORDER.length);
    const winningNum = WHEEL_ORDER[targetIdx];
    const sliceDeg = 360 / WHEEL_ORDER.length;

    // Wheel rotates clockwise and lands cleanly so winningNum sits under top pointer (-90 deg)
    const startWheelDeg = this.wheelAngleDeg;
    const desiredMod = (360 - targetIdx * sliceDeg) % 360;
    const currentMod = ((startWheelDeg % 360) + 360) % 360;
    const deltaWheel = 360 * 5 + ((desiredMod - currentMod + 360) % 360);

    // Ball orbits counter-clockwise rapidly, drops past deflectors, bounces, and settles at top (-PI/2)
    const startBallRad = this.ballAngleRad;
    const targetBallRad = startBallRad - Math.PI * 2 * 9 - (((startBallRad + Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2));

    const durationMs = 4600;
    const startTime = performance.now();
    let nextTickAt = startTime + 55;
    let deflectorHits = 0;
    let pocketThudPlayed = false;
    let lastPreviewIdx = -1;
    this.ballTrail = [];

    const easeOut = (t) => 1 - Math.pow(1 - t, 3.2);
    const easeBall = (t) => 1 - Math.pow(1 - t, 2.75);

    const frame = (now) => {
      if (!this.root) return;
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);

      const curWheelDeg = startWheelDeg + deltaWheel * easeOut(t);
      this.wheelAngleDeg = curWheelDeg;
      if (this.wheelSvg) {
        this.wheelSvg.style.transform = `rotate(${curWheelDeg.toFixed(2)}deg)`;
      }

      // Compute ball angle and dynamic radial drop + deflector bounce (track 0.82 -> pocket 0.57)
      let curBallRad = startBallRad + (targetBallRad - startBallRad) * easeBall(t);
      let curRadius = 0.82;
      if (t > 0.56 && t < 0.88) {
        const dt = (t - 0.56) / 0.32;
        const bounce = Math.abs(Math.sin(dt * Math.PI * 5.5)) * (1 - dt) * 0.08;
        curRadius = 0.82 - dt * 0.25 + bounce;
        if (deflectorHits < 4 && dt > deflectorHits * 0.22) {
          this.audio.deflectorClack(1 - dt * 0.55);
          deflectorHits += 1;
        }
      } else if (t >= 0.88) {
        const dt = (t - 0.88) / 0.12;
        const settleBounce = Math.abs(Math.sin(dt * Math.PI * 2)) * (1 - dt) * 0.018;
        curRadius = 0.57 + settleBounce;
        // Shortest-arc lock onto the winning pocket so the ball never whips backward
        const rawPocketAngle = -Math.PI / 2 + ((curWheelDeg + targetIdx * sliceDeg) * Math.PI) / 180;
        const twoPi = Math.PI * 2;
        const diff = ((((rawPocketAngle - curBallRad) % twoPi) + twoPi + Math.PI) % twoPi) - Math.PI;
        curBallRad = curBallRad + diff * Math.min(1, dt);
        if (!pocketThudPlayed) {
          this.audio.pocketDrop();
          pocketThudPlayed = true;
        }
      }

      this.ballAngleRad = curBallRad;
      this.ballRadiusFrac = curRadius;
      this.ballTrail.push({ angle: curBallRad, r: curRadius });
      if (this.ballTrail.length > 14) this.ballTrail.shift();
      this.drawBallFrame();

      // Dynamic velocity-coupled rolling ball click SFX
      if (t < 0.87 && now >= nextTickAt) {
        const interval = 42 + Math.pow(t, 2.2) * 290;
        this.audio.ballTick(1 - t * 0.68);
        nextTickAt = now + interval;
      }

      // Live hub preview cycling
      const previewIdx = Math.floor(t * 28 + targetIdx) % WHEEL_ORDER.length;
      if (t < 0.94 && previewIdx !== lastPreviewIdx) {
        lastPreviewIdx = previewIdx;
        const pNum = WHEEL_ORDER[previewIdx];
        this.pocketEl.className = `rl-center-hub bc-pocket--${pocketColor(pNum)}`;
        this.pocketEl.textContent = String(pNum);
      }

      if (t < 1) {
        this.spinRaf = requestAnimationFrame(frame);
        return;
      }

      // Settle round & highlight every winning bet cell
      let totalPayout = 0;
      let straightHit = false;
      for (const [key, amt] of this.bets.entries()) {
        const winAmt = evalBetPayout(key, amt, winningNum);
        if (winAmt > 0) {
          totalPayout += winAmt;
          if (key.startsWith('n:')) straightHit = true;
          this.cellEls.get(key)?.classList.add('is-winner');
        }
      }
      this.cellEls.get(`n:${winningNum}`)?.classList.add('is-winner');

      this.balance += totalPayout;
      this.settledPocketIdx = targetIdx;
      this.ballAngleRad = -Math.PI / 2 + ((this.wheelAngleDeg + targetIdx * sliceDeg) * Math.PI) / 180;
      this.ballRadiusFrac = 0.57;
      this.spinning = false;
      this.spinBtn.disabled = false;
      this.root?.classList.remove('is-spinning');
      this.ballTrail = [];
      this.drawBallFrame();

      const col = pocketColor(winningNum);
      this.pocketEl.className = `rl-center-hub bc-pocket--${col}${totalPayout > 0 ? ' is-win' : ''}`;
      this.pocketEl.textContent = String(winningNum);

      this.history.unshift(winningNum);
      this.history = this.history.slice(0, 10);
      this.historyEl.replaceChildren(
        ...this.history.map((n) => {
          const chip = document.createElement('span');
          chip.className = `bc-dot bc-dot--${pocketColor(n)}`;
          chip.textContent = String(n);
          return chip;
        })
      );

      const net = totalPayout - stake;
      if (this.resultBannerEl) {
        this.resultBannerEl.hidden = false;
        this.resultBannerEl.classList.toggle('is-win', totalPayout > 0);
        this.resultBannerEl.textContent = totalPayout > 0
          ? `${winningNum} ${col.toUpperCase()} — Won +${totalPayout.toLocaleString()} VC!`
          : `${winningNum} ${col.toUpperCase()} — No Hit`;
      }

      if (totalPayout > 0) this.audio.winFanfare(straightHit || totalPayout >= stake * 5);

      this.renderBalance();
      this.emitUI('wallet:sync', { balance: this.balance, gameId: this.manifest?.id || 'roulette-european' });
      this.emitUI('vip:round', { gameId: this.manifest?.id || 'roulette-european', bet: stake, payout: totalPayout });
      this.statusEl.textContent = totalPayout > 0
        ? `Pocket ${winningNum} (${col}) — Paid ${totalPayout.toLocaleString()} VC (net ${net >= 0 ? '+' : ''}${net.toLocaleString()} VC)!`
        : `Pocket ${winningNum} (${col}) — Lost ${stake.toLocaleString()} VC. Click Rebet or place new chips!`;
    };

    this.spinRaf = requestAnimationFrame(frame);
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
    cancelAnimationFrame(this.idleRaf);
    cancelAnimationFrame(this.spinRaf);
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest }) {
  return new Cartridge(manifest);
}