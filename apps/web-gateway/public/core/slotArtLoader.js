(async function loadSlotArt() {
  try {
    const res = await fetch("/assets/lounge-kit/slot-art-map.json", { cache: "no-store" });
    if (!res.ok) return;
    const map = await res.json();

    const page = (window.location.pathname.split("/").pop() || "lobby").replace(".html", "");
    const bg = map.pageBackgrounds?.[page];
    if (bg) {
      document.body.style.backgroundImage = `linear-gradient(rgba(9,11,15,0.72), rgba(9,11,15,0.88)), url("${bg}")`;
      document.body.style.backgroundSize = "cover";
      document.body.style.backgroundPosition = "center";
      document.body.style.backgroundAttachment = "fixed";
    }

    const banner = map.banners?.[page];
    if (banner && !document.getElementById("lounge-hero-banner")) {
      const el = document.createElement("div");
      el.id = "lounge-hero-banner";
      el.style.cssText = `height:160px;margin:16px auto;max-width:1200px;border-radius:14px;background:linear-gradient(90deg,rgba(9,11,15,0.65),rgba(9,11,15,0.15)),url("${banner}") center/cover no-repeat;border:1px solid rgba(224,177,90,0.45);`;
      document.body.prepend(el);
    }

    const cards = [...document.querySelectorAll("[data-game-id], .game-card, .slot-card")];
    (map.slotVariants || []).forEach((v, idx) => {
      const card = cards[idx];
      if (!card) return;
      const img = card.querySelector("img");
      if (img) {
        img.src = v.thumb;
        img.alt = v.name;
      } else {
        card.style.backgroundImage = `linear-gradient(rgba(9,11,15,0.35), rgba(9,11,15,0.82)), url("${v.thumb}")`;
        card.style.backgroundSize = "cover";
        card.style.backgroundPosition = "center";
      }
    });
  } catch {}
})();