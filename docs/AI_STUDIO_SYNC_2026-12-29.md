# AI Studio Sync Snapshot (929408c..126db5f)
- **Date:** 2026-12-29
- **Head Commit:** 126db5f (main)
- **Tests:** 141 passing, 0 failing

## Key Changes Pulled
- **VIP System (126db5f):** apps/web-gateway/lib/vipSystem.js, routes/vip.js, public/core/vip-page.js, pages/vip.html, tests/vip-system.test.js
- **Auth Gate (ba673e9):** public/core/authGate.js, public/core/profile-page.js, routes/profile-auth.js
- **Ambient Audio (31a1c2b):** public/core/ambientAudio.js, assets/aistudio/Velvet_Stakes_ae9629ce.mp3
- **UI & Legacy Cleanup (67b4528):** Consolidated into pageShell.js & home-modern.css; removed suite-router.js, home-modern.js, slotArtLoader.js, slotArtPreview.js, and styles/legacy/*.css
- **Cartridge Refactor:** Removed legacy cartridge.js from asgard-thunder, high-roller-cards, jungle-temple, lucky-slots, neon-royale, solar-temple. Upgraded blackjack-classic and vault-777 with dedicated index.js + theme.css + manifest.json.

## Locked Cartridge Architecture
- Required files per game in games/<slug>/: manifest.json, index.js, theme.css (NO cartridge.js)
- Must use mode: "demoOnly" (VC-only, no demo settlement)
- Must pass safeDom / no unsafe DOM sinks check
- Must be registered in games/catalog.json and verified with npm test
