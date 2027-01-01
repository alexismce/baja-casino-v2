import { loadGameCatalog } from "./GameCatalog.js";
import { waitForAuthenticatedUser } from "./authGate.js";

const STORAGE_KEY = "baja_last_game_id";

function getCatalogContainer() {
  return document.getElementById("game-catalog");
}

function getStageContainer() {
  return document.getElementById("game-stage");
}

function setFloorActive(active) {
  const hero = document.getElementById("welcome-hero");
  const floor = document.getElementById("lounge-floor");
  if (hero && active) hero.classList.add("is-compact");
  if (floor && active) floor.classList.add("is-active");
}

function buildGameCard(game, onSelect) {
  const card = document.createElement("article");
  card.className = "catalog-card";
  card.dataset.gameId = game.id || "";

  const thumbUrl =
    game.thumb ||
    game.ui?.thumb ||
    "/assets/images_webp/lounge_hero_artwork_1796376654223.webp";
  const thumbWrap = document.createElement("div");
  thumbWrap.className = "catalog-card-thumb";

  const img = document.createElement("img");
  img.src = thumbUrl;
  img.alt = game.title || game.ui?.title || game.id || "Game";
  img.loading = "lazy";
  thumbWrap.append(img);

  const isDisabled = game.enabled === false;
  if (isDisabled) {
    card.classList.add("is-disabled");
    card.setAttribute("aria-disabled", "true");
    if (game.maintenanceMsg) card.title = game.maintenanceMsg;
  }

  const badge = document.createElement("span");
  const isDemo = Boolean(game.demoOnly);
  badge.className = isDisabled
    ? "badge badge-maintenance"
    : isDemo
      ? "badge badge-demo"
      : "badge badge-live";
  badge.textContent = isDisabled
    ? "Maintenance"
    : isDemo
      ? "VC Demo"
      : "VC Live";
  thumbWrap.append(badge);

  const body = document.createElement("div");
  body.className = "catalog-card-body";

  const title = document.createElement("h3");
  title.textContent = game.title || game.ui?.title || game.id || "Game";

  const meta = document.createElement("span");
  meta.className = "catalog-meta";
  if (isDisabled) {
    meta.textContent =
      game.maintenanceMsg || "Temporarily offline for maintenance";
  } else {
    const category = String(
      game.category ||
        game.ui?.category ||
        (game.id === "poker" ? "tables" : "slots"),
    );
    const tag = game.ui?.tag ? ` · ${game.ui.tag}` : "";
    meta.textContent = `${category.toUpperCase()}${tag}`;
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn btn-secondary catalog-card-action";
  btn.textContent = isDisabled ? "Maintenance" : isDemo ? "Play Demo" : "Play";
  btn.disabled = isDisabled;
  btn.addEventListener("click", () => {
    if (isDisabled) return;
    onSelect(game);
  });

  body.append(title, meta, btn);
  card.append(thumbWrap, body);
  return card;
}

export async function initSuiteShell() {
  const listEl = getCatalogContainer();
  if (!listEl || listEl.dataset.initialized === "true") return;
  listEl.dataset.initialized = "true";

  const searchInput = document.getElementById("catalog-search");
  const filterButtons = [
    ...document.querySelectorAll(".filter-chip[data-filter]"),
  ];
  const rawUrlFilter = (
    new URLSearchParams(window.location.search).get("filter") || ""
  ).toLowerCase();
  let activeFilter =
    rawUrlFilter === "mesas" || rawUrlFilter === "tables"
      ? "tables"
      : rawUrlFilter === "slots" ||
          rawUrlFilter === "demo" ||
          rawUrlFilter === "instant"
        ? rawUrlFilter
        : "all";
  filterButtons.forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.filter === activeFilter);
  });
  let games = [];

  try {
    await waitForAuthenticatedUser();
    const registry = await loadGameCatalog({
      fetchFn: (url, opts) =>
        fetch(url, { ...opts, credentials: "same-origin" }),
    });
    games = typeof registry.list === "function" ? registry.list() : [];
  } catch {
    games = [];
  }

  const selectGame = (game) => {
    if (!game?.id) return;
    try {
      localStorage.setItem(STORAGE_KEY, game.id);
    } catch {}
    setFloorActive(true);

    if (
      window.BajaGameHost &&
      typeof window.BajaGameHost.mount === "function"
    ) {
      window.BajaGameHost.mount(game.id);
      return;
    }

    const stage = getStageContainer();
    if (stage) {
      window.dispatchEvent(
        new CustomEvent("baja:select-game", {
          detail: { gameId: game.id, game },
        }),
      );
      return;
    }

    window.location.href = `/?game=${encodeURIComponent(game.id)}`;
  };

  const render = () => {
    const q = (searchInput?.value || "").trim().toLowerCase();
    const filtered = games.filter((g) => {
      const cat = String(
        g.category || g.ui?.category || (g.id === "poker" ? "tables" : "slots"),
      ).toLowerCase();
      const matchesFilter =
        activeFilter === "all" ||
        (activeFilter === "slots" && cat.includes("slot")) ||
        (activeFilter === "tables" &&
          (cat.includes("table") || g.id === "poker")) ||
        (activeFilter === "instant" &&
          (cat.includes("instant") ||
            cat.includes("match3") ||
            cat.includes("arcade"))) ||
        (activeFilter === "demo" && Boolean(g.demoOnly));
      const haystack =
        `${g.id || ""} ${g.title || ""} ${g.ui?.tag || ""} ${cat}`.toLowerCase();
      return matchesFilter && (!q || haystack.includes(q));
    });

    listEl.replaceChildren();
    if (filtered.length === 0) {
      const empty = document.createElement("p");
      empty.className = "catalog-empty";
      empty.textContent =
        games.length === 0
          ? "Unable to load game catalog."
          : "No games match this filter.";
      listEl.appendChild(empty);
      return;
    }

    for (const g of filtered) {
      listEl.appendChild(buildGameCard(g, selectGame));
    }
  };

  for (const btn of filterButtons) {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.filter || "all";
      for (const b of filterButtons) b.classList.toggle("is-active", b === btn);
      render();
    });
  }

  let searchRenderFrame = 0;
  searchInput?.addEventListener("input", () => {
    if (searchRenderFrame) return;
    searchRenderFrame = window.requestAnimationFrame(() => {
      searchRenderFrame = 0;
      render();
    });
  });
  render();
}
