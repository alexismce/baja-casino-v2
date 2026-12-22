import { appendSafeMessage, appendSafeBusEntry } from './core/safeDom.js';
import { installSpaceKeyGuard } from './core/keyboardGuard.js';
import { WalletStore } from './core/WalletStore.js';
import { EventBus } from './core/EventBus.js';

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
