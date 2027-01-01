import { test, expect } from "@playwright/test";

const BASE_URL = process.env.E2E_BASE_URL || "https://baja-casino.com";
const RUN_ID = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const TEST_USERNAME = process.env.TEST_USERNAME || `bc_${RUN_ID}`.slice(0, 24);
const TEST_EMAIL = process.env.TEST_EMAIL || `alexismce+${RUN_ID}@gmail.com`;

test("Fill and complete Create Account registration on baja-casino.com", async ({ page }) => {
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });

  const displayName = page.locator("#gate-display-name, #reg-display-name").first();
  if (!(await displayName.isVisible().catch(() => false))) {
    const createTab = page
      .locator('[data-auth-tab="register"], [data-mode="register"], button, [role="tab"]')
      .filter({ hasText: /create account/i })
      .first();
    await createTab.click();
  }

  await expect(displayName).toBeVisible({ timeout: 15000 });

  const username = page.locator("#gate-username, #reg-username").first();
  await username.fill(TEST_USERNAME);
  await displayName.fill("Alexis Felix");

  const passwordInputs = page.locator('input[type="password"]:visible');
  await passwordInputs.nth(0).fill("Password123@@");
  if ((await passwordInputs.count()) > 1) {
    await passwordInputs.nth(1).fill("Password123@@");
  }

  const email = page.locator('#gate-email, #reg-email, input[type="email"]').first();
  await email.fill(TEST_EMAIL);

  const dob = page.locator('#gate-dob, #reg-dob, input[type="date"]').first();
  await dob.fill("1988-07-28");

  const country = page.locator("#gate-country, #reg-country, select").filter({ hasText: /mexico/i }).first();
  if (await country.count()) {
    await country.selectOption({ value: "MX" }).catch(async () => {
      await country.selectOption({ label: "Mexico (MX)" });
    });
  }

  const state = page.locator("#gate-state, #reg-state").first();
  if (await state.count()) {
    const tag = await state.evaluate((el) => el.tagName.toLowerCase());
    if (tag === "select") {
      await state.selectOption({ label: "Baja California" }).catch(async () => {
        await state.selectOption("Baja California");
      });
    } else {
      await state.fill("Baja California");
    }
  }

  const city = page.locator("#gate-city, #reg-city, input[placeholder*='tijuana' i]").first();
  if (await city.isVisible().catch(() => false)) {
    await city.fill("Tijuana");
  }

  const phone = page.locator('#gate-phone, #reg-phone, input[type="tel"]').first();
  if (await phone.isVisible().catch(() => false)) {
    await phone.fill("+526643663767");
  }

  const secretQuestion = page.locator('select[name*="secret" i], select[id*="secret" i], select[id*="question" i]').first();
  if (await secretQuestion.count()) {
    const firstOpt = await secretQuestion.locator("option").nth(1).getAttribute("value").catch(() => null);
    if (firstOpt) await secretQuestion.selectOption(firstOpt).catch(() => {});
  }

  const secretAnswer = page.locator('input[name*="answer" i], input[id*="answer" i], input[placeholder*="answer" i]').first();
  if (await secretAnswer.isVisible().catch(() => false)) {
    await secretAnswer.fill("Lisha");
  }

  const termsBox = page.locator("#gate-accepted-terms, #reg-age-terms").first();
  if (await termsBox.count()) {
    await termsBox.check({ force: true });
  }

  await expect(username).toHaveValue(TEST_USERNAME);
  await expect(email).toHaveValue(TEST_EMAIL);

  const submitBtn = page.getByRole("button", { name: /create account/i }).last();
  const registerResponsePromise = page
    .waitForResponse(
      (res) => /register|signup|auth/i.test(res.url()) && res.request().method() === "POST",
      { timeout: 30000 }
    )
    .catch(() => null);

  await submitBtn.click();

  const registerResponse = await registerResponsePromise;
  if (registerResponse) {
    const status = registerResponse.status();
    const body = await registerResponse.text().catch(() => "");
    console.log("\n=== REGISTER DEBUG ===");
    console.log("URL:", registerResponse.url());
    console.log("STATUS:", status);
    console.log("BODY:", body);
    console.log("======================\n");
    if (status >= 400) {
      await page.pause();
    }
    expect(status, `Registration failed with ${status}: ${body}`).toBeLessThan(400);
  }

  await Promise.race([
    expect(displayName).toBeHidden({ timeout: 30000 }),
    page.waitForURL((url) => !/login|register|auth/i.test(url.pathname), { timeout: 30000 }),
    page.getByText(/welcome|lounge|sign out|logout|balance/i).first().waitFor({ state: "visible", timeout: 30000 }),
  ]);
});