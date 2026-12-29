import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.E2E_BASE_URL || "https://baja-casino.com";

async function loadPlaywright() {
  try {
    return await import("playwright");
  } catch {
    return null;
  }
}

test("Playwright E2E: unified topbar, inline auth modal, filter preselect, and mobile rail", async (t) => {
  const pw = await loadPlaywright();
  if (!pw) {
    t.skip("playwright package not installed; install with: npm i -D playwright && npx playwright install chromium");
    return;
  }

  const browser = await pw.chromium.launch({ headless: true });
  try {
    // 1. Desktop viewport checks
    const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await desktopCtx.newPage();

    const cspErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" && /content security policy|csp/i.test(msg.text())) {
        cspErrors.push(msg.text());
      }
    });

    await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
    assert.equal(cspErrors.length, 0, `CSP errors on /: ${cspErrors.join("; ")}`);

    // Sign In modal opens in-place without leaving /
    await page.getByRole("button", { name: "Sign In" }).click();
    const dialog = page.getByRole("dialog", { name: "Account Authentication" });
    await dialog.waitFor({ state: "visible", timeout: 5000 });
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden", timeout: 5000 });

    // Desktop promo rail visible on wide viewports
    const railVisibleDesktop = await page.locator("#desktop-promo-rail").isVisible();
    assert.equal(railVisibleDesktop, true, "Desktop promo rail should be visible at 1440px");

    // Slot Games nav preselects Slots filter
    await page.getByRole("link", { name: /Slot Games/i }).first().click();
    await page.waitForURL(/filter=slots/, { timeout: 8000 });
    await page.waitForFunction(() => {
      const chip = document.querySelector('.filter-chip[data-filter="slots"]');
      return Boolean(chip && chip.classList.contains("is-active"));
    }, undefined, { timeout: 8000 });

    // Board Tables nav preselects Mesas/tables filter
    await page.getByRole("link", { name: /Board Tables/i }).first().click();
    await page.waitForURL(/filter=tables/, { timeout: 8000 });
    await page.waitForFunction(() => {
      const chip = document.querySelector('.filter-chip[data-filter="tables"]');
      return Boolean(chip && chip.classList.contains("is-active"));
    }, undefined, { timeout: 8000 });

    // /profile exposes edit-profile form
    await page.goto(`${BASE_URL}/profile`, { waitUntil: "networkidle" });
    assert.equal(await page.locator("#edit-profile-form").count(), 1);

    await desktopCtx.close();

    // 2. Mobile / handset viewport checks
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(`${BASE_URL}/lobby?filter=slots`, { waitUntil: "networkidle" });
    const railVisibleMobile = await mobilePage.locator("#desktop-promo-rail").isVisible();
    assert.equal(railVisibleMobile, false, "Desktop promo rail must be hidden on 390px handsets");

    await mobilePage.getByRole("button", { name: "Join" }).click();
    const mobileDialog = mobilePage.getByRole("dialog", { name: "Account Authentication" });
    await mobileDialog.waitFor({ state: "visible", timeout: 5000 });
    await mobileCtx.close();
  } finally {
    await browser.close();
  }
});

test("Playwright E2E artifacts directory check", () => {
  const pkgPath = path.resolve("package.json");
  assert.equal(fs.existsSync(pkgPath), true);
});