const ROWS = 3;
const COLS = 5;
const STRIP_TILE_COUNT = 16;

const FALLBACK_SYMBOLS = [
  "phantom-wild",
  "ectoplasm-scatter",
  "lantern-777",
  "glove-token",
  "key-relic",
  "coin-wisp",
];

const SYMBOL_LABELS = {
  "phantom-wild": "Wild Mask",
  "ectoplasm-scatter": "Ecto Scatter",
  "lantern-777": "Lantern 777",
  "glove-token": "Glove Token",
  "key-relic": "Key Relic",
  "coin-wisp": "Coin Wisp",
};

const SYMBOL_WEIGHTS = {
  "phantom-wild": 3,
  "ectoplasm-scatter": 2,
  "lantern-777": 5,
  "glove-token": 8,
  "key-relic": 11,
  "coin-wisp": 14,
};

const PAYTABLE = {
  "phantom-wild": { 3: 9.5, 4: 28, 5: 70 },
  "lantern-777": { 3: 4.8, 4: 14, 5: 36 },
  "glove-token": { 3: 2.4, 4: 7.2, 5: 17 },
  "key-relic": { 3: 1.4, 4: 3.8, 5: 9.5 },
  "coin-wisp": { 3: 0.72, 4: 1.9, 5: 4.8 },
};

const PAYTABLE_DISPLAY = [
  ["phantom-wild", "Wild Mask", "Sub / 5× 70x"],
  ["ectoplasm-scatter", "Scatter", "3+ → Haunt 2×"],
  ["lantern-777", "Lantern 777", "3–5× up to 36x"],
  ["glove-token", "Glove Token", "3–5× up to 17x"],
  ["key-relic", "Key Relic", "3–5× up to 9.5x"],
  ["coin-wisp", "Coin Wisp", "3–5× up to 4.8x"],
];

const TOTAL_WEIGHT = FALLBACK_SYMBOLS.reduce(
  (s, sym) => s + SYMBOL_WEIGHTS[sym],
  0,
);

function nowMs() {
  return typeof performance !== "undefined" &&
    typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function pickWeightedSymbol() {
  let r = Math.floor(Math.random() * TOTAL_WEIGHT);
  for (const sym of FALLBACK_SYMBOLS) {
    if (r < SYMBOL_WEIGHTS[sym]) return sym;
    r -= SYMBOL_WEIGHTS[sym];
  }
  return "coin-wisp";
}

function evaluateRowLocal(row) {
  if (!Array.isArray(row) || row[0] === "ectoplasm-scatter") return null;
  let target = null;
  for (let c = 0; c < COLS; c += 1) {
    if (row[c] === "ectoplasm-scatter") break;
    if (row[c] !== "phantom-wild") {
      target = row[c];
      break;
    }
  }
  if (!target) target = "phantom-wild";
  let count = 0;
  for (let c = 0; c < COLS; c += 1) {
    if (row[c] === target || row[c] === "phantom-wild") count += 1;
    else break;
  }
  if (count < 3) return null;
  const mult = PAYTABLE[target]?.[count] || 0;
  return mult > 0 ? { symbol: target, count, multiplier: mult } : null;
}

/** Synthesized Web Audio casino slot machine engine (lever, ratchet purr, drum thuds, chimes, roll-up, haunt swell) */
class SlotAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuffer = null;
  }

  unlock() {
    if (typeof window === "undefined") return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
        const len = Math.floor(this.ctx.sampleRate * 0.45);
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      } catch {
        return;
      }
    }
    if (this.ctx?.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  ready() {
    return !this.muted && this.ctx && this.ctx.state === "running";
  }

  tone(freq, dur, type = "sine", vol = 0.05, delay = 0, freqEnd = null) {
    if (!this.ready()) return;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (freqEnd !== null)
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, freqEnd),
          t + dur,
        );
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {}
  }

  noiseBurst(freqStart, freqEnd, dur, vol = 0.06, q = 2.2) {
    if (!this.ready() || !this.noiseBuffer) return;
    try {
      const t = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(freqStart, t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(80, freqEnd),
        t + dur,
      );
      filter.Q.value = q;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(t);
      src.stop(t + dur + 0.02);
    } catch {}
  }

  betClick() {
    this.tone(1320, 0.038, "triangle", 0.04, 0, 740);
  }

  leverPull() {
    // Mechanical latch clack + pneumatic reel launch whoosh
    this.tone(240, 0.06, "square", 0.045, 0, 95);
    this.tone(1120, 0.045, "triangle", 0.05, 0.025, 420);
    this.noiseBurst(550, 2200, 0.28, 0.075, 2.0);
    this.tone(180, 0.24, "sawtooth", 0.025, 0.04, 420);
  }

  reelTick(speed = 0.8) {
    const vol = Math.max(0.012, Math.min(0.045, 0.016 + speed * 0.028));
    const pitch = 780 + speed * 520 + Math.random() * 140;
    this.tone(pitch, 0.022, "triangle", vol, 0, pitch * 0.48);
  }

  rowStop(rowIndex = 0) {
    // Heavy physical drum stop thud + crisp mechanical detent click
    const base = 118 + rowIndex * 22;
    this.tone(base, 0.14, "sine", 0.13, 0, 42);
    this.tone(1520 + rowIndex * 180, 0.04, "triangle", 0.065, 0.006, 520);
    this.noiseBurst(900, 320, 0.055, 0.045, 1.8);
  }

  wildChime() {
    this.tone(880, 0.22, "sine", 0.045, 0, 1175);
    this.tone(1319, 0.26, "triangle", 0.032, 0.04);
  }

  scatterChime(count = 1) {
    const roots = [587, 740, 880, 1047];
    const root = roots[Math.min(roots.length - 1, Math.max(0, count - 1))];
    this.tone(root, 0.34, "sine", 0.07, 0);
    this.tone(root * 1.5, 0.42, "triangle", 0.045, 0.05);
    this.tone(root * 2, 0.28, "sine", 0.03, 0.09);
  }

  anticipationPulse() {
    this.tone(196, 0.22, "sawtooth", 0.03, 0, 392);
    this.tone(622, 0.24, "sine", 0.045, 0.06, 740);
  }

  coinTick(step = 0) {
    const pitch = 1480 + Math.min(720, step * 28);
    this.tone(pitch, 0.045, "sine", 0.042, 0, pitch * 1.18);
  }

  winFanfare(tier = "small") {
    const seq =
      tier === "mega"
        ? [523, 659, 784, 1047, 1319, 1568, 2093]
        : tier === "big"
          ? [523, 659, 784, 1047, 1319]
          : [523, 659, 784];
    seq.forEach((f, i) => {
      this.tone(
        f,
        tier === "small" ? 0.24 : 0.36,
        i % 2 === 0 ? "triangle" : "sine",
        tier === "small" ? 0.05 : 0.065,
        i * 0.075,
      );
    });
  }

  hauntTrigger() {
    this.tone(110, 0.72, "sawtooth", 0.055, 0, 73);
    this.noiseBurst(1600, 320, 0.65, 0.09, 2.4);
    const chord = [294, 349, 440, 587, 880];
    chord.forEach((f, i) =>
      this.tone(f, 0.68, i < 2 ? "triangle" : "sine", 0.05, i * 0.08),
    );
  }
}

