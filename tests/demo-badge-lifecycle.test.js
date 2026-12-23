import test from "node:test";
import assert from "node:assert/strict";
import { EventBus } from "../apps/web-gateway/public/core/EventBus.js";
import { syncDemoBadge } from "../apps/web-gateway/public/main.js";

function createBadgeStub() {
  return {
    hidden: true,
    dataset: { demoOnly: "false" },
    textContent: "",
  };
}

function wireDemoBadgeLifecycle(eventBus, doc) {
  eventBus.on("game:mounted", (payload = {}) => {
    const isDemo = Boolean(
      payload.demoOnly ?? payload.manifest?.mode === "demoOnly",
    );
    syncDemoBadge(isDemo, doc);
  });

  eventBus.on("game:unmounted", () => syncDemoBadge(false, doc));
  eventBus.on("game:mount-failed", () => syncDemoBadge(false, doc));
  eventBus.on("lobby:returned", () => syncDemoBadge(false, doc));
}

test("demoOnly badge shows on mount and resets to hidden on game:unmounted", () => {
  const bus = new EventBus();
  const badge = createBadgeStub();
  const doc = { querySelector: () => badge };

  wireDemoBadgeLifecycle(bus, doc);

  bus.emit("game:mounted", { demoOnly: true });
  assert.equal(badge.hidden, false);
  assert.equal(badge.dataset.demoOnly, "true");
  assert.equal(badge.textContent, "DEMO ONLY — NON-AUTHORITATIVE");

  bus.emit("game:unmounted");
  assert.equal(badge.hidden, true);
  assert.equal(badge.dataset.demoOnly, "false");
  assert.equal(badge.textContent, "");
});

test("demoOnly badge resets to hidden on lobby:returned and game:mount-failed", () => {
  const bus = new EventBus();
  const badge = createBadgeStub();
  const doc = { querySelector: () => badge };

  wireDemoBadgeLifecycle(bus, doc);

  bus.emit("game:mounted", { manifest: { mode: "demoOnly" } });
  assert.equal(badge.hidden, false);

  bus.emit("lobby:returned");
  assert.equal(badge.hidden, true);
  assert.equal(badge.dataset.demoOnly, "false");
  assert.equal(badge.textContent, "");

  bus.emit("game:mounted", { demoOnly: true });
  assert.equal(badge.hidden, false);

  bus.emit("game:mount-failed");
  assert.equal(badge.hidden, true);
  assert.equal(badge.dataset.demoOnly, "false");
  assert.equal(badge.textContent, "");
});
