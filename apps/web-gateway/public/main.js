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

    eventBus.on('game:mounted', (payload = {}) => {
      const isDemo = Boolean(payload.demoOnly ?? payload.manifest?.mode === 'demoOnly');
      syncDemoBadge(isDemo, document);
    });

    eventBus.on('game:unmounted', () => syncDemoBadge(false, document));
    eventBus.on('game:mount-failed', () => syncDemoBadge(false, document));
    eventBus.on('lobby:returned', () => syncDemoBadge(false, document));

    void (async () => {
      try {
        const entries = await loadGameCatalog({
          fetcher: (url) => fetch(url, { credentials: 'same-origin' })
        });
        for (const entry of entries) {
          registry.register(entry, { replace: true });
        }
      } catch {
        // Keep registry fallback if catalog endpoint is unavailable in local preview
      }
    })();

    window.GameRegistry = registry;
    window.GameHost = gameHost;
    window.__bajaGameHostInstalled = true;
  }
}
