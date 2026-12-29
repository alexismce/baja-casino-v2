/* ==========================================================================
   Baja Casino v2 — Modern UI Game Host
   ========================================================================== */

import { createGameLoader } from '../core/GameLoader.js';
import { createGameHost } from '../core/GameHost.js';

export class ModernUIGame {
  setupGameHost() {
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
        const cartridge = await baseLoader(manifest);
        if (cartridge) return cartridge;
        return {
          manifest,
          async mount(container) {
            container.replaceChildren();
            const msg = document.createElement('p');
            msg.textContent = `${manifest.title || manifest.id} — Demo cartridge`;
            container.append(msg);
          },
          async unmount() {},
          onAction() {},
        };
      },
    });

    this.eventBus.on('game:mounted', (payload) => {
      this.currentGameId = payload.gameId;
      this.openGameStage(payload);
    });

    this.eventBus.on('game:unmounted', () => {
      this.currentGameId = null;
      this.hideGameStage();
    });

    this.eventBus.on('game:error', () => {
      this.showToast('Failed to load game', 'error');
    });

    window.GameRegistry = this.registry;
    window.GameHost = this.gameHost;

    window.BajaGameHost = Object.freeze({
      mount: (gameId) => {
        if (typeof gameId !== 'string' || !gameId.trim()) return;
        this.mountGame(gameId);
      },
    });
  }

  loadCartridgeStylesheet(manifest) {
    if (!manifest?.id || manifest.stylesheet !== './theme.css') return;
    const href = `/games/${encodeURIComponent(manifest.id)}/theme.css`;
    const existing = document.querySelector(`link[data-cartridge-style="${manifest.id}"]`);
    if (existing) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.dataset.cartridgeStyle = manifest.id;
    document.head.append(link);
  }

  setupWalletSync() {
    this.eventBus.on('wallet:sync', (payload) => {
      if (typeof payload.balance === 'number') {
        this.balance = payload.balance;
        this.updateWalletDisplay();
      }
    });
  }

  async ensureGameRegistered(gameId) {
    if (this.registry.has(gameId)) return true;
    if (gameId !== 'sun-stone') return false;
    try {
      const res = await fetch('/games/sun-stone/manifest.json', { credentials: 'same-origin' });
      if (!res.ok) return false;
      const manifest = await res.json();
      this.registry.register(manifest, { replace: true });
      return true;
    } catch {
      return false;
    }
  }

  async mountGame(gameId) {
    try {
      this.closeSocial();
      const available = await this.ensureGameRegistered(gameId);
      if (!available) {
        this.showToast(`Game unavailable: ${gameId}`, 'error');
        return;
      }
      const gateway = {
        emitUI: (eventName, payload) => {
          this.eventBus.emit(eventName, payload);
        },
        emit: (eventName, payload) => {
          this.eventBus.emit(eventName, payload);
        },
      };
      await this.gameHost.load(gameId, { balance: this.balance || 1000, gateway });
    } catch (err) {
      console.error('Failed to mount game', err);
      this.showToast('Failed to load game', 'error');
    }
  }

  openGameStage(payload) {
    if (this.el.gameStageOverlay) {
      this.el.gameStageOverlay.classList.remove('hidden');
    }
    const manifest = payload?.gameId ? this.registry.get(payload.gameId) : null;
    if (this.el.currentGameTitle) {
      this.el.currentGameTitle.textContent = manifest?.title || payload?.gameId || 'Game';
    }
    this.updateWalletDisplay();
    this.isGameStageOpen = true;
  }

  hideGameStage() {
    if (this.el.gameStageOverlay) {
      this.el.gameStageOverlay.classList.add('hidden');
    }
    this.isGameStageOpen = false;
  }

  async closeGameStage() {
    this.hideGameStage();
    if (this.gameHost && this.currentGameId) {
      await this.gameHost.unmount();
    }
  }

  updateDockForGame(manifest) {
    if (!this.el.betControl || !this.el.btnPrimaryAction) return;

    this.el.betControl.replaceChildren();
    const bets = manifest.economy?.availableBets || [10, 25, 50, 100, 250];

    for (const bet of bets) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `bet-chip ${manifest.demoOnly ? 'demo' : ''}`;
      chip.textContent = String(bet);
      chip.addEventListener('click', () => {
        for (const c of this.el.betControl.querySelectorAll('.bet-chip')) {
          c.classList.remove('active');
        }
        chip.classList.add('active');
        this.selectedBet = bet;
      });
      if (bet === bets[0]) {
        chip.classList.add('active');
        this.selectedBet = bet;
      }
      this.el.betControl.appendChild(chip);
    }

    if (this.el.btnPrimaryAction) {
      const primaryAction = manifest.ui?.primaryAction || manifest.primaryAction || 'play';
      this.el.btnPrimaryAction.textContent = primaryAction.toUpperCase();
      this.el.btnPrimaryAction.onclick = () => {
        if (!this.selectedBet) this.selectedBet = bets[0];
        this.gameHost.dispatchEvent('game:action', {
          action: primaryAction,
          payload: { bet: this.selectedBet },
          source: 'click',
        });
      };
    }
  }

  showToast(message, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.append(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.append(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }
}