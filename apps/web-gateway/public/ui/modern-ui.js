/* ==========================================================================
   Baja Casino v2 — Modern UI Entry Point
   ========================================================================== */

import { ModernUICore } from './modern-ui-core.js';
import { ModernUIRender } from './modern-ui-render.js';
import { ModernUIGame } from './modern-ui-game.js';
import { ModernUISocial } from './modern-ui-social.js';

function applyMixin(target, mixinClass) {
  const proto = mixinClass.prototype;
  for (const name of Object.getOwnPropertyNames(proto)) {
    if (name === 'constructor') continue;
    const descriptor = Object.getOwnPropertyDescriptor(proto, name);
    if (descriptor) {
      Object.defineProperty(target, name, descriptor);
    }
  }
}

export class ModernUI extends ModernUICore {}

applyMixin(ModernUI.prototype, ModernUIRender);
applyMixin(ModernUI.prototype, ModernUIGame);
applyMixin(ModernUI.prototype, ModernUISocial);

function bootModernUI() {
  window.modernUI = new ModernUI();
  window.modernUI.init().catch((err) => {
    console.error('ModernUI init failed', err);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootModernUI, { once: true });
} else {
  bootModernUI();
}