/* ==========================================================================
   Baja Casino v2 — Modern UI Core
   ========================================================================== */

import { loadGameCatalog } from "../core/GameCatalog.js";
import { createGameRegistry } from "../core/GameRegistry.js";
import { WalletStore } from "../core/WalletStore.js";
import { EventBus } from "../core/EventBus.js";
import { waitForAuthenticatedUser } from "../core/authGate.js";

export class ModernUICore {
  constructor() {
    this.eventBus = window.eventBus ?? new EventBus();
    this.walletStore = window.walletStore ?? new WalletStore(this.eventBus);
    this.registry = createGameRegistry();
    this.loader = null;
    this.gameHost = null;
    this.currentGameId = null;
    this.balance = 1000;
    this.isSocialOpen = false;
    this.isGameStageOpen = false;
    this.isSoundMuted = false;
    this.games = [];
    this.activeFilter = "all";
    this.searchTerm = "";
    this.selectedBet = 10;
    this._cleanups = [];
    this._eventsBound = false;
    this._destroyed = false;
  }

  ownCleanup(cleanup) {
    if (typeof cleanup === "function") this._cleanups.push(cleanup);
    return cleanup;
  }

  listen(target, eventName, handler, options) {
    if (!target?.addEventListener) return;
    target.addEventListener(eventName, handler, options);
    this.ownCleanup(() =>
      target.removeEventListener(eventName, handler, options),
    );
  }

  async init() {
    if (this._initializing || this._initialized || this._destroyed) return;
    this._initializing = true;
    try {
      this.bindElements();
      this.bindEvents();
      await waitForAuthenticatedUser();
      this.setupWalletSync();
      await this.loadCatalog();
      this.setupGameHost();
      this.initSocialDrawer();
      const rawUrlFilter = (
        new URLSearchParams(window.location.search).get("filter") || ""
      ).toLowerCase();
      if (rawUrlFilter === "tables" || rawUrlFilter === "mesas") {
        this.activeFilter = "tables";
      } else if (rawUrlFilter === "slots" || rawUrlFilter === "instant") {
        this.activeFilter = rawUrlFilter;
      }
      if (this.el.categoryPills) {
        for (const el of this.el.categoryPills.querySelectorAll("[data-cat]")) {
          el.classList.toggle("active", el.dataset.cat === this.activeFilter);
        }
      }
      this.renderGames();
      this._initialized = true;

      const requestedGame = new URLSearchParams(window.location.search).get(
        "game",
      );
      if (requestedGame) {
        void this.mountGame(requestedGame);
      }
    } finally {
      this._initializing = false;
    }
  }

  bindElements() {
    this.el = {
      gameGrid: document.getElementById("game-grid"),
      categoryPills: document.getElementById("category-pills"),
      gameSearch: document.getElementById("game-search"),
      gameCount: document.getElementById("game-count"),
      statTotal: document.getElementById("stat-total"),
      vcBalance: document.getElementById("vc-balance"),
      btnSocial: document.getElementById("btn-social"),
      btnCloseSocial: document.getElementById("btn-close-social"),
      btnTryDemo: document.getElementById("btn-try-demo"),
      btnGameSound: document.getElementById("btn-game-sound"),
      btnGameHelp: document.getElementById("btn-game-help"),
      socialDrawer: document.getElementById("social-drawer"),
      tabButtons: document.querySelectorAll("[data-tab]"),
      tabContents: document.querySelectorAll(".social-drawer-content"),
      playerList: document.getElementById("player-list"),
      chatMessages: document.getElementById("chat-messages"),
      chatInput: document.getElementById("chat-input"),
      btnChatSend: document.getElementById("btn-chat-send"),
      gameStageOverlay: document.getElementById("game-stage-overlay"),
      btnBackToLobby: document.getElementById("btn-back-to-lobby"),
      gameContent: document.getElementById("game-content"),
      currentGameTitle: document.getElementById("current-game-title"),
      gameVcBalance: document.getElementById("game-vc-balance"),
      betControl: document.getElementById("bet-control"),
      btnPrimaryAction: document.getElementById("btn-primary-action"),
    };
  }

