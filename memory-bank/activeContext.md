# Active Context — Baja Casino / Lucky Lounge

- **Static Asset Root:** `apps/web-gateway/public/` (NOT repo-root `public/`, which only holds `assets/`).
- **Auth Form Placement:** `apps/web-gateway/public/auth-form.html`, `apps/web-gateway/public/styles/auth-form.css`, and `apps/web-gateway/public/js/auth-form.js`.
- **Auth & DB Alignment:** Treat `auth-form.html` as a UI/gate layer alongside existing `apps/web-gateway/routes/profile-auth.js`, `apps/web-gateway/public/core/authGate.js`, `database/migrations/005_user_auth.sql`, `006_user_auth_state.sql`, and `services/game-engine/db/migrations/20261230_registration_and_gift_cards.sql`.
- **Payload Fields:** `username`, `displayName`, `email`, `password`, `dateOfBirth`, `country`, `state`, `city`, `phone`.
- **Media / Build Hygiene:** Watch duplicate `pomelli_business_profile_image_1222*.png`, `bg_sunstone.png`, and `public/assets/ai_studio/lucky-lounge.zip` before Railway deploys.
- [2026-12-30 05:52] Wired /api/auth/register to profile-auth.js
