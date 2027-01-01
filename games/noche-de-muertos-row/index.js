const SYMBOLS = ["Catrina", "Charro", "Agave", "Azteca", "Mariachi", "Jade"];

export default function mount(container, ctx = {}) {
  if (!container) return { destroy() {} };
  container.innerHTML = "";

  const root = document.createElement("section");
  root.className = "mx-cabinet";
  root.innerHTML = `
    <header class="mx-topbar">
      <div>
        <strong>Noche de Muertos</strong>
        <div style="font-size:12px;opacity:.75;">VERTICAL LEVER SLOT - CEMPASUCHIL & CATRINA - VC DEMO</div>
      </div>
      <div data-role="status">VC Demo Ready</div>
    </header>
    <div class="mx-grid" data-role="grid"></div>
    <div class="mx-controls">
      <div data-role="msg">Jala la palanca vertical o presiona SPIN.</div>
      <button type="button" class="mx-spin-btn" data-role="spin">SPIN</button>
    </div>
    <button type="button" class="mx-lever-vertical" aria-label="Pull vertical lever" data-role="lever">
      <span class="mx-lever-knob"></span>
      <span class="mx-lever-shaft"></span>
    </button>
  `;

  const grid = root.querySelector('[data-role="grid"]');
  const msg = root.querySelector('[data-role="msg"]');
  const lever = root.querySelector('[data-role="lever"]');
  const spinBtn = root.querySelector('[data-role="spin"]');

  const renderBoard = () => {
    grid.innerHTML = "";
    for (let i = 0; i < 15; i++) {
      const sym = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];
      const cell = document.createElement("div");
      cell.className = "mx-cell";
      cell.textContent = sym;
      grid.appendChild(cell);
    }
  };

  const triggerSpin = () => {
    lever.classList.add("is-pulled");
    renderBoard();
    msg.textContent = "Tirada completada (modo VC demo).";
    ctx.gateway?.emit?.("game:spin", { gameId: "noche-de-muertos-row" });
    setTimeout(() => lever.classList.remove("is-pulled"), 260);
  };

  spinBtn.addEventListener("click", triggerSpin);
  lever.addEventListener("click", triggerSpin);
  renderBoard();
  container.appendChild(root);

  return {
    onAction(action) {
      if (action === "spin" || action === "primaryAction") triggerSpin();
    },
    destroy() {
      spinBtn.removeEventListener("click", triggerSpin);
      lever.removeEventListener("click", triggerSpin);
      container.innerHTML = "";
    }
  };
}
