export function createCartridgeAdapter({
  Cartridge,
  manifest,
  gateway,
  documentRef = globalThis.document
}) {
  if (typeof Cartridge !== 'function') {
    throw new TypeError('Cartridge must be a constructor');
  }

  if (
    !manifest ||
    typeof manifest.id !== 'string' ||
    !manifest.id.trim()
  ) {
    throw new TypeError('A valid cartridge manifest is required');
  }

  if (
    manifest.mode !== 'authoritative' &&
    manifest.mode !== 'demoOnly'
  ) {
    throw new TypeError('Invalid cartridge mode');
  }

  if (
    typeof manifest.demoOnly !== 'boolean' ||
    manifest.demoOnly !== (manifest.mode === 'demoOnly')
  ) {
    throw new TypeError('Inconsistent cartridge mode');
  }

  if (!gateway || typeof gateway !== 'object') {
    throw new TypeError('A cartridge gateway is required');
  }

  if (
    !documentRef ||
    typeof documentRef.createElement !== 'function'
  ) {
    throw new TypeError('A DOM document is required');
  }

  let instance = null;

  let mountEl = null;
  let dockEl = null;

  let stageParent = null;
  let dockParent = null;

  let phase = 'idle';

  let cleanupPromise = null;

  function createRegion(className) {
    const element = documentRef.createElement('div');

    element.className = className;

    element.setAttribute(
      'data-cartridge-id',
      manifest.id
    );

    return element;
  }

  function removeRegion(element) {
    if (!element) return;

    if (typeof element.remove === 'function') {
      element.remove();
      return;
    }

    if (
      element.parentNode &&
      typeof element.parentNode.removeChild === 'function'
    ) {
      element.parentNode.removeChild(element);
    }
  }

  function assertContainer(element, name) {
    if (
      !element ||
      typeof element.replaceChildren !== 'function'
    ) {
      throw new TypeError(
        `Missing or invalid ${name} container`
      );
    }
  }

  async function mount(container, ctx = {}) {
    if (phase !== 'idle') {
      throw new Error('Cartridge adapter cannot be mounted twice');
    }

    assertContainer(container, 'game');

    if (ctx.dockEl != null) {
      assertContainer(ctx.dockEl, 'dock');

      if (ctx.dockEl === container) {
        throw new Error(
          'Game and dock containers must be distinct'
        );
      }
    }

    phase = 'mounting';

    stageParent = container;
    dockParent = ctx.dockEl ?? null;

    try {
      mountEl = createRegion('cartridge-stage');
      dockEl = createRegion('cartridge-dock');

      instance = new Cartridge({
        manifest,
        mountEl,
        dockEl,
        gateway
      });

      if (
        !instance ||
        typeof instance.mount !== 'function' ||
        typeof instance.destroy !== 'function'
      ) {
        throw new TypeError('Invalid cartridge implementation');
      }

      await instance.mount();

      if (phase === 'mounting') {
        phase = 'ready';
      }

    } catch (error) {
      try {
        await unmount();
      } catch {
        // Preserve the original mounting error.
      }

      throw error;
    }
  }

  function activate() {
    if (phase !== 'ready') {
      throw new Error('Cartridge is not ready for activation');
    }

    if (dockParent) {
      stageParent.replaceChildren(mountEl);
      dockParent.replaceChildren(dockEl);
    } else {
      stageParent.replaceChildren(mountEl, dockEl);
    }

    phase = 'active';
  }

  function onAction(action, payload = {}) {
    if (phase !== 'active') {
      return undefined;
    }

    if (
      typeof action !== 'string' ||
      !action.trim()
    ) {
      return undefined;
    }

    if (typeof instance?.onAction === 'function') {
      return instance.onAction(action, payload);
    }

    return undefined;
  }

  function onEvent(name, payload = {}) {
    if (phase !== 'active') {
      return undefined;
    }

    if (name === 'game:action') {
      return onAction(payload?.action, payload);
    }

    if (typeof instance?.onEvent === 'function') {
      return instance.onEvent(name, payload);
    }

    return undefined;
  }

  function getState() {
    return {
      gameId: manifest.id,
      phase,
      demoOnly: manifest.demoOnly
    };
  }

  function unmount() {
    if (cleanupPromise) {
      return cleanupPromise;
    }

    phase = 'destroying';

    const previous = instance;
    const previousMount = mountEl;
    const previousDock = dockEl;

    cleanupPromise = Promise.resolve().then(async () => {
      try {
        if (typeof previous?.destroy === 'function') {
          await previous.destroy();
        }
      } finally {
        removeRegion(previousMount);
        removeRegion(previousDock);

        instance = null;

        mountEl = null;
        dockEl = null;

        stageParent = null;
        dockParent = null;

        phase = 'destroyed';
      }
    });

    return cleanupPromise;
  }

  return {
    mount,
    activate,
    unmount,
    onAction,
    onEvent,
    getState
  };
}
