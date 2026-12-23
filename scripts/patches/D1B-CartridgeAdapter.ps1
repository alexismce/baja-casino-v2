
        $ErrorActionPreference = "Stop"
        $env:GIT_PAGER = "cat"

        $root = (
            Resolve-Path (
                Join-Path $PSScriptRoot "..\.."
            )
        ).Path

        Set-Location $root

        . "$root\scripts\dev\Invoke-BajaPatch.ps1"

        $adapterPath = "apps/web-gateway/public/core/CartridgeAdapter.js"
        $hostPath = "apps/web-gateway/public/core/GameHost.js"
        $testPath = "tests/cartridge-adapter.test.js"

        Write-Host "`nChecking prerequisites..." -ForegroundColor Cyan

        foreach ($required in @(
            $hostPath,
            "apps/web-gateway/public/core/GameRegistry.js",
            "apps/web-gateway/public/core/GameTemplate.js",
            "tests/game-host-runtime.test.js",
            "scripts/dev/Verify.ps1"
        )) {
            if (-not (Test-Path -LiteralPath $required -PathType Leaf)) {
                throw "Missing prerequisite: $required"
            }
        }

        foreach ($newFile in @(
            $adapterPath,
            $testPath
        )) {
            if (Test-Path -LiteralPath $newFile) {
                throw "Target already exists: $newFile"
            }
        }

        $changes = @(git status --porcelain -- $hostPath)

        Assert-BajaCommand "Inspect GameHost status"

        if ($changes.Count -gt 0) {
            throw "GameHost has uncommitted changes. Stopping safely."
        }

        $hostSource = Get-Content -LiteralPath $hostPath -Raw

        if ($hostSource -notmatch 'function primarySpace\(') {
            throw "Expected Slice D.1A GameHost version not found."
        }

        if ($hostSource -match 'instance\.activate\(') {
            throw "GameHost activation hook already exists."
        }

        Invoke-BajaPatch `
            -Name "Slice D.1B - Universal Cartridge Adapter" `
            -Files @(
                $adapterPath,
                $hostPath,
                $testPath
            ) `
            -Patch {

Write-BajaFile `
    -Path "apps/web-gateway/public/core/CartridgeAdapter.js" `
    -Content @'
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
'@

$find = @'
      activeGameId = manifest.id;
      activeInstance = instance;
      activeManifest = manifest;
'@

$replacement = @'
      // Activate staged DOM only after the mount token is current.
      if (typeof instance.activate === 'function') {
        instance.activate();
      }

      activeGameId = manifest.id;
      activeInstance = instance;
      activeManifest = manifest;
'@

Replace-BajaText `
    -Path "apps/web-gateway/public/core/GameHost.js" `
    -Find $find `
    -Replacement $replacement

Write-BajaFile `
    -Path "tests/cartridge-adapter.test.js" `
    -Content @'
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createCartridgeAdapter
} from '../apps/web-gateway/public/core/CartridgeAdapter.js';

import {
  createGameHost
} from '../apps/web-gateway/public/core/GameHost.js';

import {
  createGameRegistry
} from '../apps/web-gateway/public/core/GameRegistry.js';

function makeElement() {
  return {
    children: [],
    attributes: {},
    parentNode: null,
    className: '',
    textContent: '',

    setAttribute(name, value) {
      this.attributes[name] = value;
    },

    replaceChildren(...children) {
      for (const child of this.children) {
        child.parentNode = null;
      }

      this.children = children;

      for (const child of children) {
        child.parentNode = this;
      }
    },

    remove() {
      if (!this.parentNode) return;

      const parent = this.parentNode;

      parent.children = parent.children.filter(
        child => child !== this
      );

      this.parentNode = null;
    }
  };
}

const documentRef = {
  createElement: () => makeElement()
};

function makeManifest(id = 'poker') {
  return Object.freeze({
    id,
    title: 'Local Demo',
    mode: 'demoOnly',
    demoOnly: true,
    entry: './index.js',

    ui: {
      primaryAction: 'deal'
    }
  });
}

