/* ==========================================================================
 * Candy Cluster — Visual Match-3 Game
 * ========================================================================== */

const GEM_TYPES = [
  {
    id: "red",
    emoji: "🍬",
    color: "#ff4d4d",
    type: "standard",
    pays: [5, 15, 40],
  },
  {
    id: "blue",
    emoji: "🍭",
    color: "#4d94ff",
    type: "standard",
    pays: [5, 15, 40],
  },
  {
    id: "green",
    emoji: "🍫",
    color: "#4dff4d",
    type: "standard",
    pays: [5, 15, 40],
  },
  {
    id: "yellow",
    emoji: "🍡",
    color: "#ffe04d",
    type: "standard",
    pays: [8, 25, 60],
  },
  {
    id: "purple",
    emoji: "🍩",
    color: "#b34dff",
    type: "premium",
    pays: [10, 30, 80],
  },
  {
    id: "pink",
    emoji: "🍪",
    color: "#ff4da6",
    type: "premium",
    pays: [10, 30, 80],
  },
  {
    id: "bomb",
    emoji: "💣",
    color: "#ff6b6b",
    type: "special",
    pays: [25, 75, 200],
  },
];

const DEFAULT_BETS = [10, 25, 50, 100];
const NUM_ROWS = 6;
const NUM_COLS = 6;
const SWAP_DURATION = 300;
const MATCH_DURATION = 400;
const CASCADE_DURATION = 500;

export default class CandyClusterGame {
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

    this.manifest = manifest;
    this.context = context;
    this.container = null;

    const symbols =
      Array.isArray(manifest?.symbols) && manifest.symbols.length
        ? manifest.symbols
        : GEM_TYPES;
    this.symbolMap = {};
    for (const s of symbols) {
      this.symbolMap[s.id] = s;
    }
    this.symbolIds = Object.keys(this.symbolMap);

    this.bets =
      Array.isArray(manifest?.economy?.availableBets) &&
      manifest.economy.availableBets.length
        ? [...manifest.economy.availableBets]
        : DEFAULT_BETS;

    this.combo = 0;
    this.lastReward = 0;

    this.state = {
      balance: 0,
      bet: manifest?.economy?.defaultBet || this.bets[0] || 25,
      processing: false,
      score: 0,
      lastWin: 0,
      grid: [],
      selected: null,
      combo: 0,
    };

