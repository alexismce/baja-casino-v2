import { appendSafeMessage, appendSafeBusEntry } from './core/safeDom.js';
import { installSpaceKeyGuard } from './core/keyboardGuard.js';
import { WalletStore } from './core/WalletStore.js';
// Server-authoritative wallet mirror & guarded Space shortcut
const walletStore = window.walletStore ?? new WalletStore(window.eventBus);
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