class TestGame {
  constructor(ctx) {
    this.ctx = ctx;
  }

  async mount() {
    this.ctx.mountEl.textContent = 'Game ready';
  }

  async onAction(action) {
    return action;
  }

  destroy() {}
}

function makeAdapter(options = {}) {
  return createCartridgeAdapter({
    Cartridge: TestGame,
    manifest: makeManifest(),
    gateway: Object.freeze({}),
    documentRef,
    ...options
  });
}

test('CartridgeAdapter stages DOM before activation', async () => {
  const stage = makeElement();
  const dock = makeElement();

  const adapter = makeAdapter();

  await adapter.mount(stage, {
    dockEl: dock
  });

  assert.equal(stage.children.length, 0);
  assert.equal(dock.children.length, 0);
  assert.equal(adapter.getState().phase, 'ready');

  adapter.activate();

  assert.equal(stage.children.length, 1);
  assert.equal(dock.children.length, 1);
  assert.equal(stage.children[0].textContent, 'Game ready');
  assert.equal(adapter.getState().phase, 'active');

  await adapter.unmount();
});

test('CartridgeAdapter injects manifest and gateway', async () => {
  const stage = makeElement();

  const manifest = makeManifest();

  const gateway = Object.freeze({
    getBalance: () => null
  });

  let received;

  class CaptureGame extends TestGame {
    constructor(ctx) {
      super(ctx);
      received = ctx;
    }
  }

  const adapter = makeAdapter({
    Cartridge: CaptureGame,
    gateway,
    manifest
  });

  await adapter.mount(stage);

  assert.equal(received.manifest, manifest);
  assert.equal(received.gateway, gateway);
  assert.ok(received.mountEl);
  assert.ok(received.dockEl);
  assert.notEqual(received.mountEl, received.dockEl);

  await adapter.unmount();
});

test('CartridgeAdapter forwards active actions', async () => {
  const adapter = makeAdapter();

  await adapter.mount(makeElement());

  assert.equal(adapter.onAction('deal'), undefined);

  adapter.activate();

  assert.equal(await adapter.onAction('deal'), 'deal');

  assert.equal(
    await adapter.onEvent('game:action', {
      action: 'stand'
    }),
    'stand'
  );

  await adapter.unmount();

  assert.equal(adapter.onAction('deal'), undefined);
});

test('CartridgeAdapter destroys once', async () => {
  let destroyed = 0;

  class CountingGame extends TestGame {
    destroy() {
      destroyed++;
    }
  }

  const adapter = makeAdapter({
    Cartridge: CountingGame
  });

  await adapter.mount(makeElement());

  adapter.activate();

  await Promise.all([
    adapter.unmount(),
    adapter.unmount()
  ]);

  assert.equal(destroyed, 1);
  assert.equal(adapter.getState().phase, 'destroyed');
});

test('CartridgeAdapter rejects invalid module exports', () => {
  assert.throws(
    () => makeAdapter({
      Cartridge: null
    }),
    /constructor/
  );
});

test('CartridgeAdapter rejects inconsistent demo flags', () => {
  assert.throws(
    () => makeAdapter({
      manifest: {
        ...makeManifest(),
        demoOnly: false
      }
    }),
    /Inconsistent cartridge mode/
  );
});

test('CartridgeAdapter rejects missing gateway', () => {
  assert.throws(
    () => makeAdapter({
      gateway: null
    }),
    /gateway/
  );
});

test('CartridgeAdapter rejects incompatible cartridge', async () => {
  class InvalidGame {
    async mount() {}
  }

  const adapter = makeAdapter({
    Cartridge: InvalidGame
  });

  await assert.rejects(
    adapter.mount(makeElement()),
    /Invalid cartridge implementation/
  );
});

test('CartridgeAdapter cleans failed cartridge mounts', async () => {
  let destroyed = 0;

  class BrokenGame extends TestGame {
    async mount() {
      throw new Error('Intentional mount failure');
    }

    destroy() {
      destroyed++;
    }
  }

  const adapter = makeAdapter({
    Cartridge: BrokenGame
  });

  await assert.rejects(
    adapter.mount(makeElement()),
    /Intentional mount failure/
  );

  assert.equal(destroyed, 1);
  assert.equal(adapter.getState().phase, 'destroyed');
});

