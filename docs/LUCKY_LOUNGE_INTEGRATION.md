# Lucky Lounge (`lucky-lounge-casino-366f8f17-63c3-44d6-9169-f66e4e303446`) → `baja-casino-v2` Integration Kit

> **Workspace status:** The standalone TypeScript build (`lucky-lounge-casino-366f8f17-63c3-44d6-9169-f66e4e303446`) is **not** currently present in this repository—only 5 reference sprite PNGs exist under `docs/art-direction/artwork-inbox-refs/lucky-lounge-casino-366f8f17-63c3-44d6-9169-f66e4e303446/assets/sprites/`.
>
> All `baja-casino-v2` **server-side** pieces documented below are already implemented and tested in this workspace. Once you drop the standalone TypeScript project into the repo (or build it externally into `apps/web-gateway/public/lucky-lounge/`), apply the client checklist below to finish wiring it end-to-end.

---

## 1. Where to Mount `/lucky-lounge/` in `web-gateway`

In `apps/web-gateway/server.js`:
- `express.static("apps/web-gateway/public")` runs **unauthenticated** (HTTP `200`) **before** `/games` (which requires `ll_session` auth).
- Place the built Lucky Lounge bundle and assets at:

```text
apps/web-gateway/public/lucky-lounge/
  index.html
  dist/bundle.js
  assets/audio/*
  assets/fonts/*.ttf
  assets/sprites/*.png
  assets/bg_*.webp   (converted from bg_*.png — see Section 6)
  vendor/            (self-hosted Three.js / Rapier / Phaser — required by CSP)
```

- Configure the Lucky Lounge app's asset base path dynamically (e.g., `const BASE_URL = window.__LUCKY_LOUNGE_BASE__ || new URL('.', document.baseURI).pathname;`) so `/lucky-lounge/dist/bundle.js` and every asset return HTTP `200` with zero `401`/`404`s.

---

## 2. Backend-Authoritative Endpoints & Game ID Aliases

`POST /api/game/action` accepts both canonical `baja-casino-v2` IDs and Lucky Lounge aliases (normalized server-side via `GAME_ID_ALIASES` in `apps/web-gateway/server.js`):

| Lucky Lounge Alias | Canonical `gameId` | Supported `action`s | Dev Fallback | External Postgres Engine |
| :--- | :--- | :--- | :--- | :--- |
| `vault777` | `vault-777` | `spin` | Active | Enabled via `ENABLE_VAULT_777=true` |
| `sunstone` | `sun-stone` | `spin` | Active | Enabled via `ENABLE_SUN_STONE=true` |
| `phantom-touchman` | `phantom-touchman` | `spin` | Active | Enabled via `ENABLE_PHANTOM_TOUCHMAN=true` |
| `dice-classic` | `dice-classic` | `roll` | Active | Enabled via `ENABLE_DICE_CLASSIC=true` |
| `blackjack` | `blackjack-classic` | `deal`, `hit`, `stand`, `double` | Active (`devBlackjackHands`) | **Kept fail-closed (`422`)** until `blackjack_hands` DB table is added |

### Wallet Read (`GET /api/wallet`)
- Requires authenticated `ll_session` cookie (`401 LOGIN_REQUIRED` when unauthenticated).
- Response: `{ balance: number, mode?: "in-memory" }`
- Client rule: Sync `#hud-balance` strictly to `balance` (or `newBalance` / `currentBalance` on settled action responses). Keep local profile switching (`Guest` / nicknames) **only** as an explicit offline/preview fallback on `401` or network failure.

### Round Action (`POST /api/game/action`)
- Headers: `Content-Type: application/json`, `credentials: "include"` (same-origin `Origin` header required).
- Request body:
  ```json
  {
    "gameId": "vault777",
    "action": "spin",
    "idempotencyKey": "crypto.randomUUID()",
    "payload": { "bet": 25 }
  }
  ```
- Blackjack follow-up (`hit`, `stand`, `double`):
  ```json
  {
    "gameId": "blackjack",
    "action": "hit",
    "idempotencyKey": "crypto.randomUUID()",
    "payload": { "handId": "<handId returned by deal>" }
  }
  ```
- Settled response:
  ```json
  {
    "roundId": "uuid",
    "gameId": "vault-777",
    "bet": 25,
    "payout": 50,
    "deltaVC": 25,
    "newBalance": 1025,
    "state": {}
  }
  ```
- On `replayed: true`, use `currentBalance` (if present) or `newBalance` without double-counting wins.
- On `503 { error: "ACTION_STATUS_UNKNOWN", retryWithSameKey: true }`, retry with the **exact same `idempotencyKey`**.

---

## 3. Verified Server Paytables (Parity Reference)

Your client helpers (`src/games/slotsData.ts`, `src/games/blackjackEngine.ts`) **must** match these exact server rules:

