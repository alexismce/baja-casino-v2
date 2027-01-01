export function createGameHost({
  registry,
  eventBus = null,
  rootEl = null,
  loader,
}) {
  if (!registry || typeof registry.get !== "function") {
    throw new Error("createGameHost requires a registry with get(gameId)");
  }

  if (typeof loader !== "function") {
    throw new Error("createGameHost requires a loader(manifest, ctx) function");
  }

  let mountToken = 0;
  let activeGameId = null;
  let activeInstance = null;
  let activeManifest = null;
  let pendingDispose = null;

  function emit(name, payload) {
    if (eventBus && typeof eventBus.emit === "function") {
      eventBus.emit(name, payload);
    }
  }

  async function dispose(instance) {
    if (instance && typeof instance.unmount === "function") {
      await instance.unmount();
    }
  }

  async function unmountCurrent() {
    if (pendingDispose) await pendingDispose;

    const previous = activeInstance;
    const previousId = activeGameId;
    const previousManifest = activeManifest;

    activeInstance = null;
    activeGameId = null;
    activeManifest = null;

    if (!previous) return;

    const disposal = (async () => {
      try {
        await dispose(previous);
      } finally {
        emit("game:unmounted", {
          gameId: previousId,
          mode: previousManifest?.mode ?? null,
          demoOnly: Boolean(previousManifest?.demoOnly),
        });
      }
    })();

    pendingDispose = disposal;
    try {
      await disposal;
    } finally {
      if (pendingDispose === disposal) pendingDispose = null;
    }
  }

  async function unmount() {
    ++mountToken;
    await unmountCurrent();
  }

  async function load(gameId, ctx = {}) {
    const manifest = registry.get(gameId);

    if (!manifest) {
      throw new Error(`Unknown game: ${gameId}`);
    }

    const token = ++mountToken;

    let instance = null;
    let disposed = false;

    const stale = () => ({
      stale: true,
      gameId,
    });

    async function cleanup() {
      if (disposed || !instance) return;
      disposed = true;
      await dispose(instance);
    }

    try {
      await unmountCurrent();

      if (token !== mountToken) {
        return stale();
      }

      instance = await loader(manifest, ctx);

      if (token !== mountToken) {
        await cleanup();
        return stale();
      }

      if (
        !instance ||
        typeof instance.mount !== "function" ||
        typeof instance.unmount !== "function"
      ) {
        throw new Error(`Invalid cartridge lifecycle: ${manifest.id}`);
      }

      const container = ctx.container ?? rootEl;

      if (!container) {
        throw new Error(`Missing game mount container: ${manifest.id}`);
      }

      await instance.mount(container, {
        ...ctx,
        manifest,
        demoOnly: manifest.demoOnly,
      });

      if (token !== mountToken) {
        await cleanup();
        return stale();
      }

      // Activate staged DOM only after the mount token is current.
      if (typeof instance.activate === "function") {
        instance.activate();
      }

      activeGameId = manifest.id;
      activeInstance = instance;
      activeManifest = manifest;

      emit("game:mounted", {
        gameId: manifest.id,
        mode: manifest.mode,
        demoOnly: manifest.demoOnly,
      });

      return {
        stale: false,
        gameId: manifest.id,
        demoOnly: manifest.demoOnly,
      };
    } catch (error) {
      if (instance === activeInstance) {
        activeInstance = null;
        activeGameId = null;
        activeManifest = null;
      }

      try {
        await cleanup();
      } catch {
        // Preserve the original mounting error.
      }

      if (token !== mountToken) {
        return stale();
      }

      emit("game:error", {
        gameId: manifest.id,
        code: "GAME_LOAD_FAILED",
      });

      throw error;
    }
  }

  function dispatchEvent(name, payload) {
    if (activeInstance && typeof activeInstance.onEvent === "function") {
      return activeInstance.onEvent(name, payload);
    }

    return undefined;
  }

  function primarySpace() {
    if (!activeInstance || !activeManifest) {
      return undefined;
    }

    const action = activeManifest.ui?.primaryAction;

    if (typeof action !== "string" || !action.trim()) {
      return undefined;
    }

    if (typeof activeInstance.onAction === "function") {
      return activeInstance.onAction(action);
    }

    return dispatchEvent("game:action", {
      action,
      source: "keyboard",
    });
  }

  function getState() {
    return {
      activeGameId,
      demoOnly: activeManifest ? activeManifest.demoOnly : false,

      mode: activeManifest ? activeManifest.mode : null,
    };
  }

  return {
    load,
    unmount,
    dispatchEvent,
    primarySpace,
    getState,
  };
}
