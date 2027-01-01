import { createGameSplash } from "./gameSplash.js";

const ALLOWED_MODULE_PATHS = new Map([
  ["sun-stone", "/games/sun-stone/index.js"],
  ["candy-cluster", "/games/candy-cluster/index.js"],
  ["poker", "/games/poker/index.js"],
  ["lucky-slots", "/games/lucky-slots/index.js"],
  ["jungle-temple", "/games/jungle-temple/index.js"],
  ["solar-temple", "/games/solar-temple/index.js"],
  ["asgard-thunder", "/games/asgard-thunder/index.js"],
  ["neon-royale", "/games/neon-royale/index.js"],
  ["high-roller-cards", "/games/high-roller-cards/index.js"],
  ["vault-777", "/games/vault-777/index.js"],
  ["blackjack-classic", "/games/blackjack-classic/index.js"],
  ["roulette-european", "/games/roulette-european/index.js"],
  ["baccarat-lounge", "/games/baccarat-lounge/index.js"],
  ["video-poker-jacks", "/games/video-poker-jacks/index.js"],
  ["hilo-cards", "/games/hilo-cards/index.js"],
  ["plinko-baja", "/games/plinko-baja/index.js"],
  ["crash-baja", "/games/crash-baja/index.js"],
  ["dice-classic", "/games/dice-classic/index.js"],
  ["mariachi-slots", "/games/mariachi-slots/index.js"],
  ["neon-drift", "/games/neon-drift/index.js"],
  ["phantom-touchman", "/games/phantom-touchman/index.js"],
]);

function isValidGameInstance(instance) {
  return Boolean(
    instance &&
    typeof instance.mount === "function" &&
    typeof instance.unmount === "function",
  );
}

export function createUnavailableCartridge(
  manifest,
  reason = "Cartridge unavailable",
  doc = globalThis.document,
) {
  let box = null;

  return {
    manifest,
    async mount(container) {
      if (!container || !doc || typeof doc.createElement !== "function") return;
      if (typeof container.replaceChildren === "function") {
        container.replaceChildren();
      } else {
        container.textContent = "";
      }
      box = doc.createElement("div");
      box.className = "ll-unavailable-cartridge";
      box.dataset.gameId = manifest?.id ?? "unknown";

      const title = doc.createElement("strong");
      title.textContent = manifest?.title ?? "Game Unavailable";

      const msg = doc.createElement("p");
      msg.textContent = reason;

      if (typeof box.append === "function") {
        box.append(title, msg);
      } else {
        box.appendChild(title);
        box.appendChild(msg);
      }
      container.appendChild(box);
    },
    async unmount() {
      if (typeof box?.remove === "function") box.remove();
      box = null;
    },
  };
}

