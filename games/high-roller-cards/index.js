export function createCartridge(ctx = {}) {
  let root = null;
  let statusEl = null;
  let reels = ["7", "BAR", "GOLD"];

  function render() {
    if (!statusEl) return;
    statusEl.textContent = "High Roller Cards (VC Demo) — Reels: " + reels.join(" | ");
  }

  function spin() {
    const pool = ["7", "BAR", "BELL", "CHERRY", "GOLD", "CROWN"];
    reels = [
      pool[Math.floor(Math.random() * pool.length)],
      pool[Math.floor(Math.random() * pool.length)],
      pool[Math.floor(Math.random() * pool.length)]
    ];
    render();
  }

  return {
    mount(container) {
      root = container;
      root.replaceChildren();

      const wrap = document.createElement("div");
      wrap.className = "demo-cartridge-wrap";

      const heading = document.createElement("h2");
      heading.className = "demo-cartridge-title";
      heading.textContent = "High Roller Cards";

      const badge = document.createElement("div");
      badge.className = "demo-cartridge-badge";
      badge.textContent = "VIRTUAL CREDITS ONLY · DEMO CARTRIDGE";

      statusEl = document.createElement("div");
      statusEl.className = "demo-cartridge-status";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "demo-cartridge-btn";
      btn.textContent = "Spin Demo (Space)";
      btn.addEventListener("click", spin);

      wrap.append(heading, badge, statusEl, btn);
      root.append(wrap);
      render();
      ctx.gateway?.emit?.("game:mounted", { id: "high-roller-cards" });
    },
    onAction() {
      spin();
    },
    onEvent(name, ev = {}) {
      if (name === "game:action" || name?.type === "spin" || name?.type === "primaryAction" || name?.key === " " || ev.type === "spin" || ev.type === "primaryAction" || ev.key === " ") {
        spin();
      }
    },
    async unmount() {
      this.destroy();
    },
    destroy() {
      if (root) root.replaceChildren();
      root = null;
      statusEl = null;
    }
  };
}