    this.elements = {};
    this.destroyed = false;
    this._timers = new Set();
  }

  _delay(ms) {
    return new Promise((resolve) => {
      const id = setTimeout(() => {
        this._timers.delete(id);
        resolve();
      }, ms);
      this._timers.add(id);
    });
  }

  _randomGemId(includeBomb = false) {
    const ids = Array.isArray(this.symbolIds) && this.symbolIds.length
      ? this.symbolIds
      : GEM_TYPES.map((g) => g.id);
    const map = this.symbolMap || Object.fromEntries(GEM_TYPES.map((g) => [g.id, g]));
    const pool = includeBomb
      ? ids
      : ids.filter((id) => map[id]?.type !== 'special');
    const list = pool.length ? pool : ids;
    return list[Math.floor(Math.random() * list.length)];
  }

  _syncFlatGrid() {
    const g = this.state?.grid;
    if (Array.isArray(g)) {
      this.grid = Array.isArray(g[0]) ? g.flat() : g;
    }
  }
  _createGrid() {
    const build = () => {
      const grid = Array.from({ length: NUM_ROWS }, () => Array(NUM_COLS).fill(null));
      for (let r = 0; r < NUM_ROWS; r++) {
        for (let c = 0; c < NUM_COLS; c++) {
          let candidate = this._randomGemId(false);
          let guard = 0;
          while (
            guard++ < 16 &&
            ((c >= 2 && grid[r][c - 1] === candidate && grid[r][c - 2] === candidate) ||
             (r >= 2 && grid[r - 1][c] === candidate && grid[r - 2][c] === candidate))
          ) {
            candidate = this._randomGemId(false);
          }
          grid[r][c] = candidate;
        }
      }
      return grid;
    };

    let grid = build();
    for (let attempt = 0; attempt < 20; attempt++) {
      const hasRowMatch = grid.some((row) =>
        row.some((_, c) => c + 2 < NUM_COLS && row[c] === row[c + 1] && row[c] === row[c + 2])
      );
      const hasColMatch = grid.some((row, r) =>
        r + 2 < NUM_ROWS &&
        row.some((_, c) => grid[r][c] === grid[r + 1][c] && grid[r][c] === grid[r + 2][c])
      );
      if (!hasRowMatch && !hasColMatch) return grid;
      grid = build();
    }
    return grid;
  }

  mount(targetEl = this.mountEl) {
    if (!targetEl || this.destroyed) return;
    this.mountEl = targetEl;
    this.state.grid = this._createGrid();
    this._syncFlatGrid();

    const root = document.createElement("div");
    root.className = "candy-game";

    const badge = document.createElement("div");
    badge.className = "demo-badge";
    badge.textContent = "Demo VC";

    const winDisplay = document.createElement("div");
    winDisplay.className = "win-display";
    const winIcon = document.createElement("span");
    winIcon.className = "win-icon";
    winIcon.textContent = "★";
    const winText = document.createElement("span");
    winText.textContent = "0 VC";
    winDisplay.append(winIcon, winText);

    const board = document.createElement("div");
    board.className = "candy-board";
    const gridEl = document.createElement("div");
    gridEl.className = "candy-grid";
    board.appendChild(gridEl);

    const controls = document.createElement("div");
    controls.className = "candy-controls";

    const betRow = document.createElement("div");
    betRow.className = "bet-row";
    const betLabel = document.createElement("span");
    betLabel.className = "bet-label";
    betLabel.textContent = "Bet (VC)";
    const betAdjust = document.createElement("div");
    betAdjust.className = "bet-adjust";
    const minusBtn = document.createElement("button");
    minusBtn.type = "button";
    minusBtn.className = "btn-bet-adjust";
    minusBtn.textContent = "-";
    const betValue = document.createElement("span");
    betValue.className = "bet-value";
    betValue.textContent = String(this.state.bet);
    const plusBtn = document.createElement("button");
    plusBtn.type = "button";
    plusBtn.className = "btn-bet-adjust";
    plusBtn.textContent = "+";
    betAdjust.append(minusBtn, betValue, plusBtn);
    betRow.append(betLabel, betAdjust);

    const swapBtn = document.createElement("button");
    swapBtn.type = "button";
    swapBtn.className = "swap-button";
    swapBtn.textContent = "Shuffle Board";

    const status = document.createElement("div");
    status.id = "candy-status";
    status.className = "candy-status demo";
    status.textContent =
      this.manifest?.demoNotice || "Virtual Credits demo — match 3+ candies.";

    controls.append(betRow, swapBtn);
    root.append(badge, winDisplay, board, controls, status);

    targetEl.replaceChildren(root);
    this.container = root;
    this.elements = { gridEl, winDisplay, winText, betValue, swapBtn, status };

    minusBtn.addEventListener("click", () => this._stepBet(-1));
    plusBtn.addEventListener("click", () => this._stepBet(1));
    swapBtn.addEventListener("click", () => this.onAction("shuffle"));

    this.render();
  }

  _stepBet(delta) {
    if (this.state.processing) return;
    const idx = Math.max(0, this.bets.indexOf(this.state.bet));
    const nextIdx = Math.min(this.bets.length - 1, Math.max(0, idx + delta));
    this.state.bet = this.bets[nextIdx];
    if (this.elements.betValue) {
      this.elements.betValue.textContent = String(this.state.bet);
    }
  }

  render(matchedKeys = new Set()) {
    const gridEl = this.elements?.gridEl;
    if (!gridEl || this.destroyed) return;

    const cells = [];
    for (let r = 0; r < NUM_ROWS; r++) {
      for (let c = 0; c < NUM_COLS; c++) {
        const gemId = this.state.grid[r]?.[c];
        const sym = this.symbolMap[gemId] || GEM_TYPES[0];

        const cell = document.createElement("div");
        cell.className = "candy-cell";

        const gem = document.createElement("button");
        gem.type = "button";
        gem.className = "candy-gem";
        if (sym.type === "premium") gem.classList.add("premium");
        if (sym.type === "special") gem.classList.add("special");
        if (matchedKeys.has(`${r},${c}`)) gem.classList.add("match");
        if (
          this.state.selected &&
          this.state.selected.r === r &&
          this.state.selected.c === c
        ) {
          gem.classList.add("selected");
        }
        gem.style.background = `radial-gradient(circle at 30% 30%, ${sym.color}44, ${sym.color}18)`;
        gem.style.borderColor = `${sym.color}88`;
        gem.textContent = sym.emoji || "🍬";
        gem.setAttribute(
          "aria-label",
          `${sym.name || sym.id} at row ${r + 1} column ${c + 1}`,
        );
        gem.addEventListener("click", () => this.handleCellClick(r, c));

        cell.appendChild(gem);
        cells.push(cell);
      }
    }
    gridEl.replaceChildren(...cells);
  }

  async handleCellClick(r, c) {
    if (this.state.processing || this.destroyed) return;
    const prev = this.state.selected;
    if (!prev) {
      this.state.selected = { r, c };
      this.render();
      return;
    }
    if (prev.r === r && prev.c === c) {
      this.selected = null;
      this.state.selected = null;
      this.render();
      return;
    }

    const manhattan = Math.abs(prev.r - r) + Math.abs(prev.c - c);
    if (manhattan !== 1) {
      this.state.selected = { r, c };
      this.render();
      return;
    }

    this.selected = null;
      this.state.selected = null;
    await this._swapAndResolve(prev, { r, c });
  }

  async _swapAndResolve(a, b) {
    this.state.processing = true;
    this._setBusy(true);

    this._swapCells(a, b);
    this.render();
    await this._delay(SWAP_DURATION);

    const matches = this.findMatches();
    if (!matches.size) {
      this._swapCells(a, b);
      this.render();
      this._setStatus("No match on that swap — try adjacent candies.");
      this.state.processing = false;
      this._setBusy(false);
      return;
    }

    await this.resolveCascades(matches);
    this.state.processing = false;
    this._setBusy(false);
  }

  _swapCells(a, b) {
    const tmp = this.state.grid[a.r][a.c];
    this.state.grid[a.r][a.c] = this.state.grid[b.r][b.c];
    this.state.grid[b.r][b.c] = tmp;
  }

  findMatches() {
    const matched = new Set();
    for (let r = 0; r < NUM_ROWS; r++) {
      let run = 1;
      for (let c = 1; c <= NUM_COLS; c++) {
        const same =
          c < NUM_COLS && this.state.grid[r][c] === this.state.grid[r][c - 1];
        if (same) {
          run++;
        } else {
          if (run >= 3) {
            for (let k = c - run; k < c; k++) matched.add(`${r},${k}`);
          }
          run = 1;
        }
      }
    }
    for (let c = 0; c < NUM_COLS; c++) {
      let run = 1;
      for (let r = 1; r <= NUM_ROWS; r++) {
        const same =
          r < NUM_ROWS && this.state.grid[r][c] === this.state.grid[r - 1][c];
        if (same) {
          run++;
        } else {
          if (run >= 3) {
            for (let k = r - run; k < r; k++) matched.add(`${k},${c}`);
          }
          run = 1;
        }
      }
    }
    return matched;
  }

  async resolveCascades(initialMatches) {
    let matches = initialMatches;
    let totalWin = 0;
    this.combo = 0;
    this.state.combo = 0;

    while (matches.size > 0 && !this.destroyed) {
      this.combo++;
      this.state.combo = this.combo;
      const tierIdx = Math.min(
        2,
        Math.max(0, Math.floor((matches.size - 3) / 2)),
      );
      const mult = this.state.bet / 25;
      const roundWin = Math.round(
        (10 + matches.size * 5 + tierIdx * 15) * mult * this.combo,
      );
      totalWin += roundWin;

      this.render(matches);
      this._setStatus(`Combo x${this.combo}: +${roundWin} VC (demo)`);
      await this._delay(MATCH_DURATION);

      for (const key of matches) {
        const [r, c] = key.split(",").map(Number);
        this.state.grid[r][c] = null;
      }

      for (let c = 0; c < NUM_COLS; c++) {
        let writeRow = NUM_ROWS - 1;
        for (let r = NUM_ROWS - 1; r >= 0; r--) {
          if (this.state.grid[r][c] !== null) {
            this.state.grid[writeRow][c] = this.state.grid[r][c];
            if (writeRow !== r) this.state.grid[r][c] = null;
            writeRow--;
          }
        }
        for (let r = writeRow; r >= 0; r--) {
          this.state.grid[r][c] = this._randomGemId(this.combo >= 2);
        }
      }

      this.render();
      await this._delay(CASCADE_DURATION);
      matches = this.findMatches();
    }

    this.lastReward = totalWin;
    this.state.lastWin = totalWin;
    this.state.score += totalWin;
    this._showWin(totalWin);
    if (totalWin > 0) {
      this.gateway?.emitUI?.('vip:round', {
        gameId: 'candy-cluster',
        bet: this.state.bet || 25,
        payout: totalWin,
      });
    }
  }

  async onAction(act) {
    if (act === 'shuffle') {
      if (!this.state) {
        this.state = {
          balance: 0,
          bet: this.bets?.[0] || 25,
          processing: false,
          score: 0,
          lastWin: 0,
          grid: [],
          selected: null,
          combo: 0
        };
      }
      this.selected = null;
      this.state.selected = null;
      this.combo = 0;
      this.state.combo = 0;
      this.lastReward = 0;
      this.state.lastWin = 0;
      this.state.grid = this._createGrid();
      this._syncFlatGrid();
      this.gateway?.playSfx?.('click');
      this.render?.();
      this._setStatus?.('Grid shuffled — no VC awarded');
    } else if (act === 'swap' || act === 'primaryAction') {
      await this.shuffleBoard();
    }
  }

  onEvent(name, payload = {}) {
    if (name === 'game:action') {
      return this.onAction(payload?.action || 'shuffle', payload?.payload || {});
    }
    return undefined;
  }

  async shuffleBoard() {
    if (this.state.processing || this.destroyed) return;
    this.state.processing = true;
    this._setBusy(true);
    await this.onAction("shuffle");
    await this._delay(200);
    this.state.processing = false;
    this._setBusy(false);
  }

  _showWin(amount) {
    if (!this.elements.winDisplay || !this.elements.winText) return;
    this.elements.winText.textContent = `+${amount} VC`;
    this.elements.winDisplay.classList.toggle("visible", amount > 0);
  }

  _setStatus(text) {
    const statusEl =
      this.mountEl?.querySelector("#candy-status") || this.elements?.status;
    if (statusEl) statusEl.textContent = text;
  }

  _setBusy(busy) {
    if (this.elements.swapBtn) {
      this.elements.swapBtn.disabled = busy;
      this.elements.swapBtn.classList.toggle("processing", busy);
    }
  }

  async unmount() {
    this.destroy();
  }

  destroy() {
    this.destroyed = true;
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
    if (this.mountEl) this.mountEl.replaceChildren();
    this.container = null;
    this.elements = {};
  }
}
