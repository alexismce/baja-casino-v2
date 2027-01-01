import test from "node:test";
import assert from "node:assert/strict";
import { EventBus } from "../apps/web-gateway/public/core/EventBus.js";

globalThis.window ??= {
  location: { search: "" },
};
globalThis.document ??= {
  getElementById: () => null,
  querySelector: () => null,
};

const { ModernUICore } =
  await import("../apps/web-gateway/public/ui/modern-ui-core.js");
const { ModernUIGame, normalizeGameBalance } =
  await import("../apps/web-gateway/public/ui/modern-ui-game.js");

class ListenerTarget {
  constructor() {
    this.listeners = new Map();
  }

  addEventListener(name, handler) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(handler);
  }

  removeEventListener(name, handler) {
    this.listeners.get(name)?.delete(handler);
  }

  count(name) {
    return this.listeners.get(name)?.size ?? 0;
  }
}

function createStylesheetLink(gameId, href) {
  return {
    dataset: { cartridgeStyle: gameId },
    rel: "",
    href,
    getAttribute(name) {
      return name === "href" ? this.href : null;
    },
    remove() {
      const index = this.owner.links.indexOf(this);
      if (index >= 0) this.owner.links.splice(index, 1);
    },
  };
}
test("game balance normalization preserves zero and rejects invalid values", () => {
  assert.equal(normalizeGameBalance(0), 0);
  assert.equal(normalizeGameBalance(250), 250);
  assert.equal(normalizeGameBalance(-1), 1000);
  assert.equal(normalizeGameBalance(Number.NaN), 1000);
  assert.equal(normalizeGameBalance(1.5), 1000);
});
test("ModernUICore owns DOM and EventBus subscriptions for teardown", () => {
  globalThis.window = {
    eventBus: new EventBus(),
  };
  const ui = new ModernUICore();
  const target = new ListenerTarget();
  let calls = 0;

  ui.listen(target, "click", () => {
    calls += 1;
  });
  ui.ownCleanup(
    ui.eventBus.on("wallet:sync", () => {
      calls += 1;
    }),
  );

  assert.equal(target.count("click"), 1);
  ui.eventBus.emit("wallet:sync");
  assert.equal(calls, 1);

  for (const cleanup of ui._cleanups.splice(0)) cleanup();
  ui.eventBus.emit("wallet:sync");

  assert.equal(target.count("click"), 0);
  assert.equal(calls, 1);
});

test("ModernUIGame keeps only the active versioned cartridge stylesheet", () => {
  const originalDocument = globalThis.document;
  const oldLink = createStylesheetLink("old-game", "/games/old-game/theme.css");
  const activeLink = createStylesheetLink(
    "active-game",
    "/games/active-game/theme.css?v=old",
  );
  const links = [oldLink, activeLink];

  const doc = {
    links,
    head: {
      append(link) {
        link.owner = doc;
        links.push(link);
      },
    },
    querySelectorAll(selector) {
      assert.equal(selector, "link[data-cartridge-style]");
      return [...links];
    },
    createElement(name) {
      assert.equal(name, "link");
      const link = createStylesheetLink("", "");
      link.owner = doc;
      return link;
    },
  };
  oldLink.owner = doc;
  activeLink.owner = doc;
  globalThis.document = doc;

  try {
    ModernUIGame.prototype.loadCartridgeStylesheet.call(
      {},
      {
        id: "active-game",
        stylesheet: "./theme.css",
        assetVersion: "2027-01-01d",
      },
    );

    assert.equal(links.length, 1);
    assert.equal(links[0].dataset.cartridgeStyle, "active-game");
    assert.equal(links[0].href, "/games/active-game/theme.css?v=2027-01-01d");
  } finally {
    globalThis.document = originalDocument;
  }
});