  bindEvents() {
    if (this._eventsBound) return;
    this._eventsBound = true;

    this.listen(this.el.categoryPills, "click", (ev) => {
      const btn = ev.target.closest("[data-cat]");
      if (!btn) return;
      this.activeFilter = btn.dataset.cat;
      for (const el of this.el.categoryPills.querySelectorAll("[data-cat]")) {
        el.classList.toggle("active", el === btn);
      }
      this.renderGames();
    });

    let searchRenderFrame = 0;
    this.listen(this.el.gameSearch, "input", () => {
      this.searchTerm = this.el.gameSearch.value.trim().toLowerCase();
      if (searchRenderFrame) return;
      searchRenderFrame = window.requestAnimationFrame(() => {
        searchRenderFrame = 0;
        this.renderGames();
      });
    });
    this.ownCleanup(() => {
      if (searchRenderFrame) window.cancelAnimationFrame(searchRenderFrame);
      searchRenderFrame = 0;
    });

    if (this.el.btnSocial && this.el.btnSocial.dataset.bound !== "pageShell") {
      this.listen(this.el.btnSocial, "click", () => this.toggleSocial());
    }
    this.listen(this.el.btnCloseSocial, "click", () => this.closeSocial());
    this.listen(
      this.el.btnTryDemo,
      "click",
      () => void this.mountGame("sun-stone"),
    );

    this.listen(this.el.btnGameSound, "click", () => {
      this.isSoundMuted = !this.isSoundMuted;
      this.el.btnGameSound.setAttribute(
        "aria-pressed",
        String(this.isSoundMuted),
      );
      window.dispatchEvent(
        new CustomEvent("bc:sound-mute", {
          detail: { muted: this.isSoundMuted },
        }),
      );
      this.showToast(
        this.isSoundMuted ? "Sound muted" : "Sound enabled",
        "info",
      );
    });

    this.listen(this.el.btnGameHelp, "click", () => {
      this.showToast(
        "Virtual Credits demo mode — select a bet and press play.",
        "info",
      );
    });

    for (const btn of this.el.tabButtons) {
      this.listen(btn, "click", () => {
        const tab = btn.dataset.tab;
        for (const b of this.el.tabButtons) {
          b.classList.toggle("active", b === btn);
        }
        for (const content of this.el.tabContents) {
          content.classList.toggle("active", content.id === `tab-${tab}`);
        }
      });
    }

    this.listen(this.el.btnChatSend, "click", () => this.sendChatMessage());
    this.listen(this.el.chatInput, "keydown", (e) => {
      if (e.key === "Enter") this.sendChatMessage();
    });

    this.listen(
      this.el.btnBackToLobby,
      "click",
      () => void this.closeGameStage(),
    );

    this.listen(document, "keydown", (e) => {
      if (e.key !== "Escape") return;
      if (this.isSocialOpen) {
        this.closeSocial();
      } else if (this.isGameStageOpen) {
        void this.closeGameStage();
      }
    });
  }

  async destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    try {
      await this.gameHost?.unmount?.();
    } finally {
      for (const cleanup of this._cleanups.splice(0)) cleanup();
      this._eventsBound = false;
      this._initialized = false;
      this._walletSyncBound = false;
      this._gameHostBound = false;
    }
  }

  async loadCatalog() {
    try {
      const registry = await loadGameCatalog({
        fetchFn: (url, opts) =>
          fetch(url, { ...opts, credentials: "same-origin" }),
      });
      const entries = registry.list();
      for (const entry of entries) {
        this.registry.register(entry, { replace: true });
      }
      this.games = entries;
      this.updateStats();
    } catch (err) {
      console.warn("Catalog load failed, using fallback", err);
      this.games = [
        {
          id: "sun-stone",
          title: "Tenochtitlan: Sun Stone",
          category: "slots",
          demoOnly: true,
          thumb: "/assets/images_webp/slot_backdrop_aztec_1796861336716.webp",
        },
        {
          id: "candy-cluster",
          title: "Candy Cluster",
          category: "match3",
          demoOnly: true,
          thumb: "/assets/images_webp/slot_backdrop_cosmic_1797573714092.webp",
        },
        {
          id: "vault-777",
          title: "Lounge Vault 777",
          category: "slots",
          demoOnly: true,
          thumb: "/assets/images_webp/slot_machine_cyber_1796377270648.webp",
        },
        {
          id: "blackjack-classic",
          title: "Blackjack Classic",
          category: "tables",
          demoOnly: true,
          thumb: "/assets/images_webp/art_blackjack_felt_1796376654523.webp",
        },
      ];
      this.updateStats();
    }
  }

  updateStats() {
    if (this.el.statTotal)
      this.el.statTotal.textContent = String(this.games.length);
    if (this.el.gameCount)
      this.el.gameCount.textContent = `${this.games.length} games`;
  }
}
