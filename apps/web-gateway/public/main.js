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