export default class PhantomTouchmanCartridge {
  constructor(manifestOrOpts = {}) {
    if (manifestOrOpts && (manifestOrOpts.manifest || manifestOrOpts.gateway)) {
      this.manifest = manifestOrOpts.manifest || {};
      this.gateway = manifestOrOpts.gateway || null;
    } else {
      this.manifest = manifestOrOpts || {};
      this.gateway = null;
    }
    this.bets =
      Array.isArray(this.manifest?.economy?.availableBets) &&
      this.manifest.economy.availableBets.length
        ? this.manifest.economy.availableBets
        : Array.isArray(this.manifest?.bets) && this.manifest.bets.length
          ? this.manifest.bets
          : [10, 25, 50, 100, 250];
    const defBet = this.manifest?.economy?.defaultBet;
    this.bet = this.bets.includes(defBet) ? defBet : this.bets[0];
    this.balance = 1000;
    this.lastWin = 0;
    this.root = null;
    this.stage = null;
    this.rowEls = [];
    this.timers = new Set();
    this.unsubs = [];
    this.busy = false;
    this.turbo = false;
    this.autoSpin = false;
    this.lockedRows = new Set();
    this.hauntSpins = 0;
    this.hauntMultiplier = 1;
    this.reelRaf = 0;
    this.fxRaf = 0;
    this.particles = [];
    this.reelStates = [];
    this.lastTickAt = 0;
    this.lastPulseAt = 0;
    this.audio = new SlotAudio();
  }

