import test from "node:test";
import assert from "node:assert/strict";
import { createGameRegistry } from "../apps/web-gateway/public/core/GameRegistry.js";
import { createGameHost } from "../apps/web-gateway/public/core/GameHost.js";
import { GameTemplate } from "../apps/web-gateway/public/core/GameTemplate.js";

test("GameHost unmounts previous game on switch and runs cleanups", async () => {
  const reg = createGameRegistry();
  reg.register({
    id: "sun-stone",
    title: "Sun Stone",
    mode: "authoritative",
    entry: "./sun.js",
  });
  reg.register({
    id: "poker",
    title: "Poker",
    mode: "demoOnly",
    entry: "./poker.js",
  });

  const events = [];
  const bus = { emit: (name, payload) => events.push({ name, payload }) };
  const log = [];

  class StubGame extends GameTemplate {
    async onMount() {
      log.push(`mount:${this.manifest.id}`);
    }
    async onUnmount() {
      log.push(`unmount:${this.manifest.id}`);
    }
  }

  const host = createGameHost({
    registry: reg,
    eventBus: bus,
    rootEl: { textContent: "" },
    loader: async (manifest) => {
      const g = new StubGame(manifest);
      g.addCleanup(() => log.push(`cleanup:${manifest.id}`));
      return g;
    },
  });

  await host.load("sun-stone");
  assert.deepEqual(host.getState(), {
    activeGameId: "sun-stone",
    demoOnly: false,
    mode: "authoritative",
  });

  await host.load("poker");
  assert.deepEqual(host.getState(), {
    activeGameId: "poker",
    demoOnly: true,
    mode: "demoOnly",
  });
  assert.deepEqual(log, [
    "mount:sun-stone",
    "unmount:sun-stone",
    "cleanup:sun-stone",
    "mount:poker",
  ]);
  assert.equal(events.at(-1).payload.demoOnly, true);
});

test("GameHost cancels stale async mounts using mountToken", async () => {
  const reg = createGameRegistry();
  reg.register({
    id: "slow",
    title: "Slow",
    mode: "authoritative",
    entry: "./slow.js",
  });
  reg.register({
    id: "fast",
    title: "Fast",
    mode: "demoOnly",
    entry: "./fast.js",
  });

  let resolveSlow;
  const mounted = [];
  const unmounted = [];

  const host = createGameHost({
    registry: reg,
    rootEl: { textContent: "" },
    loader: async (manifest) => {
      if (manifest.id === "slow") {
        await new Promise((r) => {
          resolveSlow = r;
        });
      }
      return {
        mount: async () => mounted.push(manifest.id),
        unmount: async () => unmounted.push(manifest.id),
      };
    },
  });

  const slowPromise = host.load("slow");
  await new Promise((r) => setImmediate(r));
  const fastRes = await host.load("fast");
  assert.equal(fastRes.stale, false);

  resolveSlow();
  const slowRes = await slowPromise;
  assert.equal(slowRes.stale, true);
  assert.deepEqual(mounted, ["fast"]);
  assert.deepEqual(unmounted, ["slow"]);
  assert.equal(host.getState().activeGameId, "fast");
});

test("GameHost waits for slow teardown before mounting an overlapping switch", async () => {
  const reg = createGameRegistry();
  reg.register({
    id: "old",
    title: "Old",
    mode: "demoOnly",
    entry: "./old.js",
  });
  reg.register({
    id: "middle",
    title: "Middle",
    mode: "demoOnly",
    entry: "./middle.js",
  });
  reg.register({
    id: "latest",
    title: "Latest",
    mode: "demoOnly",
    entry: "./latest.js",
  });

  const log = [];
  let releaseTeardown;
  let teardownStarted;
  const teardownReady = new Promise((resolve) => {
    teardownStarted = resolve;
  });

  const host = createGameHost({
    registry: reg,
    rootEl: { textContent: "" },
    loader: async (manifest) => ({
      mount: async () => log.push(`mount:${manifest.id}`),
      unmount: async () => {
        log.push(`unmount:start:${manifest.id}`);
        if (manifest.id === "old") {
          teardownStarted();
          await new Promise((resolve) => {
            releaseTeardown = resolve;
          });
        }
        log.push(`unmount:end:${manifest.id}`);
      },
    }),
  });

  await host.load("old");
  const middleLoad = host.load("middle");
  await teardownReady;
  const latestLoad = host.load("latest");
  await new Promise((resolve) => setImmediate(resolve));

  assert.deepEqual(log, ["mount:old", "unmount:start:old"]);

  releaseTeardown();
  const [middleResult, latestResult] = await Promise.all([
    middleLoad,
    latestLoad,
  ]);

  assert.equal(middleResult.stale, true);
  assert.equal(latestResult.stale, false);
  assert.deepEqual(log, [
    "mount:old",
    "unmount:start:old",
    "unmount:end:old",
    "mount:latest",
  ]);
  assert.equal(host.getState().activeGameId, "latest");
});
