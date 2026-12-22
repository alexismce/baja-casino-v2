export function createGameHost({ registry, eventBus = null, rootEl = null, loader }) {
  if (!registry || typeof registry.get !== 'function') {
    throw new Error('createGameHost requires a registry with get(gameId)');
  }
  if (typeof loader !== 'function') {
    throw new Error('createGameHost requires a loader(manifest, ctx) function');
  }

  let mountToken = 0;
  let activeGameId = null;
  let activeInstance = null;
  let activeManifest = null;

  function emit(name, payload) {
    if (eventBus && typeof eventBus.emit === 'function') {
      eventBus.emit(name, payload);
    }
  }

  async function unmountCurrent() {
    const prev = activeInstance;
    activeInstance = null;
    activeGameId = null;
    activeManifest = null;
    if (prev && typeof prev.unmount === 'function') {
      await prev.unmount();
    }
  }

  async function load(gameId, ctx = {}) {
    const manifest = registry.get(gameId);
    if (!manifest) {
      throw new Error(`Unknown game: ${gameId}`);
    }

    const token = ++mountToken;
    await unmountCurrent();

    const instance = await loader(manifest, ctx);
    if (token !== mountToken) {
      if (instance && typeof instance.unmount === 'function') {
        await instance.unmount();
      }
      return { stale: true, gameId };
    }

    const container = ctx.container ?? rootEl;
    if (instance && typeof instance.mount === 'function') {
      await instance.mount(container, {
        ...ctx,
        manifest,
        demoOnly: manifest.demoOnly
      });
    }

    if (token !== mountToken) {
      if (instance && typeof instance.unmount === 'function') {
        await instance.unmount();
      }
      return { stale: true, gameId };
    }

    activeGameId = manifest.id;
    activeInstance = instance;
    activeManifest = manifest;

    emit('game:mounted', {
      gameId: manifest.id,
      mode: manifest.mode,
      demoOnly: manifest.demoOnly
    });

    return { stale: false, gameId: manifest.id, demoOnly: manifest.demoOnly };
  }

  function dispatchEvent(name, payload) {
    if (activeInstance && typeof activeInstance.onEvent === 'function') {
      activeInstance.onEvent(name, payload);
    }
  }

  function getState() {
    return {
      activeGameId,
      demoOnly: activeManifest ? activeManifest.demoOnly : false,
      mode: activeManifest ? activeManifest.mode : null
    };
  }

  return {
    load,
    unmount: unmountCurrent,
    dispatchEvent,
    getState
  };
}