  emitUI(eventName, payload) {
    if (typeof this.gateway?.emitUI === "function")
      this.gateway.emitUI(eventName, payload);
    else if (typeof this.gateway?.emit === "function")
      this.gateway.emit(eventName, payload);
    else if (typeof window !== "undefined" && window.eventBus?.emit)
      window.eventBus.emit(eventName, payload);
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

  symbolUrl(name) {
    return (
      this.manifest?.assets?.symbols?.[name] ||
      `/games/phantom-touchman/assets/symbols/${name}.png`
    );
  }

  mount(container, ctx = {}) {
    const stageEl =
      container && typeof container.replaceChildren === "function"
        ? container
        : container?.stage || null;
    const opts =
      container && typeof container.replaceChildren === "function"
        ? ctx || {}
        : container || {};
    if (!stageEl) return;
    this.clearTimers();
    this.stopLoops();
    this.stage = stageEl;
    this.gateway = opts.gateway || this.gateway || null;
    if (typeof opts.balance === "number" && Number.isFinite(opts.balance))
      this.balance = opts.balance;

    const root = document.createElement("div");
    root.className = "game-root pt-stage";

    const scrim = document.createElement("div");
    scrim.className = "pt-scrim";

    // Spark / ectoplasm burst particle canvas
    this.fxCanvas = document.createElement("canvas");
    this.fxCanvas.className = "pt-fx-canvas";
    this.fxCanvas.width = 1280;
    this.fxCanvas.height = 720;

    // Floating Big Win / Haunt toast
    this.winToastEl = document.createElement("div");
    this.winToastEl.className = "pt-win-toast";
    this.winToastEl.hidden = true;
    this.winToastLabel = document.createElement("span");
    this.winToastLabel.className = "pt-win-toast-label";
    this.winToastAmount = document.createElement("span");
    this.winToastAmount.className = "pt-win-toast-amount";
    this.winToastEl.append(this.winToastLabel, this.winToastAmount);

    const shell = document.createElement("div");
    shell.className = "pt-cabinet-shell";

    const cabinet = document.createElement("div");
    cabinet.className = "pt-cabinet";

    // Header
    const header = document.createElement("div");
    header.className = "pt-header";
    const brand = document.createElement("div");
    brand.className = "pt-brand";
    const brandArt = document.createElement("img");
    brandArt.className = "pt-brand-art";
    brandArt.src =
      this.manifest?.assets?.splash ||
      "/games/phantom-touchman/assets/splash-cover.webp";
    brandArt.alt = "Phantom Touchman";
    const brandText = document.createElement("div");
    const title = document.createElement("h2");
    title.className = "pt-title";
    title.textContent = "Phantom Touchman";
    const sub = document.createElement("span");
    sub.className = "pt-subtitle";
    sub.textContent = "Mechanical Row-Spin Slot · Free Spin Haunt";
    brandText.append(title, sub);
    brand.append(brandArt, brandText);

    const metrics = document.createElement("div");
    metrics.className = "pt-metrics";
    this.lastWinEl = document.createElement("span");
    this.lastWinEl.className = "pt-pill pt-pill--win";
    this.lastWinEl.textContent = "Last Win: 0 VC";
    this.balanceEl = document.createElement("span");
    this.balanceEl.className = "pt-pill";
    this.hauntPillEl = document.createElement("span");
    this.hauntPillEl.className = "pt-pill is-haunt";
    this.hauntPillEl.hidden = true;
    this.soundBtn = document.createElement("button");
    this.soundBtn.type = "button";
    this.soundBtn.className = "pt-sound-btn";
    this.soundBtn.textContent = "Sound On";
    this.soundBtn.addEventListener("click", () => {
      this.audio.unlock();
      this.audio.muted = !this.audio.muted;
      this.soundBtn.textContent = this.audio.muted ? "Sound Off" : "Sound On";
      this.soundBtn.classList.toggle("is-muted", this.audio.muted);
    });
    metrics.append(
      this.lastWinEl,
      this.balanceEl,
      this.hauntPillEl,
      this.soundBtn,
    );
    header.append(brand, metrics);

    this.hauntBannerEl = document.createElement("div");
    this.hauntBannerEl.className = "pt-haunt-banner";
    this.hauntBannerEl.hidden = true;

    // 3x5 horizontal drum reel viewports
    const rowsWrap = document.createElement("div");
    rowsWrap.className = "pt-rows";
    this.rowEls = [];

    const initialGrid = [
      ["lantern-777", "glove-token", "phantom-wild", "key-relic", "coin-wisp"],
      [
        "coin-wisp",
        "phantom-wild",
        "ectoplasm-scatter",
        "lantern-777",
        "glove-token",
      ],
      ["key-relic", "coin-wisp", "glove-token", "phantom-wild", "lantern-777"],
    ];

    for (let r = 0; r < ROWS; r += 1) {
      const row = document.createElement("div");
      row.className = "pt-row";
      row.dataset.row = String(r);

      const tag = document.createElement("span");
      tag.className = "pt-row-tag";
      tag.textContent = "Locked Wild Row";
      tag.hidden = true;
      row.append(tag);

      // Settled 5-symbol window
      const slotWindow = document.createElement("div");
      slotWindow.className = "pt-slot-window";
      const cells = [];
      for (let c = 0; c < COLS; c += 1) {
        const sym = initialGrid[r][c];
        const cell = document.createElement("div");
        cell.className = "pt-cell";
        if (sym === "ectoplasm-scatter") cell.classList.add("is-scatter");
        if (sym === "phantom-wild") cell.classList.add("is-wild");
        const img = document.createElement("img");
        img.alt = SYMBOL_LABELS[sym] || sym;
        img.src = this.symbolUrl(sym);
        img.dataset.symbol = sym;
        img.width = 512;
        img.height = 512;
        cell.append(img);
        slotWindow.append(cell);
        cells.push({ cell, img });
      }

      // Continuous horizontal conveyor strip shown while spinning
      const spinStrip = document.createElement("div");
      spinStrip.className = "pt-spin-strip";
      spinStrip.hidden = true;
      const stripImgs = [];
      for (let s = 0; s < STRIP_TILE_COUNT; s += 1) {
        const tile = document.createElement("div");
        tile.className = "pt-spin-tile";
        const img = document.createElement("img");
        const sym = FALLBACK_SYMBOLS[(s + r * 2) % FALLBACK_SYMBOLS.length];
        img.src = this.symbolUrl(sym);
        img.alt = "";
        img.dataset.symbol = sym;
        img.width = 512;
        img.height = 512;
        tile.append(img);
        spinStrip.append(tile);
        stripImgs.push(img);
      }

      row.append(slotWindow, spinStrip);
      rowsWrap.append(row);
      this.rowEls.push({ row, tag, slotWindow, cells, spinStrip, stripImgs });
    }

    // HUD & controls
    const hud = document.createElement("div");
    hud.className = "pt-hud";

    this.statusEl = document.createElement("div");
    this.statusEl.className = "pt-status";
    this.statusEl.textContent =
      "Pull the handle or hit SPIN — 3+ Ecto Scatters trigger Free Spin Haunt (5 Spins · 2×)!";

    const controls = document.createElement("div");
    controls.className = "pt-controls";
    this.betButtons = {};
    for (const amount of this.bets) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pt-bet-btn";
      btn.textContent = String(amount);
      btn.addEventListener("click", () => {
        if (this.busy) return;
        this.audio.unlock();
        this.audio.betClick();
        this.syncBet(amount, true);
      });
      this.betButtons[amount] = btn;
      controls.append(btn);
    }

    this.turboBtn = document.createElement("button");
    this.turboBtn.type = "button";
    this.turboBtn.className = "pt-toggle-btn";
    this.turboBtn.textContent = "Turbo";
    this.turboBtn.addEventListener("click", () => {
      this.audio.unlock();
      this.audio.betClick();
      this.turbo = !this.turbo;
      this.turboBtn.classList.toggle("is-active", this.turbo);
    });

    this.autoBtn = document.createElement("button");
    this.autoBtn.type = "button";
    this.autoBtn.className = "pt-toggle-btn";
    this.autoBtn.textContent = "Auto";
    this.autoBtn.addEventListener("click", () => {
      this.audio.unlock();
      this.audio.betClick();
      this.autoSpin = !this.autoSpin;
      this.autoBtn.classList.toggle("is-active", this.autoSpin);
      this.autoBtn.textContent = this.autoSpin ? "Stop" : "Auto";
      if (this.autoSpin && !this.busy) this.onAction("spin");
    });

    this.spinBtn = document.createElement("button");
    this.spinBtn.type = "button";
    this.spinBtn.className = "pt-spin-btn";
    this.spinBtn.textContent = "Spin";
    this.spinBtn.addEventListener("click", () => {
      this.audio.unlock();
      this.onAction("spin");
    });

    controls.append(this.turboBtn, this.autoBtn, this.spinBtn);
    hud.append(this.statusEl, controls);

    // Compact symbol paytable strip
    const paytable = document.createElement("div");
    paytable.className = "pt-paytable";
    for (const [sym, label, detail] of PAYTABLE_DISPLAY) {
      const item = document.createElement("div");
      item.className = "pt-pay-item";
      const icon = document.createElement("img");
      icon.src = this.symbolUrl(sym);
      icon.alt = label;
      icon.dataset.symbol = sym;
      icon.width = 512;
      icon.height = 512;
      const txt = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = label;
      const span = document.createElement("span");
      span.textContent = detail;
      txt.append(strong, span);
      item.append(icon, txt);
      paytable.append(item);
    }

    cabinet.append(header, this.hauntBannerEl, rowsWrap, hud, paytable);

    // Clickable physical mechanical lever on right side of cabinet
    this.leverBtn = document.createElement("button");
    this.leverBtn.type = "button";
    this.leverBtn.className = "pt-lever-wrap";
    this.leverBtn.setAttribute("aria-label", "Pull slot handle to spin");
    const leverBase = document.createElement("span");
    leverBase.className = "pt-lever-base";
    const leverArm = document.createElement("span");
    leverArm.className = "pt-lever-arm";
    const leverKnob = document.createElement("span");
    leverKnob.className = "pt-lever-knob";
    leverArm.append(leverKnob);
    this.leverBtn.append(leverBase, leverArm);
    this.leverBtn.addEventListener("click", () => {
      this.audio.unlock();
      this.onAction("spin");
    });

    shell.append(cabinet, this.leverBtn);
    root.append(scrim, shell, this.fxCanvas, this.winToastEl);
    stageEl.replaceChildren(root);
    this.root = root;

    this.syncBet(this.bet, false);
    this.renderBalance();
    this.syncHauntUI();
    this.bindHostListeners();
  }

