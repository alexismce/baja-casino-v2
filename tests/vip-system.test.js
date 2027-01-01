import test from "node:test";
import assert from "node:assert/strict";
import {
  VIP_TIERS,
  BADGE_DEFS,
  createDefaultVipState,
  getTierForXp,
  applyRoundToVipState,
  claimVipRewards,
  buildVipSnapshot,
} from "../apps/web-gateway/lib/vipSystem.js";

test("VIP tier lookup progresses accurately from Bronze through Diamond", () => {
  assert.equal(getTierForXp(0).current.id, "bronze");
  assert.equal(getTierForXp(249).current.id, "bronze");
  assert.equal(getTierForXp(250).current.id, "silver");
  assert.equal(getTierForXp(750).current.id, "gold");
  assert.equal(getTierForXp(1800).current.id, "platinum");
  assert.equal(getTierForXp(3500).current.id, "diamond");
  assert.equal(getTierForXp(9999).next, null);
  assert.equal(getTierForXp(9999).progressPercent, 100);
});

test("recording a losing round awards XP, cashback VC, and First Spin badge", () => {
  const res = applyRoundToVipState(
    createDefaultVipState(),
    { gameId: "sun-stone", bet: 100, payout: 0 },
    "2026-12-29T12:00:00.000Z"
  );
  assert.equal(res.xpEarned, 10);
  assert.equal(res.cashbackEarnedVC, 2); // Bronze 2% of 100 VC loss
  assert.equal(res.state.cashbackPendingVC, 2);
  assert.ok(res.newlyUnlockedBadges.some((b) => b.id === "first-round"));
});

test("crossing Silver tier grants tier-up bonus and unlocks higher cashback rate", () => {
  let state = createDefaultVipState();
  // Wager 2,500 VC in a single round (250 XP -> Silver)
  const up = applyRoundToVipState(state, { gameId: "vault-777", bet: 2500, payout: 0 });
  assert.equal(up.tierUp?.id, "silver");
  assert.equal(up.state.tierBonusPendingVC, 250);
  assert.ok(up.newlyUnlockedBadges.some((b) => b.id === "wager-1000"));

  // Next loss earns 5% Silver cashback instead of 2%
  const silverLoss = applyRoundToVipState(up.state, { gameId: "blackjack-classic", bet: 200, payout: 0 });
  assert.equal(silverLoss.cashbackEarnedVC, 10);
});

test("winning streak, big win, and 3-game explorer badges unlock properly", () => {
  let state = createDefaultVipState();
  state = applyRoundToVipState(state, { gameId: "sun-stone", bet: 50, payout: 100 }).state;
  state = applyRoundToVipState(state, { gameId: "vault-777", bet: 50, payout: 100 }).state;
  const third = applyRoundToVipState(state, { gameId: "blackjack-classic", bet: 50, payout: 200 });

  const ids = third.newlyUnlockedBadges.map((b) => b.id);
  assert.ok(ids.includes("three-games"));
  assert.ok(ids.includes("streak-3"));
  assert.ok(ids.includes("big-win"));
});

test("claiming cashback rewards zeros pending pools, logs history, and unlocks Cashback Collector", () => {
  const afterRound = applyRoundToVipState(
    createDefaultVipState(),
    { gameId: "sun-stone", bet: 2500, payout: 0 },
    "2026-12-29T12:00:00.000Z"
  );
  const claim = claimVipRewards(afterRound.state, "2026-12-29T12:01:00.000Z");

  assert.equal(claim.cashbackVC, 50); // 2% of 2500
  assert.equal(claim.tierBonusVC, 250); // Silver bonus
  assert.equal(claim.claimedVC, 300);
  assert.equal(claim.state.cashbackPendingVC, 0);
  assert.equal(claim.state.tierBonusPendingVC, 0);
  assert.equal(claim.state.cashbackClaimedTotalVC, 300);
  assert.equal(claim.state.recentRewards.length, 1);
  assert.ok(claim.newlyUnlockedBadges.some((b) => b.id === "first-cashback"));

  // Second claim does nothing
  const second = claimVipRewards(claim.state);
  assert.equal(second.claimedVC, 0);
});

test("buildVipSnapshot returns all tiers and badges with bounded progress", () => {
  const snap = buildVipSnapshot(createDefaultVipState());
  assert.equal(snap.tiers.length, VIP_TIERS.length);
  assert.equal(snap.badges.length, BADGE_DEFS.length);
  assert.equal(snap.badgesUnlockedCount, 0);
  assert.equal(snap.badgesTotalCount, 8);
});

test("applyRoundToVipState accepts phantom-touchman and rejects invalid game IDs, bets, and payouts", () => {
  const ptRes = applyRoundToVipState(createDefaultVipState(), { gameId: "phantom-touchman", bet: 25, payout: 0 });
  assert.equal(ptRes.xpEarned, 2);
  assert.ok(ptRes.state.gamesPlayed.includes("phantom-touchman"));

  assert.throws(() => applyRoundToVipState(createDefaultVipState(), { gameId: "poker", bet: 10, payout: 0 }));
  assert.throws(() => applyRoundToVipState(createDefaultVipState(), { gameId: "sun-stone", bet: -5, payout: 0 }));
  assert.throws(() => applyRoundToVipState(createDefaultVipState(), { gameId: "sun-stone", bet: 10, payout: -1 }));
});