test('CartridgeAdapter cleanup preserves newer DOM', async () => {
  const stage = makeElement();

  const first = makeAdapter();

  const second = makeAdapter({
    manifest: makeManifest('candy-cluster')
  });

  await first.mount(stage);
  first.activate();

  await second.mount(stage);
  second.activate();

  const newerStage = stage.children[0];

  await first.unmount();

  assert.equal(stage.children[0], newerStage);

  await second.unmount();

  assert.equal(stage.children.length, 0);
});

test('GameHost activates adapted cartridge and dispatches Space', async () => {
  const registry = createGameRegistry();

  registry.register(makeManifest());

  const stage = makeElement();
  const actions = [];

  class ActionGame extends TestGame {
    onAction(action) {
      actions.push(action);
    }
  }

  const host = createGameHost({
    registry,
    rootEl: stage,

    loader: async manifest => makeAdapter({
      manifest,
      Cartridge: ActionGame
    })
  });

  await host.load('poker');

  assert.equal(stage.children.length, 2);

  await host.primarySpace();

  assert.deepEqual(actions, ['deal']);

  await host.unmount();

  assert.equal(stage.children.length, 0);
});

test('GameHost never activates stale adapted cartridge', async () => {
  const registry = createGameRegistry();

  registry.register(makeManifest('slow-game'));
  registry.register(makeManifest('fast-game'));

  const stage = makeElement();

  let releaseSlow;

  class SlowGame extends TestGame {
    async mount() {
      await new Promise(resolve => {
        releaseSlow = resolve;
      });

      this.ctx.mountEl.textContent = 'Slow';
    }
  }

  class FastGame extends TestGame {
    async mount() {
      this.ctx.mountEl.textContent = 'Fast';
    }
  }

  const host = createGameHost({
    registry,
    rootEl: stage,

    loader: async manifest => makeAdapter({
      manifest,

      Cartridge: manifest.id === 'slow-game'
        ? SlowGame
        : FastGame
    })
  });

  const pending = host.load('slow-game');

  await new Promise(resolve => setImmediate(resolve));

  await host.load('fast-game');

  assert.equal(stage.children[0].textContent, 'Fast');

  releaseSlow();

  const stale = await pending;

  assert.equal(stale.stale, true);

  assert.equal(stage.children[0].textContent, 'Fast');

  assert.equal(
    host.getState().activeGameId,
    'fast-game'
  );

  await host.unmount();
});

test('CartridgeAdapter removes regions even if destroy throws', async () => {
  class BrokenDestroyGame extends TestGame {
    destroy() {
      throw new Error('Intentional destroy failure');
    }
  }

  const adapter = makeAdapter({
    Cartridge: BrokenDestroyGame
  });

  const stage = makeElement();

  await adapter.mount(stage);

  adapter.activate();

  await assert.rejects(
    adapter.unmount(),
    /Intentional destroy failure/
  );

  assert.equal(stage.children.length, 0);
  assert.equal(adapter.getState().phase, 'destroyed');
});

test('CartridgeAdapter prevents duplicate mounts', async () => {
  const adapter = makeAdapter();

  const stage = makeElement();

  await adapter.mount(stage);

  await assert.rejects(
    adapter.mount(stage),
    /cannot be mounted twice/
  );

  await adapter.unmount();
});

test('CartridgeAdapter rejects shared stage and dock containers', async () => {
  const adapter = makeAdapter();

  const stage = makeElement();

  await assert.rejects(
    adapter.mount(stage, {
      dockEl: stage
    }),
    /must be distinct/
  );
});

test('CartridgeAdapter rejects unknown operating modes', () => {
  assert.throws(
    () => makeAdapter({
      manifest: {
        ...makeManifest(),
        mode: 'unknown'
      }
    }),
    /Invalid cartridge mode/
  );
});
'@

        }