### `vault-777` (`services/game-engine/games/vault-777/engine.js`)
- **Allowed bets:** `[10, 25, 50, 100, 250]` (strict — `500` is rejected with `INVALID_BET`)
- **Reel weights:** `777: 3`, `diamond: 5`, `gold-bar: 3`, `bell: 4`, `key: 5` (total `20`)
- **Triple multipliers (× bet):** `777: 25×`, `diamond: 15×`, `gold-bar: 10×`, `bell: 6×`, `key: 4×`
- **Any pair:** `1×` bet (stake return)
- **Exact theoretical RTP:** `95.5%`

### `sun-stone` (`services/game-engine/games/sun-stone/engine.js`)
- **Allowed bets:** `[10, 25, 50, 100, 250]`
- **Grid:** `5×3`, **9 paylines**, equal symbol weights (`sun`, `jaguar`, `eagle`, `gem`, `bars`)
- **Line payouts (× bet):** `3-match: 2×`, `4-match: 2×`, `5-match: 6×`
- **Scatter (`sun`):** `6+` suns anywhere pays `3×` bet
- **Theoretical RTP:** `96.0%`

### `blackjack-classic` (`services/game-engine/games/blackjack-classic/engine.js`)
- **Allowed bets:** `[10, 25, 50, 100, 250, 500]`
- **Rules:** Fresh 52-card CSPRNG Fisher-Yates deck per hand, dealer hits `< 17` and stands on `17+` (soft or hard), hole card redacted (`rank: "?"`, `hidden: true`) until settled.
- **Payouts (total return × stake):** Natural Blackjack `2.5×` (`Math.floor`, 3:2), Standard win / dealer bust `2×`, Push `1×`, Loss / bust `0`.
- **Double down:** Allowed only on initial 2-card hand (`canDouble: true`), deducts an additional `initialBet`, draws 1 card, and auto-stands.

### Cabinet Bonus Indicators Note
The custom Lucky Lounge indicators (`Midnight Wilds`, `Royal Cocktail Spins`, `Solar Free Spins`) exist only in the external TypeScript build and are **not** server-triggered by `vault-777` or `sun-stone`. Either treat them strictly as visual progress meters reconciled to settled `state` / `payout` receipts, or add corresponding server bonus state fields before awarding VC.

---

## 4. CSP & 3D Dependency Checklist

`apps/web-gateway/server.js` enforces:
```text
default-src 'self'; object-src 'none'; frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app
```
- **No external CDN imports** in `<importmap>` (e.g., `unpkg.com`, `cdn.jsdelivr.net`, `esm.sh` will be blocked). Bundle or self-host Three.js, Rapier, and Phaser inside `/lucky-lounge/vendor/` and deduplicate instances against the global Phaser 4 script.
- **No unsafe DOM sinks:** Do not use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or `document.write` (enforced by `tests/unsafe-dom-regression.test.js`).
- **No inline scripts or inline `onclick=` / `onerror=` attributes:** Attach `img.addEventListener('error', ...)` programmatically in TS so CSP never blocks fallback handlers.
- Keep `src/webglCapability.ts` gating `ReelStage3D.ts` and `LoungeScene.ts` cleanly so headless/low-GPU clients degrade to 2D canvas/DOM without console errors.

---

## 5. Lobby Gating & Accessibility Checklist

- Toggle `#title-overlay` strictly via `.hidden` class (never inline `display` overrides that fight CSS).
- Once assets/bootstrap complete, clear `data-gate="loading"`, `disabled`, and `aria-disabled` on `#btn-enter`.
- Trap `Tab` focus inside open modals, restore focus to trigger on close, and close modals on `Escape`.
- Ensure `.modal-body` allows text selection (`user-select: text`).
- Allow pinch-zoom in `<meta name="viewport">` (avoid `user-scalable=no` / `maximum-scale=1`).

---

## 6. Asset Optimization (`bg_*.png` → WebP)

Once the standalone `assets/bg_*.png` files are copied into `apps/web-gateway/public/lucky-lounge/assets/`, convert them to WebP:

```bash
for f in apps/web-gateway/public/lucky-lounge/assets/bg_*.png; do
  ffmpeg -y -i "$f" -c:v libwebp -quality 82 "${f%.png}.webp"
done
```

Keep matching `.png` fallbacks or CSS gradient fallbacks via programmatic `error` listeners if supporting older browsers.

---

## 7. Railway `web-gateway` Deployment Checklist

1. Confirm `apps/web-gateway/public/lucky-lounge/dist/bundle.js` and assets are committed and return HTTP `200`.
2. Verify `npm test` passes (all existing tests + `tests/blackjack-classic-engine.test.js`).
3. Verify `GET /api/wallet` and `POST /api/game/action` return `401` unauthenticated and zero `500`s authenticated.
4. Keep `ENABLE_BLACKJACK_CLASSIC` unset/false in Railway Postgres mode until a `blackjack_hands` migration persists multi-step hands across replicas.
5. Verify `/lobby`, `/catalog`, `/tables`, `/vip`, `/legal`, and `/lucky-lounge/` load with zero console errors, zero CSP violations, and zero 404s.