export function createGameLoader({
  importer = (url) => import(url),
  factories = null,
  allowlist = ALLOWED_MODULE_PATHS,
  doc = globalThis.document,
} = {}) {
  return async function loadGameCartridge(manifest) {
    if (!manifest || typeof manifest.id !== "string") {
      throw new Error("Invalid manifest for loader");
    }

    const factory = factories?.[manifest.id];
    if (typeof factory === "function") {
      const built = await factory(manifest);
      if (!isValidGameInstance(built)) {
        return createUnavailableCartridge(
          manifest,
          "Incompatible cartridge factory",
          doc,
        );
      }
      return built;
    }

    const entryUrl = allowlist.get(manifest.id);
    if (!entryUrl || !entryUrl.startsWith("/games/")) {
      return createUnavailableCartridge(
        manifest,
        "Cartridge route not allowlisted",
        doc,
      );
    }

    try {
      const version =
        typeof manifest.assetVersion === "string" &&
        manifest.assetVersion.trim()
          ? `?v=${encodeURIComponent(manifest.assetVersion.trim())}`
          : "";
      const mod = await importer(`${entryUrl}${version}`);
      const CartridgeClass = mod?.default;
      let instance = null;

      if (typeof CartridgeClass === "function") {
        instance = new CartridgeClass(manifest);
      } else if (typeof mod?.createCartridge === "function") {
        instance = mod.createCartridge({ manifest });
      } else if (typeof mod?.mount === "function") {
        let handle = null;
        instance = {
          manifest,
          async mount(container, ctx = {}) {
            if (typeof container?.replaceChildren === "function") {
              container.replaceChildren();
            }
            const splash =
              container && doc && typeof doc.createElement === "function"
                ? createGameSplash(container, {
                    title: manifest.title || manifest.id,
                    thumb: manifest.thumb || manifest.ui?.thumb || "",
                    mode: manifest.mode,
                  })
                : null;

            splash?.show("Loading game cartridge...");
            splash?.update("Loading game cartridge...", 35);

            try {
              if (
                manifest.mode === "authoritative" &&
                typeof globalThis.fetch === "function"
              ) {
                splash?.update("Waking game engine...", 70);
                try {
                  await globalThis.fetch("/api/wallet", {
                    credentials: "include",
                  });
                } catch {}
              }
              splash?.update("Preparing table...", 90);
              handle = await mod.mount({
                stage: container,
                dock: ctx.dockEl ?? null,
                manifest,
                gateway: ctx.gateway ?? null,
              });
            } finally {
              splash?.hide();
            }
          },
          onAction(action, payload) {
            if (typeof handle?.onAction === "function") {
              return handle.onAction(action, payload);
            }
            return undefined;
          },
          onEvent(name, payload) {
            if (
              name === "game:action" &&
              typeof handle?.onAction === "function"
            ) {
              return handle.onAction(
                payload?.action ||
                  manifest.ui?.primaryAction ||
                  manifest.primaryAction ||
                  "primary",
                payload,
              );
            }
            if (typeof handle?.onEvent === "function") {
              return handle.onEvent(name, payload);
            }
            return undefined;
          },
          async unmount() {
            if (typeof handle?.destroy === "function") {
              await handle.destroy();
            } else if (typeof handle?.unmount === "function") {
              await handle.unmount();
            }
            handle = null;
          },
        };
      } else {
        return createUnavailableCartridge(
          manifest,
          "Missing default cartridge export",
          doc,
        );
      }

      if (
        instance &&
        typeof instance.unmount !== "function" &&
        typeof instance.destroy === "function"
      ) {
        instance.unmount = async () => instance.destroy();
      }

      if (!isValidGameInstance(instance)) {
        return createUnavailableCartridge(
          manifest,
          "Cartridge missing mount/unmount",
          doc,
        );
      }

      // Normalize splash display for class-based/factory cartridges when running in a real DOM
      if (
        typeof mod?.mount !== "function" &&
        typeof instance.mount === "function"
      ) {
        const originalMount = instance.mount.bind(instance);
        instance.mount = async (container, ctx = {}) => {
          const canShowSplash = Boolean(
            container &&
            doc &&
            typeof doc.createElement === "function" &&
            typeof container.appendChild === "function" &&
            typeof container.querySelector === "function",
          );
          const splash = canShowSplash
            ? createGameSplash(container, {
                title: manifest.title || manifest.id,
                thumb: manifest.thumb || manifest.ui?.thumb || "",
                mode: manifest.mode,
              })
            : null;
          splash?.show("Loading game cartridge...");
          splash?.update("Preparing table...", 70);
          try {
            if (
              manifest.mode === "authoritative" &&
              typeof globalThis.fetch === "function"
            ) {
              splash?.update("Waking game engine...", 85);
              try {
                await globalThis.fetch("/api/wallet", {
                  credentials: "include",
                });
              } catch {}
            }
            return await originalMount(container, ctx);
          } finally {
            splash?.hide();
          }
        };
      }

      return instance;
    } catch {
      return createUnavailableCartridge(
        manifest,
        "Unable to load cartridge module",
        doc,
      );
    }
  };
}