  bindHostListeners() {
    const handler = (ev) => {
      const action = ev?.detail?.action || ev?.detail?.type || ev?.type;
      const nextBet =
        typeof ev?.detail?.bet === "number"
          ? ev.detail.bet
          : ev?.detail?.payload?.bet;
      if (
        typeof nextBet === "number" &&
        this.bets.includes(nextBet) &&
        !this.busy
      ) {
        this.syncBet(nextBet, false);
      }
      if (action === "spin" || action === "primaryAction") {
        this.audio.unlock();
        this.onAction("spin", ev?.detail);
      }
    };
    for (const evt of [
      "cartridge:action",
      "game:action",
      "dock:spin",
      "cartridge:bet",
    ]) {
      window.addEventListener(evt, handler);
      this.unsubs.push(() => window.removeEventListener(evt, handler));
    }

    const muteHandler = (ev) => {
      if (typeof ev?.detail?.muted === "boolean") {
        this.audio.muted = ev.detail.muted;
        if (this.soundBtn) {
          this.soundBtn.textContent = this.audio.muted
            ? "Sound Off"
            : "Sound On";
          this.soundBtn.classList.toggle("is-muted", this.audio.muted);
        }
      }
    };
    window.addEventListener("bc:sound-mute", muteHandler);
    this.unsubs.push(() =>
      window.removeEventListener("bc:sound-mute", muteHandler),
    );

    const keyHandler = (ev) => {
      if (ev.code === "Space" && !ev.repeat) {
        const tag = ev.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
        ev.preventDefault();
        this.audio.unlock();
        this.onAction("spin");
      }
    };
    window.addEventListener("keydown", keyHandler);
    this.unsubs.push(() => window.removeEventListener("keydown", keyHandler));
  }

