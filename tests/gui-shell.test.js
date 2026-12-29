import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const PUBLIC_DIR = path.resolve("apps/web-gateway/public");
const readPublic = (rel) => fs.readFileSync(path.join(PUBLIC_DIR, rel), "utf8");

test("index.html uses #shared-topbar and mountPageShell with no static header", () => {
  const html = readPublic("index.html");
  assert.match(html, /id=["']shared-topbar["']/);
  assert.match(html, /src=["']\/core\/page-bootstrap\.js["']/);
  assert.match(html, /data-page=["']home["']/);
  assert.doesNotMatch(html, /<header\s+class=["']topbar["']/);
});

test("sub-pages mount #shared-topbar", () => {
  const pages = [
    "pages/lobby.html",
    "pages/catalog.html",
    "pages/vip.html",
    "pages/legal.html",
    "pages/profile.html",
  ];
  for (const page of pages) {
    const html = readPublic(page);
    assert.match(html, /id=["']shared-topbar["']/, `${page} missing #shared-topbar`);
  }
});

test("pageShell.js routes Slot Games and Board Tables to filtered /lobby", () => {
  const js = readPublic("core/pageShell.js");
  assert.match(js, /\/lobby\?filter=slots/);
  assert.match(js, /\/lobby\?filter=tables/);
  assert.match(js, /effectiveActive/);
});

test("pageShell.js includes inline auth modal and topbar auth states", () => {
  const js = readPublic("core/pageShell.js");
  assert.match(js, /export function openAuthModal/);
  assert.match(js, /function renderLoggedOut/);
  assert.match(js, /function renderLoggedIn/);
  assert.match(js, /\/api\/auth\/login/);
  assert.match(js, /\/api\/auth\/register/);
  assert.match(js, /\/api\/auth\/logout/);
});

test("lobby.html has filter chips and no CSP-blocked bc-auto-filter inline script", () => {
  const html = readPublic("pages/lobby.html");
  assert.match(html, /data-filter=["']all["']/);
  assert.match(html, /data-filter=["']slots["']/);
  assert.match(html, /data-filter=["']tables["']/);
  assert.match(html, /data-filter=["']demo["']/);
  assert.doesNotMatch(html, /id=["']bc-auto-filter["']/);
});

test("tables.html redirects legacy /tables route to /lobby?filter=tables", () => {
  const html = readPublic("pages/tables.html");
  assert.match(html, /\/lobby\?filter=tables/);
  assert.match(html, /window\.location\.replace\(["']\/lobby\?filter=tables["']\)/);
});

test("profile.html exposes edit-profile form wired to /api/profile", () => {
  const html = readPublic("pages/profile.html");
  assert.match(html, /id=["']edit-profile-form["']/);
  assert.match(html, /\/api\/profile/);
  assert.match(html, /display_name/);
  assert.match(html, /avatar_url/);
});

test("home-modern.css defines desktop promo rail and hides it on mobile", () => {
  const css = readPublic("styles/home-modern.css");
  assert.match(css, /\.desktop-promo-rail/);
  assert.match(css, /@media\s*\(max-width:\s*1319px\)/);
  assert.match(css, /display:\s*none\s*!important/);
});