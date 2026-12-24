/* ==========================================================================
   Baja Casino v2 — Modern UI Game Host
   ========================================================================== */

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
      this.closeGameStage();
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

  setupWalletSync() {
    this.eventBus.on('wallet:sync', (payload) => {
      if (typeof payload.balance === 'number') {
        this.balance = payload.balance;
        this.updateWalletDisplay();
      }
    });
  }

  async mountGame(gameId) {
    try {
      this.closeSocial();
      await this.gameHost.load(gameId, { dockEl: document.getElementById('bet-control') });
    } catch (err) {
      console.error('Failed to mount game', err);
      this.showToast('Failed to load game', 'error');
    }
  }

  openGameStage(payload) {
    if (this.el.gameStageOverlay) {
      this.el.gameStageOverlay.classList.remove('hidden');
    }
    if (this.el.currentGameTitle) {
      this.el.currentGameTitle.textContent = payload?.gameId || 'Game';
    }
    this.updateWalletDisplay();
    this.isGameStageOpen = true;
  }

  closeGameStage() {
    if (this.el.gameStageOverlay) {
      this.el.gameStageOverlay.classList.add('hidden');
    }
    if (this.gameHost) {
      this.gameHost.unmount();
    }
    this.isGameStageOpen = false;
  }

  updateDockForGame(manifest) {
    if (!this.el.betControl || !this.el.btnPrimaryAction) return;

    this.el.betControl.replaceChildren();
    const bets = manifest.economy?.availableBets || [10, 25, 50, 100, 250];

    for (const bet of bets) {
      const chip = document.createElement('button');
      chip.className = `bet-chip ${manifest.demoOnly ? 'demo' : ''}`;
      chip.textContent = bet;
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
      this.el.btnPrimaryAction.textContent = manifest.ui?.primaryAction?.toUpperCase() || 'PLAY';
      this.el.btnPrimaryAction.onclick = () => {
        if (!this.selectedBet) this.selectedBet = bets[0];
        this.gameHost.dispatchEvent('game:action', {
          action: manifest.ui?.primaryAction || 'spin',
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