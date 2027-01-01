/* ==========================================================================
   Baja Casino v2 — Modern UI Game Host
   ========================================================================== */

import { createGameLoader } from "../core/GameLoader.js";
import { createGameHost } from "../core/GameHost.js";

export function normalizeGameBalance(balance) {
  return Number.isSafeInteger(balance) && balance >= 0 ? balance : 1000;
}

export class ModernUIGame {
  setupGameHost() {
    if (this._gameHostBound) return;
    this._gameHostBound = true;

    const baseLoader = createGameLoader({
      doc: document,
      factories: window.__bajaGameFactories ?? null,
    });

    this.gameHost = createGameHost({
      registry: this.registry,
      eventBus: this.eventBus,
      rootEl: this.el.gameContent,
      loader: async (manifest) => {
        this.loadCartridgeStylesheet(manifest);
        this.updateDockForGame(manifest);
        return baseLoader(manifest);
      },
    });

    this.ownCleanup(
      this.eventBus.on("game:mounted", (payload) => {
        this.currentGameId = payload.gameId;
        this.openGameStage(payload);
      }),
    );

    this.ownCleanup(
      this.eventBus.on("game:unmounted", () => {
        this.currentGameId = null;
        this.clearGameDockBindings();
        document
          .querySelectorAll("link[data-cartridge-style]")
          .forEach((link) => link.remove());
        this.hideGameStage();
      }),
    );

    this.ownCleanup(
      this.eventBus.on("game:error", () => {
        this.showToast("Failed to load game", "error");
      }),
    );

    window.GameRegistry = this.registry;
    window.GameHost = this.gameHost;

    window.BajaGameHost = Object.freeze({
      mount: (gameId) => {
        if (typeof gameId !== "string" || !gameId.trim()) return;
        this.mountGame(gameId);
      },
    });
    this.ownCleanup(() => this.clearGameDockBindings());
  }

  loadCartridgeStylesheet(manifest) {
    if (!manifest?.id || manifest.stylesheet !== "./theme.css") return;
    const version =
      typeof manifest.assetVersion === "string" && manifest.assetVersion.trim()
        ? `?v=${encodeURIComponent(manifest.assetVersion.trim())}`
        : "";
    const href = `/games/${encodeURIComponent(manifest.id)}/theme.css${version}`;
    const stylesheetLinks = [
      ...document.querySelectorAll("link[data-cartridge-style]"),
    ];
    const existing = stylesheetLinks.find(
      (link) => link.dataset.cartridgeStyle === manifest.id,
    );

    for (const link of stylesheetLinks) {
      if (link !== existing) link.remove();
    }
    if (existing) {
      if (existing.getAttribute("href") === href) return;
      existing.remove();
    }

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.cartridgeStyle = manifest.id;
    document.head.append(link);
  }

