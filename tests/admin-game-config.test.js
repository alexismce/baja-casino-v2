import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createGameConfigStore } from '../apps/web-gateway/lib/gameConfigStore.js';
import { createAdminGamesRouter } from '../apps/web-gateway/routes/adminGames.js';

const ROOT = process.cwd();

describe('Admin console live game configuration bridge', () => {
  it('loads all 14 catalog games with accurate defaults and engine flags', async () => {
    const store = createGameConfigStore({ pgPool: null });
    const games = await store.loadAll();
    assert.equal(games.length, 14);

    const sunStone = games.find((g) => g.game_id === 'sun-stone');
    const phantom = games.find((g) => g.game_id === 'neon-drift');
    const touchman = games.find((g) => g.game_id === 'phantom-touchman');
    assert.ok(sunStone);
    assert.equal(sunStone.authoritativeRegistered, true);
    assert.ok(phantom);
    assert.equal(phantom.title, 'Phantom Duchess');
    assert.equal(phantom.authoritativeRegistered, false);
    assert.ok(touchman);
    assert.equal(touchman.title, 'Phantom Touchman');
    assert.equal(touchman.authoritativeRegistered, true);
  });

  it('persists overrides in memory mode, records audit history, projects onto manifests, and resets cleanly', async () => {
    const store = createGameConfigStore({ pgPool: null });
    const patchRes = await store.update(
      'neon-drift',
      { enabled: false, rtp_bps: 9200, min_bet: 25, max_bet: 100, maintenance_msg: 'Haunted tuning' },
      'owner@example.com'
    );
    assert.equal(patchRes.storageMode, 'memory');
    assert.equal(patchRes.game.enabled, false);
    assert.equal(patchRes.game.house_edge_bps, 800);

    // Reject promoting a non-engine game to authoritative settlement
    const badPromote = await store.update('neon-drift', { demo_only: false }, 'owner@example.com');
    assert.equal(badPromote.error, 'ENGINE_NOT_REGISTERED');

    // Reject min_bet > max_bet
    const badLimits = await store.update('neon-drift', { min_bet: 500, max_bet: 100 }, 'owner@example.com');
    assert.equal(badLimits.error, 'MIN_BET_EXCEEDS_MAX_BET');

    // Live manifest projection reflects admin controls
    const rawManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'games/neon-drift/manifest.json'), 'utf8'));
    const merged = store.applyToManifest(rawManifest, patchRes.game);
    assert.equal(merged.enabled, false);
    assert.equal(merged.maintenanceMsg, 'Haunted tuning');
    assert.equal(merged.economy.rtpBps, 9200);
    assert.equal(merged.economy.minBet, 25);
    assert.equal(merged.economy.maxBet, 100);
    assert.deepEqual(merged.economy.availableBets, [25, 50, 100]);
    assert.equal(merged.demoOnly, true);

    const audit = await store.getAudit(5);
    assert.ok(audit.length >= 1);
    assert.equal(audit[0].game_id, 'neon-drift');

    const resetRes = await store.reset('neon-drift', 'owner@example.com');
    assert.equal(resetRes.game.enabled, true);
    assert.equal(resetRes.game.maintenance_msg, null);
  });

  it('keeps admin console HTML/JS/CSS CSP-safe and mounts Express router cleanly', () => {
    const html = fs.readFileSync(path.join(ROOT, 'apps/web-gateway/public/pages/admin.html'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'apps/web-gateway/public/js/admin.js'), 'utf8');
    assert.equal(html.includes('<style>'), false, 'admin.html must not contain inline <style>');
    assert.equal(html.includes('<script type="module">'), false, 'admin.html must not contain inline <script>');
    assert.equal(html.includes('/js/admin.js'), true);
    assert.equal(html.includes('/styles/admin.css'), true);
    assert.equal(html.includes('id="cfg-rtp-slider"'), true);
    assert.equal(html.includes('id="cfg-rtp-pct"'), true);
    assert.equal(html.includes('id="cfg-rtp"'), true);
    assert.equal(html.includes('id="btn-apply-rtp"'), true);
    for (const sink of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write']) {
      assert.equal(js.includes(sink), false, `Forbidden DOM sink in admin.js: ${sink}`);
    }

    const router = createAdminGamesRouter({ pgPool: null });
    assert.equal(typeof router, 'function');
  });

  it('simulates adjusted RTP accurately across sun-stone and blackjack-classic via admin router', async () => {
    const store = createGameConfigStore({ pgPool: null });
    const router = createAdminGamesRouter({ pgPool: null, configStore: store });

    const invokeRouter = (method, urlPath, body) =>
      new Promise((resolve, reject) => {
        const req = {
          method,
          url: urlPath,
          path: urlPath,
          originalUrl: urlPath,
          body,
          query: {},
          params: {},
          headers: {},
          authUser: { id: 'admin-1', email: 'owner@example.com', role: 'admin', isAdmin: true }
        };
        const res = {
          statusCode: 200,
          status(code) { this.statusCode = code; return this; },
          json(payload) { resolve({ status: this.statusCode, body: payload }); }
        };
        router(req, res, (err) => (err ? reject(err) : reject(new Error('Route not handled'))));
      });

    const patchRes = await invokeRouter('PATCH', '/sun-stone', { rtp_bps: 8100 });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.game.rtp_bps, 8100);

    const simSun = await invokeRouter('POST', '/sun-stone/simulate', { bet: 100, rounds: 12000 });
    assert.equal(simSun.status, 200);
    assert.equal(simSun.body.targetRtpBps, 8100);
    assert.ok(
      simSun.body.observedRtpPct >= 75 && simSun.body.observedRtpPct <= 87,
      `Expected sun-stone sim RTP near 81%, got ${simSun.body.observedRtpPct}%`
    );

    const simBj = await invokeRouter('POST', '/blackjack-classic/simulate', { bet: 100, rounds: 4000, rtp_bps: 9000 });
    assert.equal(simBj.status, 200);
    assert.equal(simBj.body.action, 'full_hand_basic');
    assert.ok(
      simBj.body.observedRtpPct >= 82 && simBj.body.observedRtpPct <= 96,
      `Expected blackjack-classic sim RTP near 90%, got ${simBj.body.observedRtpPct}%`
    );
  });

  it('fixes Phantom Duchess overlay hidden rule and includes floating & haunted phantoms', () => {
    const css = fs.readFileSync(path.join(ROOT, 'games/neon-drift/theme.css'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'games/neon-drift/index.js'), 'utf8');
    assert.equal(css.includes('.pd-overlay[hidden]'), true);
    assert.equal(css.includes('.pd-overlay.is-open'), true);
    assert.equal(js.includes('setOverlayVisible('), true);
    assert.equal(js.includes('pd-phantom-layer'), true);
    assert.equal(js.includes('spawnPhantoms('), true);
    assert.equal(js.includes('spawnRisingGhost('), true);
  });
});
