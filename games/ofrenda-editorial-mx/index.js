const SYMBOLS = ["Catrina", "Charro", "Agave", "Azteca", "Mariachi", "Jade"];

export default function mount(container, ctx = {}) {
  if (!container) return { destroy() {} };
  container.replaceChildren();

  const root = document.createElement("section");
  root.className = "mx-cabinet";

  const header = document.createElement("header");
  header.className = "mx-topbar";

  const titleWrap = document.createElement("div");
  const titleEl = document.createElement("strong");
  titleEl.textContent = "ofrenda-editorial-mx";
  const subEl = document.createElement("div");
  subEl.style.fontSize = "12px";
  subEl.style.opacity = ".75";
  subEl.textContent = "VERTICAL LEVER SLOT - VC DEMO";
  titleWrap.append(titleEl, subEl);

  const statusEl = document.createElement("div");
  statusEl.textContent = "VC Demo Ready";
  header.append(titleWrap, statusEl);

  const grid = document.createElement("div");
  grid.className = "mx-grid";

  const controls = document.createElement("div");
  controls.className = "mx-controls";

  const msg = document.createElement("div");
  msg.textContent = "Jala la palanca vertical o presiona SPIN.";

  const spinBtn = document.createElement("button");
  spinBtn.type = "button";
  spinBtn.className = "mx-spin-btn";
  spinBtn.textContent = "SPIN";
  controls.append(msg, spinBtn);

  const lever = document.createElement("button");
  lever.type = "button";
  lever.className = "mx-lever-vertical";
  lever.setAttribute("aria-label", "Pull vertical lever");

  const knob = document.createElement("span");
  knob.className = "mx-lever-knob";
  const shaft = document.createElement("span");
  shaft.className = "mx-lever-shaft";
  lever.append(knob, shaft);

  root.append(header, grid, controls, lever);

  const renderBoard = () => {
    grid.replaceChildren();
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
    ctx.gateway?.emit?.("game:spin", { gameId: "ofrenda-editorial-mx" });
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
      container.replaceChildren();
    }
  };
}