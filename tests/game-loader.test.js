import test from "node:test";
import assert from "node:assert/strict";
import { createGameLoader } from "../apps/web-gateway/public/core/GameLoader.js";

function createStubDocument() {
  return {
    createElement(tag) {
      const el = {
        tagName: tag.toUpperCase(),
        className: "",
        dataset: {},
        textContent: "",
        children: [],
        append(...nodes) {
          this.children.push(...nodes);
        },
        appendChild(node) {
          this.children.push(node);
        },
      };
      return el;
    },
  };
}

function createStubContainer() {
  const children = [];
  return {
    children,
    replaceChildren() {
      children.length = 0;
    },
    appendChild(node) {
      children.push(node);
      node.remove = () => {
        const index = children.indexOf(node);
        if (index >= 0) children.splice(index, 1);
      };
    },
  };
}

test("GameLoader rejects unallowlisted cartridge with explicit unavailable view", async () => {
  const loader = createGameLoader({
    doc: createStubDocument(),
    importer: async () => {
      throw new Error("Should not import");
    },
  });
  const manifest = { id: "evil-game", title: "Evil", mode: "demoOnly" };
  const instance = await loader(manifest);
  const container = createStubContainer();
  await instance.mount(container);

  assert.equal(container.children.length, 1);
  assert.equal(container.children[0].dataset.gameId, "evil-game");

  const newerNode = { id: "newer-content" };
  container.appendChild(newerNode);
  await instance.unmount();
  assert.deepEqual(container.children, [newerNode]);
});

test("GameLoader loads allowlisted module and preserves demoOnly metadata", async () => {
  const loader = createGameLoader({
    doc: createStubDocument(),
    importer: async (url) => {
      assert.equal(url, "/games/poker/index.js");
      return {
        default: class PokerStub {
          constructor(m) {
            this.manifest = m;
          }
          async mount() {}
          async unmount() {}
        },
      };
    },
  });
  const manifest = {
    id: "poker",
    title: "Poker Lounge (Demo)",
    mode: "demoOnly",
  };
  const instance = await loader(manifest);
  assert.equal(instance.manifest.id, "poker");
  assert.equal(typeof instance.unmount, "function");
});
