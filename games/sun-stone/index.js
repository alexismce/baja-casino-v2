const DEFAULT_BETS = Object.freeze([10, 25, 50, 100, 250]);

function isEnabledFlag(manifest, hostContext) {
  if (typeof hostContext?.featureFlags?.ENABLE_SUN_STONE === 'boolean') {
    return hostContext.featureFlags.ENABLE_SUN_STONE;
  }
  if (typeof process !== 'undefined' && process?.env?.ENABLE_SUN_STONE !== undefined) {
    return String(process.env.ENABLE_SUN_STONE).toLowerCase() === 'true';
  }
  return Boolean(manifest?.enabled === true);
}

function buildStatusCard(documentRef, titleText, detailText) {
  const root = documentRef.createElement('section');
  root.className = 'sun-stone-scaffold';
  root.dataset.gameId = 'sun-stone';
  root.dataset.gated = 'true';

  const heading = documentRef.createElement('h2');
  heading.textContent = titleText;

  const detail = documentRef.createElement('p');
  detail.textContent = detailText;

  root.append(heading, detail);
  return root;
}

export default class SunStoneCartridge {
  constructor(manifest = {}, context = {}) {
    this.manifest = manifest;
    this.context = context;
    this.container = null;
    this.rootEl = null;
    this.mounted = false;
    this.bets = Array.isArray(manifest.bets) && manifest.bets.length > 0
      ? Object.freeze([...manifest.bets])
      : DEFAULT_BETS;
  }

  mount(container, context = {}) {
    this.unmount();
    this.container = container;
    const doc = container?.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
    if (!container || !doc) {
      this.mounted = true;
      return;
    }

    const enabled = isEnabledFlag(this.manifest, { ...this.context, ...context });
    const statusText = enabled
      ? 'Feature flag is enabled, but authoritative settlement remains gated until Slice B/C sign-off.'
      : 'Gated off (ENABLE_SUN_STONE=false). Assets are staged for future authoritative rollout.';

    this.rootEl = buildStatusCard(doc, this.manifest.name || 'Tenochtitlan: Sun Stone', statusText);
    container.replaceChildren(this.rootEl);
    this.mounted = true;
  }

  onAction(action, payload = {}) {
    if (!this.mounted) return { ok: false, code: 'NOT_MOUNTED' };
    if (!isEnabledFlag(this.manifest, this.context)) {
      return { ok: false, code: 'GAME_DISABLED', featureFlag: 'ENABLE_SUN_STONE' };
    }
    if (action === 'spin') {
      const bet = Number(payload?.bet);
      if (!this.bets.includes(bet)) {
        return { ok: false, code: 'INVALID_BET', allowedBets: this.bets };
      }
      return { ok: false, code: 'SETTLEMENT_NOT_READY', demoOnly: true };
    }
    return { ok: false, code: 'UNSUPPORTED_ACTION', action };
  }

  unmount() {
    if (this.rootEl?.remove) {
      this.rootEl.remove();
    }
    this.rootEl = null;
    this.container = null;
    this.mounted = false;
  }

  destroy() {
    this.unmount();
  }
}
