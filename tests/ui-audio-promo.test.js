import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("ambientAudio.js references existing MP3, boosted volume, and logs autoplay blocks", () => {
  const audioJs = fs.readFileSync(
    path.join(root, "apps/web-gateway/public/core/ambientAudio.js"),
    "utf8",
  );
  assert.match(audioJs, /\/assets\/aistudio\/Velvet_Stakes_ae9629ce\.mp3/);
  assert.match(audioJs, /DEFAULT_AMBIENT_VOLUME\s*=\s*0\.45/);
  assert.match(audioJs, /\[ambientAudio play blocked\]/);

  const mp3Path = path.join(
    root,
    "apps/web-gateway/public/assets/aistudio/Velvet_Stakes_ae9629ce.mp3",
  );
  assert.equal(
    fs.existsSync(mp3Path),
    true,
    "Velvet_Stakes_ae9629ce.mp3 must exist in web-gateway/public",
  );
});

test("home-modern.css keeps promo-rail close button high-contrast with z-index", () => {
  const css = fs.readFileSync(
    path.join(root, "apps/web-gateway/public/styles/home-modern.css"),
    "utf8",
  );
  assert.match(css, /\.promo-rail-card-close\s*\{[^}]*z-index:\s*3;/s);
});

test("GameLoader.js wires createGameSplash into cartridge mount lifecycle", () => {
  const loaderJs = fs.readFileSync(
    path.join(root, "apps/web-gateway/public/core/GameLoader.js"),
    "utf8",
  );
  assert.match(
    loaderJs,
    /import\s*\{\s*createGameSplash\s*\}\s*from\s*['"]\.\/gameSplash\.js['"]/,
  );
  assert.match(loaderJs, /createGameSplash\(/);
  assert.match(loaderJs, /splash\?\.hide\(\)/);
});
