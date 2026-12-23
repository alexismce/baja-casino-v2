import { appendSafeMessage, appendSafeBusEntry } from './core/safeDom.js';
import { installSpaceKeyGuard } from './core/keyboardGuard.js';
import { WalletStore } from './core/WalletStore.js';
import { EventBus } from './core/EventBus.js';
import { createGameRegistry } from './core/GameRegistry.js';
import { createGameHost } from './core/GameHost.js';
import { GameTemplate } from './core/GameTemplate.js';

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

// Slice D: GameRegistry + GameHost wiring (keeps demoOnly games explicitly flagged)
if (!window.__bajaGameHostInstalled) {
  const registry = createGameRegistry();
  registry.register({
    id: 'sun-stone',
    title: 'Tenochtitlan: Sun Stone',
    mode: 'authoritative',
    entry: './games/sun-stone.js',
    minBet: 10,
    maxBet: 500
  });
  registry.register({
    id: 'poker',
    title: 'Poker Lounge (Demo)',
    mode: 'demoOnly',
    entry: './games/poker.js'
  });

  const syncDemoBadge = (demoOnly) => {
    const badge = document.querySelector('[data-demo-only-badge], #demo-only-banner');
    if (!badge) return;
    badge.hidden = !demoOnly;
    badge.textContent = demoOnly ? 'DEMO ONLY — NON-AUTHORITATIVE' : '';
  };

  const gameHost = createGameHost({
    registry,
    eventBus,
    rootEl: document.querySelector('#game-stage'),
    loader: async (manifest) => {
      const factory = window.__bajaGameFactories?.[manifest.id];
      if (typeof factory === 'function') {
        return await factory(manifest);
      }
      return new GameTemplate(manifest);
    }
  });

  eventBus.on('game:mounted', ({ demoOnly }) => syncDemoBadge(Boolean(demoOnly)));
  window.GameRegistry = registry;
  window.GameHost = gameHost;
  window.__bajaGameHostInstalled = true;
}
