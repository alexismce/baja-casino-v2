/**
 * DOM-safe loading splash screen for baja-casino-v2 cartridges
 * and game-engine wake-up/handshake states.
 */
export function createGameSplash(container, options = {}) {
  if (!container) return { show() {}, update() {}, hide() {}, destroy() {} };

  const titleText = options.title || 'Lucky Lounge';
  const subtitleText = options.subtitle || 'Connecting to game engine…';
  const thumbUrl = typeof options.thumb === 'string' && options.thumb.startsWith('/')
    ? options.thumb
    : '';

  const root = document.createElement('div');
  root.className = 'bc-splash-overlay';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');

  const card = document.createElement('div');
  card.className = 'bc-splash-card';

  if (thumbUrl) {
    const img = document.createElement('img');
    img.className = 'bc-splash-thumb';
    img.src = thumbUrl;
    img.alt = titleText;
    card.appendChild(img);
  } else {
    const emblem = document.createElement('div');
    emblem.className = 'bc-splash-emblem';
    emblem.textContent = 'VC';
    card.appendChild(emblem);
  }

  const titleEl = document.createElement('h2');
  titleEl.className = 'bc-splash-title';
  titleEl.textContent = titleText;

  const statusEl = document.createElement('p');
  statusEl.className = 'bc-splash-status';
  statusEl.textContent = subtitleText;

  const track = document.createElement('div');
  track.className = 'bc-splash-progress-track';

  const bar = document.createElement('div');
  bar.className = 'bc-splash-progress-bar';
  track.appendChild(bar);

  const engineBadge = document.createElement('span');
  engineBadge.className = 'bc-splash-badge';
  engineBadge.textContent = options.mode === 'authoritative'
    ? 'Authoritative Engine'
    : 'Demo Cartridge';

  card.appendChild(titleEl);
  card.appendChild(statusEl);
  card.appendChild(track);
  card.appendChild(engineBadge);
  root.appendChild(card);

  let mounted = false;

  return {
    show(message) {
      if (message) statusEl.textContent = String(message);
      root.classList.remove('is-hiding');
      if (!mounted) {
        container.appendChild(root);
        mounted = true;
      }
    },

    update(message, percent) {
      if (message) statusEl.textContent = String(message);
      if (typeof percent === 'number' && Number.isFinite(percent)) {
        const clamped = Math.max(0, Math.min(100, percent));
        bar.style.width = `${clamped}%`;
        bar.classList.remove('is-indeterminate');
      } else {
        bar.classList.add('is-indeterminate');
      }
    },

    hide() {
      if (!mounted) return;
      root.classList.add('is-hiding');
      window.setTimeout(() => {
        if (root.parentNode) root.parentNode.removeChild(root);
        mounted = false;
      }, 260);
    },

    destroy() {
      if (root.parentNode) root.parentNode.removeChild(root);
      mounted = false;
    }
  };
}