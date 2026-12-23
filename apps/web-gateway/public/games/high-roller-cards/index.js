export function createCartridge(ctx = {}) {
  let root = null;
  let statusEl = null;
  let reels = ["7", "BAR", "GOLD"];

  function render() {
    if (!statusEl) return;
    statusEl.textContent = "High Roller Cards (VC Demo) — Reels: " + reels.join(" | ");
  }

  return {
    mount(container) {
      root = container;
      root.replaceChildren();

      const wrap = document.createElement("div");
      wrap.style.cssText = "padding:20px;border-radius:14px;background:#141821;color:#f4f6fa;border:1px solid rgba(229,184,92,0.35);max-width:680px;margin:0 auto;";

      const title = document.createElement("h2");
      title.textContent = "High Roller Cards";
      title.style.margin = "0 0 8px 0";

      const badge = document.createElement("div");
      badge.textContent = "VIRTUAL CREDITS ONLY · DEMO CARTRIDGE";
      badge.style.cssText = "font-size:11px;color:#e5b85c;margin-bottom:14px;";

      statusEl = document.createElement("div");
      statusEl.style.cssText = "padding:14px;border-radius:10px;background:#0b0e14;margin-bottom:14px;font-family:monospace;";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "Spin Demo (Space)";
      btn.style.cssText = "padding:10px 16px;border-radius:8px;border:0;background:#e5b85c;color:#111;font-weight:700;cursor:pointer;";
      btn.addEventListener("click", () => this.onEvent({ type: "spin" }));

      wrap.append(title, badge, statusEl, btn);
      root.append(wrap);
      render();
      ctx.gateway?.emit?.("game:mounted", { id: "high-roller-cards" });
    },
    onEvent(ev = {}) {
      if (ev.type === "spin" || ev.type === "primaryAction" || ev.key === " ") {
        const pool = ["7", "BAR", "BELL", "CHERRY", "GOLD", "CROWN"];
        reels = [
          pool[Math.floor(Math.random() * pool.length)],
          pool[Math.floor(Math.random() * pool.length)],
          pool[Math.floor(Math.random() * pool.length)]
        ];
        render();
      }
    },
    destroy() {
      if (root) root.replaceChildren();
      root = null;
      statusEl = null;
    }
  };
}