  setupWalletSync() {
    if (this._walletSyncBound) return;
    this._walletSyncBound = true;
    const storedBal = this.walletStore?.getBalance?.();
    if (Number.isSafeInteger(storedBal) && storedBal >= 0) {
      this.balance = storedBal;
      this.updateWalletDisplay();
    }
    this.ownCleanup(
      this.eventBus.on("wallet:sync", (payload) => {
        if (
          typeof payload?.balance === "number" &&
          Number.isFinite(payload.balance)
        ) {
          this.balance = payload.balance;
          this.updateWalletDisplay();
          window.dispatchEvent(
            new CustomEvent("bc:wallet-refresh", {
              detail: { balance: payload.balance },
            }),
          );
        }
      }),
    );

    this.ownCleanup(
      this.eventBus.on("vip:round", async (payload) => {
        if (!window.__bcAuthenticatedUser || !payload?.gameId) return;
        try {
          const res = await fetch("/api/vip/record", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
              gameId: payload.gameId,
              bet: Math.max(1, Math.floor(Number(payload.bet) || 10)),
              payout: Math.max(0, Math.floor(Number(payload.payout) || 0)),
            }),
          });
          if (!res.ok) return;
          const data = await res.json();
          if (data?.tierUp) {
            this.showToast(
              `VIP Tier Up: ${data.tierUp.name}! (${Math.round(data.tierUp.cashbackRate * 100)}% cashback · +${data.tierUp.tierBonusVC.toLocaleString()} VC bonus)`,
              "success",
            );
          }
          if (Array.isArray(data?.newlyUnlockedBadges)) {
            for (const badge of data.newlyUnlockedBadges) {
              this.showToast(
                `Badge Unlocked: ${badge.icon} ${badge.name}`,
                "success",
              );
            }
          }
        } catch {
          // Non-fatal: VIP sync failures should never interrupt gameplay
        }
      }),
    );
  }

  async mountGame(gameId) {
    if (!window.__bcAuthenticatedUser) {
      return;
    }
    try {
      this.closeSocial();
      if (!this.registry.has(gameId)) {
        this.showToast(`Game unavailable: ${gameId}`, "error");
        return;
      }
      // Check live admin status so power-switch changes enforce immediately across open tabs
      try {
        const statusRes = await fetch("/api/games/status", {
          credentials: "include",
          cache: "no-store",
        });
        if (statusRes.ok) {
          const statusData = await statusRes.json();
          const live = statusData?.games?.[gameId];
          if (live && live.enabled === false) {
            this.showToast(
              live.maintenanceMsg ||
                `${live.title || gameId} is temporarily disabled by an administrator.`,
              "info",
            );
            return;
          }
        }
      } catch {
        // Proceed with cached manifest when status check is unreachable
      }
      const gateway = {
        emitUI: (eventName, payload) => {
          this.eventBus.emit(eventName, payload);
        },
        emit: (eventName, payload) => {
          this.eventBus.emit(eventName, payload);
        },
      };
      await this.gameHost.load(gameId, {
        balance: normalizeGameBalance(this.balance),
        gateway,
      });
    } catch (err) {
      console.error("Failed to mount game", err);
      this.showToast("Failed to load game", "error");
    }
  }

  openGameStage(payload) {
    if (this.el.gameStageOverlay) {
      this.el.gameStageOverlay.classList.remove("hidden");
    }
    const stageContainer = document.getElementById("game-stage-container");
    if (stageContainer && payload?.gameId) {
      stageContainer.dataset.activeGame = payload.gameId;
    }
    const manifest = payload?.gameId ? this.registry.get(payload.gameId) : null;
    if (this.el.currentGameTitle) {
      this.el.currentGameTitle.textContent =
        manifest?.title || payload?.gameId || "Game";
    }
    this.updateWalletDisplay();
    this.isGameStageOpen = true;
  }

  hideGameStage() {
    if (this.el.gameStageOverlay) {
      this.el.gameStageOverlay.classList.add("hidden");
    }
    const stageContainer = document.getElementById("game-stage-container");
    if (stageContainer) {
      delete stageContainer.dataset.activeGame;
    }
    this.isGameStageOpen = false;
  }

  async closeGameStage() {
    this.hideGameStage();
    try {
      if (this.gameHost && this.currentGameId) {
        await this.gameHost.unmount();
      }
    } finally {
      this.currentGameId = null;
      this.clearGameDockBindings();
      document
        .querySelectorAll("link[data-cartridge-style]")
        .forEach((link) => link.remove());
      this.el.gameContent?.replaceChildren();
    }
  }

  clearGameDockBindings() {
    if (this._dockBetSyncHandler) {
      window.removeEventListener("cartridge:bet", this._dockBetSyncHandler);
      this._dockBetSyncHandler = null;
    }
    if (this.el?.btnPrimaryAction) this.el.btnPrimaryAction.onclick = null;
  }

  updateDockForGame(manifest) {
    if (!this.el.betControl || !this.el.btnPrimaryAction) return;

    this.clearGameDockBindings();
    this.el.betControl.replaceChildren();
    const bets = manifest.economy?.availableBets || [10, 25, 50, 100, 250];
    const defaultBet = bets.includes(manifest.economy?.defaultBet)
      ? manifest.economy.defaultBet
      : bets[0];

    const setActiveChip = (amount) => {
      for (const c of this.el.betControl.querySelectorAll(".bet-chip")) {
        c.classList.toggle("active", Number(c.dataset.bet) === amount);
      }
      this.selectedBet = amount;
    };

    for (const bet of bets) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `bet-chip ${manifest.demoOnly ? "demo" : ""}`;
      chip.dataset.bet = String(bet);
      chip.textContent = String(bet);
      chip.addEventListener("click", () => {
        setActiveChip(bet);
        this.gameHost.dispatchEvent("game:action", {
          action: "bet",
          payload: { bet },
          source: "dock",
        });
        window.dispatchEvent(
          new CustomEvent("cartridge:bet", {
            detail: { gameId: manifest.id, bet },
          }),
        );
      });
      if (bet === defaultBet) {
        chip.classList.add("active");
        this.selectedBet = bet;
      }
      this.el.betControl.appendChild(chip);
    }

    this._dockBetSyncHandler = (ev) => {
      if (ev?.detail?.gameId && ev.detail.gameId !== manifest.id) return;
      const nextBet = Number(ev?.detail?.bet);
      if (Number.isFinite(nextBet) && bets.includes(nextBet)) {
        setActiveChip(nextBet);
      }
    };
    window.addEventListener("cartridge:bet", this._dockBetSyncHandler);

    if (this.el.btnPrimaryAction) {
      const primaryAction =
        manifest.ui?.primaryAction || manifest.primaryAction || "play";
      this.el.btnPrimaryAction.textContent = primaryAction.toUpperCase();
      this.el.btnPrimaryAction.onclick = () => {
        if (!this.selectedBet) this.selectedBet = defaultBet;
        this.gameHost.dispatchEvent("game:action", {
          action: primaryAction,
          payload: { bet: this.selectedBet },
          source: "click",
        });
      };
    }
  }

  showToast(message, type = "info") {
    let container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      container.className = "toast-container";
      document.body.append(container);
    }
    if (!this._toastTimers) {
      this._toastTimers = new Map();
      this.ownCleanup(() => {
        for (const timer of this._toastTimers.values()) clearTimeout(timer);
        this._toastTimers.clear();
        container.replaceChildren();
      });
    }

    while (container.children.length >= 3) {
      const oldest = container.firstElementChild;
      const timer = this._toastTimers.get(oldest);
      if (timer) clearTimeout(timer);
      this._toastTimers.delete(oldest);
      oldest?.remove();
    }
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.setAttribute("role", "status");

    const msg = document.createElement("span");
    msg.className = "toast-message";
    msg.textContent = message;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "toast-close";
    closeBtn.setAttribute("aria-label", "Dismiss notification");
    closeBtn.textContent = "×";

    let timer = null;
    const dismiss = () => {
      if (timer) clearTimeout(timer);
      this._toastTimers.delete(toast);
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 200);
    };

    closeBtn.addEventListener("click", dismiss);
    toast.append(msg, closeBtn);
    container.append(toast);

    timer = setTimeout(dismiss, 3500);
    this._toastTimers.set(toast, timer);
  }
}
