/* ==========================================================================
   Baja Casino v2 — Modern UI Entry Point
   ========================================================================== */

import { ModernUICore } from './modern-ui-core.js';
import { ModernUIRender } from './modern-ui-render.js';
import { ModernUIGame } from './modern-ui-game.js';
import { ModernUISocial } from './modern-ui-social.js';

export class ModernUI extends ModernUICore {
  constructor() {
    super();
    Object.assign(this, ModernUIRender.prototype);
    Object.assign(this, ModernUIGame.prototype);
    Object.assign(this, ModernUISocial.prototype);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    window.modernUI = new ModernUI();
    window.modernUI.init();
  });
} else {
  window.modernUI = new ModernUI();
  window.modernUI.init();
}