  syncBet(amount, notifyDock = false) {
    this.bet = amount;
    for (const [k, btn] of Object.entries(this.betButtons || {})) {
      btn.classList.toggle("is-active", Number(k) === amount);
    }
    if (notifyDock) {
      try {
        window.dispatchEvent(
          new CustomEvent("cartridge:bet", {
            detail: {
              gameId: this.manifest?.id || "phantom-touchman",
              bet: amount,
            },
          }),
        );
      } catch {}
    }
  }

  renderBalance() {
    if (this.balanceEl) {
      this.balanceEl.textContent = `${this.balance.toLocaleString()} VC${this.manifest?.demoOnly ? " (Demo)" : ""}`;
    }
  }

  syncHauntUI() {
    const active = this.hauntSpins > 0;
    this.root?.classList.toggle("is-haunt", active);
    if (this.hauntPillEl) {
      this.hauntPillEl.hidden = !active;
      this.hauntPillEl.textContent = `Haunt: ${this.hauntSpins} Left · ${this.hauntMultiplier}×`;
    }
    if (this.hauntBannerEl) {
      this.hauntBannerEl.hidden = !active;
      this.hauntBannerEl.textContent = `Free Spin Haunt Active — ${this.hauntSpins} Free Spins Remaining · ${this.hauntMultiplier}× Wins · Locked Wild Row`;
    }
    if (this.spinBtn) {
      this.spinBtn.textContent = active
        ? `Free Spin (${this.hauntSpins})`
        : "Spin";
    }
    this.rowEls?.forEach(({ row, tag }, idx) => {
      const locked = active && this.lockedRows.has(idx);
      row.classList.toggle("is-locked", locked);
      if (tag) tag.hidden = !locked;
    });
  }

  setControlsDisabled(disabled) {
    if (this.spinBtn) this.spinBtn.disabled = disabled;
    if (this.leverBtn) this.leverBtn.disabled = disabled;
    for (const btn of Object.values(this.betButtons || {}))
      btn.disabled = disabled;
  }

  triggerLeverPull() {
    if (!this.leverBtn) return;
    this.leverBtn.classList.add("is-pulled");
    this.schedule(() => this.leverBtn?.classList.remove("is-pulled"), 260);
  }

  triggerShake() {
    if (!this.root) return;
    this.root.classList.remove("is-shake");
    void this.root.offsetWidth;
    this.root.classList.add("is-shake");
    this.schedule(() => this.root?.classList.remove("is-shake"), 400);
  }

