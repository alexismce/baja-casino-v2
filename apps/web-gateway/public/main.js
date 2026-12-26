import { appendSafeMessage, appendSafeBusEntry } from './core/safeDom.js';
import { installSpaceKeyGuard } from './core/keyboardGuard.js';
import { WalletStore } from './core/WalletStore.js';
import { EventBus } from './core/EventBus.js';
import { createGameRegistry } from './core/GameRegistry.js';
import { createGameHost } from './core/GameHost.js';
import { GameTemplate } from './core/GameTemplate.js';
import { loadGameCatalog } from './core/GameCatalog.js';
import { createGameLoader } from './core/GameLoader.js';

export const syncDemoBadge = (demoOnly, doc = globalThis.document) => {
  const badge = doc?.querySelector?.('[data-demo-only-badge], #demo-only-banner');
  if (!badge) return;
  const active = Boolean(demoOnly);
  badge.hidden = !active;
  badge.dataset.demoOnly = active ? 'true' : 'false';
  badge.textContent = active ? 'DEMO ONLY — NON-AUTHORITATIVE' : '';
};

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  // Shared EventBus singleton — observers react to balance changes, never re-sync
  window.eventBus = window.eventBus ?? new EventBus();
  const eventBus = window.eventBus;

  // Server-authoritative wallet mirror & guarded Space shortcut
  const walletStore = window.walletStore ?? new WalletStore(eventBus);
  window.walletStore = walletStore;
  window.syncWallet = (payload) => walletStore.sync(payload);

  if (!window.__bajaSpaceGuardInstalled) {
    window.__bajaSpaceGuardInstalled = true;
    window.__bajaRemoveSpaceGuard = installSpaceKeyGuard(() => window.GameHost);
  }

  // Safe DOM helpers for chat/DM and EventBus UIs
  window.renderSafeChatMessage = (author, message, selector = '#chat-log') => {
    const container = document.querySelector(selector);
    appendSafeMessage(container, author, message);
  };

  window.renderSafeBusEntry = (eventName, payload = {}, selector = '#bus-log') => {
    const container = document.querySelector(selector);
    appendSafeBusEntry(container, eventName, payload);
  };

  // Observer-only wallet notification.
  // Never invoke WalletStore.sync() from this subscription.
  if (!window.__bajaWalletObserverInstalled) {
    eventBus.on('wallet:sync', (payload) => {
      window.renderSafeBusEntry?.('wallet:sync', payload);
    });
    window.__bajaWalletObserverInstalled = true;
  }

  // Slice D: GameCatalog + GameLoader + GameHost wiring
  if (!window.__bajaGameHostInstalled) {
    const registry = createGameRegistry();
    const baseLoader = createGameLoader({
      doc: document,
      factories: window.__bajaGameFactories ?? null
    });

    const gameHost = createGameHost({
      registry,
      eventBus,
      rootEl: document.querySelector('#game-stage'),
      loader: async (manifest) => {
        syncDemoBadge(manifest?.mode === 'demoOnly' || manifest?.demoOnly === true, document);
        const cartridge = await baseLoader(manifest);
        if (cartridge) return cartridge;
        return new GameTemplate(manifest);
      }
    });

    const setActiveCatalogCard = (activeGameId = null) => {
      const container = document.querySelector('#game-catalog');
      if (!container?.querySelectorAll) return;
      const cards = container.querySelectorAll('.catalog-card[data-game-id], .catalog-item[data-game-id]');
      for (const card of cards) {
        const isSelected = Boolean(activeGameId) && card.dataset.gameId === activeGameId;
        card.classList.toggle('is-active', isSelected);
        card.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      }
    };

    eventBus.on('game:mounted', (payload = {}) => {
      const isDemo = Boolean(payload.demoOnly ?? payload.manifest?.mode === 'demoOnly');
      syncDemoBadge(isDemo, document);
      const mountedId = payload.gameId ?? payload.manifest?.gameId ?? payload.manifest?.id ?? null;
      setActiveCatalogCard(mountedId);
    });

    eventBus.on('game:unmounted', () => {
      syncDemoBadge(false, document);
      setActiveCatalogCard(null);
    });
    const resetLoungeChrome = () => {
      syncDemoBadge(false, document);
      setActiveCatalogCard(null);
    };

    eventBus.on('game:mount-failed', () => {
      resetLoungeChrome();
    });
    eventBus.on('game:error', () => {
      resetLoungeChrome();
    });
    eventBus.on('lobby:returned', () => {
      syncDemoBadge(false, document);
      setActiveCatalogCard(null);
    });

    void (async () => {
      try {
        const loadedRegistry = await loadGameCatalog({
          fetchFn: (url, opts) => fetch(url, { ...opts, credentials: 'same-origin' })
        });
        for (const entry of loadedRegistry.list()) {
          registry.register(entry, { replace: true });
        }
      } catch {
        // Keep registry fallback if catalog endpoint is unavailable in local preview
      }
    })();

    window.GameRegistry = registry;
    window.GameHost = gameHost;

    window.BajaGameHost = Object.freeze({
      mount: (gameId) => {
        if (typeof gameId !== 'string' || !gameId.trim()) return;
        const dockEl = globalThis.document?.querySelector?.('#game-dock');
        if (typeof gameHost.mount === 'function') {
          return gameHost.mount(gameId, { dockEl });
        }
        if (typeof gameHost.loadGame === 'function') {
          return gameHost.loadGame(gameId);
        }
      }
    });

    globalThis.addEventListener?.('baja:select-game', (ev) => {
      const gameId = ev?.detail?.gameId;
      if (gameId) void window.BajaGameHost.mount(gameId);
    });
    const doc = globalThis.document;
    const walletBalanceEl = doc?.querySelector?.('#wallet-balance');
    if (walletBalanceEl && !window.__bajaWalletDomBound) {
      eventBus.on('wallet:sync', (payload = {}) => {
        if (typeof payload.balance === 'number') {
          walletBalanceEl.textContent = String(payload.balance);
        } else if (typeof walletStore.balance === 'number') {
          walletBalanceEl.textContent = String(walletStore.balance);
        }
      });
      window.__bajaWalletDomBound = true;
    }

    // --- Catálogo: delegar render a suite-shell.js para evitar doble render ---
    // initSuiteShell ya tiene search/filter chips y el handler baja:select-game
    // con fallback a window.BajaGameHost.mount. Solo mantenemos el host bridge;
    // el render UI y el observer de wallet los administra suite-shell.

    window.__bajaGameHostInstalled = true;
  }
}