  spawnBurst(rowIdx, palette = ["#38bdf8", "#c084fc", "#fbbf24"], count = 26) {
    if (!this.fxCanvas) return;
    const w = this.fxCanvas.width;
    const h = this.fxCanvas.height;
    const originY = h * (0.31 + rowIdx * 0.17);
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.4 + Math.random() * 8.5;
      this.particles.push({
        x: w * (0.2 + Math.random() * 0.6),
        y: originY + (Math.random() - 0.5) * 40,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 2.6,
        size: 3 + Math.random() * 5,
        color: palette[i % palette.length],
        life: 1,
        decay: 0.018 + Math.random() * 0.024,
      });
    }
    this.ensureFxLoop();
  }

  ensureFxLoop() {
    if (this.fxRaf || typeof requestAnimationFrame !== "function") return;
    const step = () => {
      if (!this.root || !this.fxCanvas) {
        this.fxRaf = 0;
        return;
      }
      const ctx = this.fxCanvas.getContext?.("2d");
      if (!ctx) {
        this.fxRaf = 0;
        return;
      }
      ctx.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
      const next = [];
      for (const p of this.particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22;
        p.life -= p.decay;
        if (p.life > 0) {
          ctx.globalAlpha = Math.max(0, p.life);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          next.push(p);
        }
      }
      ctx.globalAlpha = 1;
      this.particles = next;
      if (this.particles.length > 0) this.fxRaf = requestAnimationFrame(step);
      else this.fxRaf = 0;
    };
    this.fxRaf = requestAnimationFrame(step);
  }

  randomizeStrip(stripImgs) {
    if (!Array.isArray(stripImgs)) return;
    const half = Math.floor(stripImgs.length / 2);
    for (let i = 0; i < half; i += 1) {
      const symbol = pickWeightedSymbol();
      const url = this.symbolUrl(symbol);
      stripImgs[i].src = url;
      stripImgs[i].dataset.symbol = symbol;
      if (stripImgs[i + half]) {
        stripImgs[i + half].src = url;
        stripImgs[i + half].dataset.symbol = symbol;
      }
    }
  }

  startReelLoop() {
    if (typeof requestAnimationFrame !== "function") return;
    if (this.reelRaf) cancelAnimationFrame(this.reelRaf);
    let lastTime = nowMs();
    const tick = (now) => {
      if (!this.root) {
        this.reelRaf = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      let activeCount = 0;
      let fastestSpeed = 0;
      let anyAnticipate = false;

      for (const st of this.reelStates) {
        if (!st || !st.spinning) continue;
        activeCount += 1;
        const elapsed = now - st.startAt;
        // Brief wind-up pullback before launching into blazing cruise
        let speed = 1750;
        if (elapsed < 90) {
          st.offset = Math.max(-22, st.offset - dt * 240);
          speed = 240;
        } else {
          const remain = Math.max(0, st.stopAt - now);
          if (st.anticipate) {
            anyAnticipate = true;
            speed = remain > 350 ? 2150 : 640 + remain * 4.2;
          } else if (remain < 360) {
            speed = 420 + (remain / 360) * 1450;
          } else {
            speed = this.turbo ? 2400 : 1850;
          }
          st.offset += speed * dt;
          const wrap = st.el.spinStrip?.scrollWidth
            ? Math.max(400, st.el.spinStrip.scrollWidth / 2)
            : 900;
          if (st.offset >= wrap) st.offset %= wrap;
        }
        fastestSpeed = Math.max(fastestSpeed, speed);
        st.el.row.classList.toggle("is-fast", speed > 1300);
        if (st.el.spinStrip) {
          st.el.spinStrip.style.transform = `translate3d(-${st.offset.toFixed(1)}px, 0, 0)`;
        }
      }

      if (activeCount > 0) {
        const tickGap = Math.max(46, 175 - (fastestSpeed / 2400) * 120);
        if (now - this.lastTickAt >= tickGap) {
          this.audio.reelTick(Math.min(1, fastestSpeed / 1900));
          this.lastTickAt = now;
        }
        if (anyAnticipate && now - this.lastPulseAt >= 360) {
          this.audio.anticipationPulse();
          this.lastPulseAt = now;
        }
        this.reelRaf = requestAnimationFrame(tick);
      } else {
        this.reelRaf = 0;
      }
    };
    this.reelRaf = requestAnimationFrame(tick);
  }

  stopLoops() {
    if (this.reelRaf && typeof cancelAnimationFrame === "function")
      cancelAnimationFrame(this.reelRaf);
    if (this.fxRaf && typeof cancelAnimationFrame === "function")
      cancelAnimationFrame(this.fxRaf);
    this.reelRaf = 0;
    this.fxRaf = 0;
    this.particles = [];
  }

  animateWinCountup(targetPayout, tier, isHauntTrigger) {
    if (this.lastWinEl) this.lastWinEl.textContent = `Last Win: 0 VC`;
    if (targetPayout <= 0 && !isHauntTrigger) return;

    if (this.winToastEl && (tier !== "small" || isHauntTrigger)) {
      this.winToastEl.hidden = false;
      this.winToastEl.classList.toggle("is-haunt", isHauntTrigger);
      this.winToastLabel.textContent = isHauntTrigger
        ? "FREE SPIN HAUNT!"
        : tier === "mega"
          ? "MEGA PHANTOM WIN!"
          : "BIG WIN!";
      this.winToastAmount.textContent =
        targetPayout > 0 ? "+0 VC" : "5 FREE SPINS · 2×";
      this.schedule(
        () => {
          if (this.winToastEl) this.winToastEl.hidden = true;
        },
        isHauntTrigger || tier === "mega" ? 2100 : 1450,
      );
    }

    if (targetPayout <= 0) return;

    const steps = tier === "mega" ? 18 : tier === "big" ? 13 : 8;
    const interval = this.turbo ? 32 : 54;
    for (let s = 1; s <= steps; s += 1) {
      this.schedule(() => {
        const val = Math.round((targetPayout * s) / steps);
        if (this.lastWinEl)
          this.lastWinEl.textContent = `Last Win: ${val.toLocaleString()} VC`;
        if (this.winToastEl && !this.winToastEl.hidden) {
          this.winToastAmount.textContent = `+${val.toLocaleString()} VC`;
        }
        if (s % 2 === 1 || s === steps) this.audio.coinTick(s);
      }, s * interval);
    }
  }

  localSpin(bet) {
    const inHaunt = this.hauntSpins > 0;
    const locked = inHaunt ? Array.from(this.lockedRows).slice(0, 1) : [];
    const multFactor = inHaunt ? 2 : 1;

    const grid = Array.from({ length: ROWS }, (_, r) => {
      if (inHaunt && locked.includes(r)) {
        return Array.from({ length: COLS }, () => "phantom-wild");
      }
      return Array.from({ length: COLS }, () => pickWeightedSymbol());
    });

    let scatterCount = 0;
    const wildRows = [];
    for (let r = 0; r < ROWS; r += 1) {
      let hasWild = false;
      for (let c = 0; c < COLS; c += 1) {
        if (grid[r][c] === "ectoplasm-scatter") scatterCount += 1;
        if (grid[r][c] === "phantom-wild") hasWild = true;
      }
      if (hasWild) wildRows.push(r);
    }

    const winningRows = [];
    const winDetails = [];
    let totalMult = 0;
    for (let r = 0; r < ROWS; r += 1) {
      const win = evaluateRowLocal(grid[r]);
      if (win) {
        winningRows.push(r);
        winDetails.push({ row: r, count: win.count });
        totalMult += win.multiplier * multFactor;
      }
    }

    const payout = Math.floor(bet * totalMult);
    const triggered = scatterCount >= 3;
    let nextSpins = inHaunt ? this.hauntSpins - 1 : 0;
    let nextLocked = nextSpins > 0 ? locked : [];
    if (triggered) {
      nextSpins = Math.min(20, nextSpins + 5);
      if (nextLocked.length === 0)
        nextLocked = wildRows.length > 0 ? [wildRows[0]] : [1];
    }

    return {
      payout,
      state: {
        grid,
        winningRows,
        winDetails,
        scatterCount,
        haunt: {
          active: nextSpins > 0,
          triggered,
          spinsRemaining: nextSpins,
          multiplier: nextSpins > 0 ? 2 : 1,
          lockedRows: nextSpins > 0 ? nextLocked : [],
        },
      },
    };
  }

  async onAction(action = "spin", payload = {}) {
    if (
      typeof payload?.bet === "number" &&
      this.bets.includes(payload.bet) &&
      !this.busy
    ) {
      this.syncBet(payload.bet, false);
    }
    if (action === "bet") return;
    if (
      (action !== "spin" && action !== "primaryAction" && action !== "Space") ||
      this.busy
    )
      return;

    const bet = this.bet;
    const isFreeSpin = this.hauntSpins > 0;
    if (!isFreeSpin) {
      if (this.balance < bet) this.balance = 1000;
      this.balance -= bet;
      this.renderBalance();
    }

    this.busy = true;
    this.setControlsDisabled(true);
    if (this.winToastEl) this.winToastEl.hidden = true;
    this.triggerLeverPull();
    this.audio.leverPull();

    const startTime = nowMs();
    const baseStops = this.turbo ? [460, 720, 990] : [960, 1480, 2020];
    this.reelStates = [];
    this.lastTickAt = 0;
    this.lastPulseAt = 0;

    this.rowEls.forEach((el, idx) => {
      el.row.classList.remove(
        "is-win",
        "is-stop-bounce",
        "is-anticipate",
        "is-fast",
      );
      el.cells.forEach(({ cell }) =>
        cell.classList.remove("is-win-sym", "is-dim", "is-pop"),
      );
      const locked = isFreeSpin && this.lockedRows.has(idx);
      if (!locked) {
        this.randomizeStrip(el.stripImgs);
        if (el.spinStrip) el.spinStrip.hidden = false;
        if (el.slotWindow) el.slotWindow.style.opacity = "0";
        el.row.classList.add("is-spinning");
        this.reelStates[idx] = {
          el,
          spinning: true,
          anticipate: false,
          startAt: startTime,
          stopAt: startTime + baseStops[idx],
          offset: Math.random() * 240,
        };
      } else {
        this.reelStates[idx] = {
          el,
          spinning: false,
          anticipate: false,
          startAt: startTime,
          stopAt: startTime,
          offset: 0,
        };
      }
    });

    this.startReelLoop();
    this.statusEl.textContent = isFreeSpin
      ? `Free Spin Haunt (${this.hauntSpins} left · 2×) — reels blazing!`
      : "Reels spinning...";

    try {
      let result = null;
      if (typeof this.gateway?.spin === "function") {
        result = await this.gateway.spin(bet, {
          lockedRows: Array.from(this.lockedRows),
          hauntActive: isFreeSpin,
          hauntSpins: this.hauntSpins,
        });
      } else {
        result = this.localSpin(bet);
      }

      const grid = result?.state?.grid || result?.grid;
      const winningRows = Array.isArray(result?.state?.winningRows)
        ? result.state.winningRows
        : [];
      const haunt = result?.state?.haunt || null;
      const payout = Math.max(0, Number(result?.payout ?? 0));

      // Check whether earlier rows trigger Ecto Anticipation on final row (2+ scatters in rows 0 & 1)
      let priorScatters = 0;
      for (let r = 0; r < ROWS - 1; r += 1) {
        if (Array.isArray(grid?.[r])) {
          for (const s of grid[r])
            if (s === "ectoplasm-scatter") priorScatters += 1;
        }
      }
      const anticipateLastRow =
        priorScatters >= 2 && !(isFreeSpin && this.lockedRows.has(ROWS - 1));
      const stopDelays = [...baseStops];
      if (anticipateLastRow) {
        stopDelays[ROWS - 1] += this.turbo ? 420 : 880;
        if (this.reelStates[ROWS - 1]) {
          this.reelStates[ROWS - 1].stopAt = startTime + stopDelays[ROWS - 1];
        }
      }

      let scattersSeen = 0;
      this.rowEls.forEach(({ row, cells, slotWindow, spinStrip }, idx) => {
        this.schedule(() => {
          const st = this.reelStates[idx];
          const wasSpinning = Boolean(st?.spinning);
          if (st) st.spinning = false;

          row.classList.remove("is-spinning", "is-anticipate", "is-fast");
          if (spinStrip) spinStrip.hidden = true;
          if (slotWindow) slotWindow.style.opacity = "1";

          let rowWild = false;
          let rowScatter = false;
          if (Array.isArray(grid?.[idx])) {
            cells.forEach(({ cell, img }, c) => {
              const sym =
                grid[idx][c] || FALLBACK_SYMBOLS[c % FALLBACK_SYMBOLS.length];
              img.alt = SYMBOL_LABELS[sym] || sym;
              img.src = this.symbolUrl(sym);
              img.dataset.symbol = sym;
              const isScat = sym === "ectoplasm-scatter";
              const isWild = sym === "phantom-wild";
              cell.classList.toggle("is-scatter", isScat);
              cell.classList.toggle("is-wild", isWild);
              if (isScat) {
                rowScatter = true;
                scattersSeen += 1;
                cell.classList.add("is-pop");
              }
              if (isWild) rowWild = true;
            });
          }

          if (wasSpinning) {
            row.classList.add("is-stop-bounce");
            this.audio.rowStop(idx);
            if (rowScatter) {
              this.audio.scatterChime(scattersSeen);
              this.spawnBurst(idx, ["#2dd4bf", "#a7f3d0", "#c084fc"], 18);
            } else if (rowWild) {
              this.audio.wildChime();
            }
          }

          // Activate suspenseful anticipation glow on final row if 2+ scatters landed above it
          if (idx === 1 && anticipateLastRow) {
            const last = this.reelStates[ROWS - 1];
            if (last?.spinning) {
              last.anticipate = true;
              last.el.row.classList.add("is-anticipate");
              this.statusEl.textContent =
                "TWO SCATTERS! Spinning for Free Spin Haunt...";
            }
          }

          if (winningRows.includes(idx)) {
            row.classList.add("is-win");
            const evalInfo = evaluateRowLocal(grid?.[idx]);
            const matchCount = evalInfo?.count || COLS;
            cells.forEach(({ cell }, c) => {
              cell.classList.toggle("is-win-sym", c < matchCount);
              cell.classList.toggle("is-dim", c >= matchCount);
            });
          }
        }, stopDelays[idx]);
      });

      const settleDelay = stopDelays[ROWS - 1] + 190;
      this.schedule(() => {
        this.hauntSpins = Number(haunt?.spinsRemaining || 0);
        this.hauntMultiplier = Number(haunt?.multiplier || 1);
        this.lockedRows = new Set(
          Array.isArray(haunt?.lockedRows) ? haunt.lockedRows : [],
        );
        this.syncHauntUI();

        this.balance += payout;
        this.lastWin = payout;
        this.renderBalance();
        this.emitUI("wallet:sync", {
          balance: this.balance,
          gameId: this.manifest?.id || "phantom-touchman",
        });
        this.emitUI("vip:round", {
          gameId: this.manifest?.id || "phantom-touchman",
          bet: isFreeSpin ? 0 : bet,
          payout,
        });

        const winRatio = bet > 0 ? payout / bet : 0;
        const tier = winRatio >= 12 ? "mega" : winRatio >= 5 ? "big" : "small";

        if (haunt?.triggered) {
          this.audio.hauntTrigger();
          this.triggerShake();
          winningRows.forEach((r) =>
            this.spawnBurst(r, ["#c084fc", "#2dd4bf", "#38bdf8"], 28),
          );
          this.spawnBurst(1, ["#c084fc", "#2dd4bf", "#fbbf24"], 44);
          this.animateWinCountup(payout, tier, true);
          this.statusEl.textContent = `Free Spin Haunt Triggered! +5 Free Spins at 2× with Locked Wild Row${payout > 0 ? ` · Won +${payout.toLocaleString()} VC` : ""}`;
          // Stop Auto-Spin so the player savors the Free Spin Haunt bonus!
          if (this.autoSpin) {
            this.autoSpin = false;
            if (this.autoBtn) {
              this.autoBtn.classList.remove("is-active");
              this.autoBtn.textContent = "Auto";
            }
          }
        } else if (payout > 0) {
          this.audio.winFanfare(tier);
          if (tier !== "small") this.triggerShake();
          winningRows.forEach((r) =>
            this.spawnBurst(
              r,
              tier === "mega"
                ? ["#fbbf24", "#38bdf8", "#c084fc"]
                : ["#34d399", "#fbbf24", "#38bdf8"],
              tier === "mega" ? 40 : 24,
            ),
          );
          this.animateWinCountup(payout, tier, false);
          this.statusEl.textContent = `${tier === "mega" ? "MEGA WIN! " : tier === "big" ? "BIG WIN! " : ""}Won +${payout.toLocaleString()} VC across ${winningRows.length} row${winningRows.length === 1 ? "" : "s"}!`;
        } else {
          if (this.lastWinEl) this.lastWinEl.textContent = "Last Win: 0 VC";
          this.statusEl.textContent = isFreeSpin
            ? `No match this Free Spin (${this.hauntSpins} left).`
            : "No horizontal match — pull again for Wilds or 3+ Ecto Scatters.";
        }

        this.busy = false;
        this.setControlsDisabled(false);

        if (this.autoSpin && this.root) {
          this.schedule(
            () => {
              if (this.autoSpin && !this.busy && this.root)
                this.onAction("spin");
            },
            this.turbo ? 320 : payout > 0 ? 1100 : 580,
          );
        }
      }, settleDelay);
    } catch (err) {
      this.stopLoops();
      this.rowEls.forEach(({ row, slotWindow, spinStrip }) => {
        row.classList.remove("is-spinning", "is-anticipate", "is-fast");
        if (spinStrip) spinStrip.hidden = true;
        if (slotWindow) slotWindow.style.opacity = "1";
      });
      this.statusEl.textContent = `Error: ${err?.message || "SPIN_FAILED"}`;
      this.busy = false;
      this.autoSpin = false;
      if (this.autoBtn) {
        this.autoBtn.classList.remove("is-active");
        this.autoBtn.textContent = "Auto";
      }
      this.setControlsDisabled(false);
    }
  }

  onEvent(name, payload = {}) {
    if (name === "game:action") {
      const action =
        payload?.action || this.manifest?.ui?.primaryAction || "spin";
      this.onAction(action, payload?.payload || payload);
    }
  }

  unmount() {
    this.destroy();
  }

  destroy() {
    this.busy = false;
    this.autoSpin = false;
    this.clearTimers();
    this.stopLoops();
    this.lockedRows.clear();
    for (const off of this.unsubs) off();
    this.unsubs = [];
    this.root?.remove();
    this.root = null;
  }
}

export function createCartridge({ manifest, gateway } = {}) {
  return new PhantomTouchmanCartridge({ manifest, gateway });
}
