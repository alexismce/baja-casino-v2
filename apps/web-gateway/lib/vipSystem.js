/* ==========================================================================
   Baja Casino — VIP Tier Progression, Cashback & Unlockable Badges Domain
   VC-Only · Pure logic (shared by Express routes & unit tests)
   ========================================================================== */

export const VIP_TIERS = [
  {
    id: "bronze",
    name: "Bronze",
    minXp: 0,
    cashbackRate: 0.02,
    tierBonusVC: 0,
    color: "#cd7f32",
    perks: ["Core lounge access", "2% VC cashback on net losses", "Starter badge track"],
  },
  {
    id: "silver",
    name: "Silver",
    minXp: 250,
    cashbackRate: 0.05,
    tierBonusVC: 250,
    color: "#cbd5e1",
    perks: ["5% VC cashback on net losses", "+250 VC Silver tier bonus", "Enhanced bet limits"],
  },
  {
    id: "gold",
    name: "Gold",
    minXp: 750,
    cashbackRate: 0.08,
    tierBonusVC: 600,
    color: "#f5c451",
    perks: ["8% VC cashback on net losses", "+600 VC Gold tier bonus", "VIP spotlight access"],
  },
  {
    id: "platinum",
    name: "Platinum",
    minXp: 1800,
    cashbackRate: 0.12,
    tierBonusVC: 1500,
    color: "#38bdf8",
    perks: ["12% VC cashback on net losses", "+1,500 VC Platinum bonus", "High-roller table perks"],
  },
  {
    id: "diamond",
    name: "Diamond",
    minXp: 3500,
    cashbackRate: 0.18,
    tierBonusVC: 3500,
    color: "#c084fc",
    perks: ["18% VC cashback on net losses", "+3,500 VC Diamond bonus", "Exclusive Diamond Crown badge"],
  },
];

export const BADGE_DEFS = [
  {
    id: "first-round",
    name: "First Spin",
    icon: "✦",
    rarity: "common",
    description: "Complete your first game round in the lounge.",
    target: 1,
    metric: (s) => s.roundsPlayed,
  },
  {
    id: "ten-rounds",
    name: "Lounge Regular",
    icon: "♠",
    rarity: "common",
    description: "Play 10 total rounds across any active games.",
    target: 10,
    metric: (s) => s.roundsPlayed,
  },
  {
    id: "wager-1000",
    name: "High Roller",
    icon: "◆",
    rarity: "rare",
    description: "Wager 1,000 total Virtual Credits.",
    target: 1000,
    metric: (s) => s.totalWageredVC,
  },
  {
    id: "three-games",
    name: "All-Access Explorer",
    icon: "◈",
    rarity: "rare",
    description: "Play at least 3 different active casino games.",
    target: 3,
    metric: (s) => (Array.isArray(s.gamesPlayed) ? s.gamesPlayed.length : 0),
  },
  {
    id: "streak-3",
    name: "Hot Streak",
    icon: "⚡",
    rarity: "epic",
    description: "Win 3 consecutive rounds.",
    target: 3,
    metric: (s) => s.bestStreak,
  },
  {
    id: "big-win",
    name: "Jackpot Hunter",
    icon: "★",
    rarity: "epic",
    description: "Land a single win worth 3× your bet or higher.",
    target: 1,
    metric: (s) => (s.hasBigWin ? 1 : 0),
  },
  {
    id: "first-cashback",
    name: "Cashback Collector",
    icon: "◎",
    rarity: "rare",
    description: "Claim your first Virtual Credits cashback reward.",
    target: 1,
    metric: (s) => (s.cashbackClaimsCount > 0 ? 1 : 0),
  },
  {
    id: "tier-diamond",
    name: "Diamond Crown",
    icon: "♛",
    rarity: "legendary",
    description: "Reach the elite Diamond VIP tier.",
    target: 3500,
    metric: (s) => s.xp,
  },
];

export const ALLOWED_VIP_GAMES = new Set([
  "sun-stone",
  "candy-cluster",
  "vault-777",
  "blackjack-classic",
  "roulette-european",
  "baccarat-lounge",
  "video-poker-jacks",
  "hilo-cards",
  "plinko-baja",
  "crash-baja",
  "dice-classic",
  "mariachi-slots",
  "neon-drift",
  "phantom-touchman",
]);

export function createDefaultVipState() {
  return {
    xp: 0,
    roundsPlayed: 0,
    totalWageredVC: 0,
    totalWonVC: 0,
    biggestWinVC: 0,
    hasBigWin: false,
    currentStreak: 0,
    bestStreak: 0,
    gamesPlayed: [],
    cashbackPendingVC: 0,
    tierBonusPendingVC: 0,
    tierBonusesGranted: ["bronze"],
    cashbackClaimedTotalVC: 0,
    cashbackClaimsCount: 0,
    unlockedBadges: {}, // { [badgeId]: ISO timestamp }
    recentRewards: [], // [{ id, type, amountVC, tier, createdAt }]
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeVipState(raw) {
  const base = createDefaultVipState();
  if (!raw || typeof raw !== "object") return base;

  return {
    xp: Math.max(0, Math.floor(Number(raw.xp) || 0)),
    roundsPlayed: Math.max(0, Math.floor(Number(raw.roundsPlayed) || 0)),
    totalWageredVC: Math.max(0, Math.floor(Number(raw.totalWageredVC) || 0)),
    totalWonVC: Math.max(0, Math.floor(Number(raw.totalWonVC) || 0)),
    biggestWinVC: Math.max(0, Math.floor(Number(raw.biggestWinVC) || 0)),
    hasBigWin: Boolean(raw.hasBigWin),
    currentStreak: Math.max(0, Math.floor(Number(raw.currentStreak) || 0)),
    bestStreak: Math.max(0, Math.floor(Number(raw.bestStreak) || 0)),
    gamesPlayed: Array.isArray(raw.gamesPlayed)
      ? [...new Set(raw.gamesPlayed.filter((g) => typeof g === "string" && ALLOWED_VIP_GAMES.has(g)))]
      : [],
    cashbackPendingVC: Math.max(0, Math.floor(Number(raw.cashbackPendingVC) || 0)),
    tierBonusPendingVC: Math.max(0, Math.floor(Number(raw.tierBonusPendingVC) || 0)),
    tierBonusesGranted: Array.isArray(raw.tierBonusesGranted)
      ? [...new Set(["bronze", ...raw.tierBonusesGranted.filter((id) => VIP_TIERS.some((t) => t.id === id))])]
      : ["bronze"],
    cashbackClaimedTotalVC: Math.max(0, Math.floor(Number(raw.cashbackClaimedTotalVC) || 0)),
    cashbackClaimsCount: Math.max(0, Math.floor(Number(raw.cashbackClaimsCount) || 0)),
    unlockedBadges:
      raw.unlockedBadges && typeof raw.unlockedBadges === "object" && !Array.isArray(raw.unlockedBadges)
        ? { ...raw.unlockedBadges }
        : {},
    recentRewards: Array.isArray(raw.recentRewards) ? raw.recentRewards.slice(0, 12) : [],
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : base.updatedAt,
  };
}

export function getTierForXp(xp) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  let current = VIP_TIERS[0];
  let next = VIP_TIERS[1] || null;
  for (let i = 0; i < VIP_TIERS.length; i++) {
    if (safeXp >= VIP_TIERS[i].minXp) {
      current = VIP_TIERS[i];
      next = VIP_TIERS[i + 1] || null;
    }
  }
  const span = next ? next.minXp - current.minXp : 1;
  const progressXp = next ? safeXp - current.minXp : span;
  const progressPercent = next ? Math.min(100, Math.max(0, Math.round((progressXp / span) * 100))) : 100;
  const xpToNext = next ? Math.max(0, next.minXp - safeXp) : 0;

  return { current, next, progressPercent, xpToNext };
}

function evaluateBadges(state, nowIso) {
  const newlyUnlocked = [];
  for (const def of BADGE_DEFS) {
    if (state.unlockedBadges[def.id]) continue;
    const val = Math.max(0, Number(def.metric(state)) || 0);
    if (val >= def.target) {
      state.unlockedBadges[def.id] = nowIso;
      newlyUnlocked.push({
        id: def.id,
        name: def.name,
        icon: def.icon,
        rarity: def.rarity,
        description: def.description,
      });
    }
  }
  return newlyUnlocked;
}

export function applyRoundToVipState(rawState, { gameId, bet, payout }, nowIso = new Date().toISOString()) {
  const state = normalizeVipState(rawState);
  const safeBet = Math.floor(Number(bet));
  const safePayout = Math.floor(Number(payout));

  if (!ALLOWED_VIP_GAMES.has(gameId)) {
    throw new Error("INVALID_GAME_ID");
  }
  if (!Number.isFinite(safeBet) || safeBet < 1 || safeBet > 10000) {
    throw new Error("INVALID_BET");
  }
  if (!Number.isFinite(safePayout) || safePayout < 0 || safePayout > 500000) {
    throw new Error("INVALID_PAYOUT");
  }

  const beforeTier = getTierForXp(state.xp).current;

  const isWin = safePayout > safeBet;
  const isBigWin = safePayout >= safeBet * 3;
  const netLoss = Math.max(0, safeBet - safePayout);

  const wagerXp = Math.max(1, Math.floor(safeBet / 10));
  const winBonusXp = isBigWin ? 5 : isWin ? 2 : 0;
  const xpEarned = wagerXp + winBonusXp;

  state.xp += xpEarned;
  state.roundsPlayed += 1;
  state.totalWageredVC += safeBet;
  state.totalWonVC += safePayout;
  if (safePayout > state.biggestWinVC) state.biggestWinVC = safePayout;
  if (isBigWin) state.hasBigWin = true;

  if (isWin) {
    state.currentStreak += 1;
    if (state.currentStreak > state.bestStreak) {
      state.bestStreak = state.currentStreak;
    }
  } else if (safePayout < safeBet) {
    state.currentStreak = 0;
  }

  if (!state.gamesPlayed.includes(gameId)) {
    state.gamesPlayed.push(gameId);
  }

  // Cashback accumulates based on tier at the time of the round
  let cashbackEarnedVC = 0;
  if (netLoss > 0) {
    cashbackEarnedVC = Math.max(1, Math.ceil(netLoss * beforeTier.cashbackRate));
    state.cashbackPendingVC += cashbackEarnedVC;
  }

  // Check tier-up bonuses across all newly crossed tiers
  const grantedTiers = [];
  for (const tier of VIP_TIERS) {
    if (state.xp >= tier.minXp && !state.tierBonusesGranted.includes(tier.id)) {
      state.tierBonusesGranted.push(tier.id);
      if (tier.tierBonusVC > 0) {
        state.tierBonusPendingVC += tier.tierBonusVC;
      }
      grantedTiers.push(tier);
    }
  }

  const afterTier = getTierForXp(state.xp).current;
  const tierUp = afterTier.id !== beforeTier.id ? afterTier : null;

  const newlyUnlockedBadges = evaluateBadges(state, nowIso);
  state.updatedAt = nowIso;

  return {
    state,
    xpEarned,
    cashbackEarnedVC,
    tierUp,
    grantedTiers,
    newlyUnlockedBadges,
  };
}

export function claimVipRewards(rawState, nowIso = new Date().toISOString()) {
  const state = normalizeVipState(rawState);
  const cashbackVC = state.cashbackPendingVC;
  const tierBonusVC = state.tierBonusPendingVC;
  const totalVC = cashbackVC + tierBonusVC;

  if (totalVC <= 0) {
    return {
      state,
      claimedVC: 0,
      cashbackVC: 0,
      tierBonusVC: 0,
      newlyUnlockedBadges: [],
    };
  }

  const { current } = getTierForXp(state.xp);
  state.cashbackPendingVC = 0;
  state.tierBonusPendingVC = 0;
  state.cashbackClaimedTotalVC += totalVC;
  state.cashbackClaimsCount += 1;

  state.recentRewards.unshift({
    id: `rw_${Date.now()}`,
    type: cashbackVC > 0 && tierBonusVC > 0 ? "cashback+tier" : tierBonusVC > 0 ? "tier-bonus" : "cashback",
    cashbackVC,
    tierBonusVC,
    amountVC: totalVC,
    tier: current.id,
    createdAt: nowIso,
  });
  state.recentRewards = state.recentRewards.slice(0, 12);

  const newlyUnlockedBadges = evaluateBadges(state, nowIso);
  state.updatedAt = nowIso;

  return {
    state,
    claimedVC: totalVC,
    cashbackVC,
    tierBonusVC,
    newlyUnlockedBadges,
  };
}

export function buildVipSnapshot(rawState) {
  const state = normalizeVipState(rawState);
  const { current, next, progressPercent, xpToNext } = getTierForXp(state.xp);

  const badges = BADGE_DEFS.map((def) => {
    const rawProgress = Math.max(0, Number(def.metric(state)) || 0);
    const unlockedAt = state.unlockedBadges[def.id] || null;
    return {
      id: def.id,
      name: def.name,
      icon: def.icon,
      rarity: def.rarity,
      description: def.description,
      target: def.target,
      progress: Math.min(def.target, rawProgress),
      unlocked: Boolean(unlockedAt),
      unlockedAt,
    };
  });

  return {
    xp: state.xp,
    tier: current,
    nextTier: next,
    progressPercent,
    xpToNext,
    tiers: VIP_TIERS,
    stats: {
      roundsPlayed: state.roundsPlayed,
      totalWageredVC: state.totalWageredVC,
      totalWonVC: state.totalWonVC,
      biggestWinVC: state.biggestWinVC,
      currentStreak: state.currentStreak,
      bestStreak: state.bestStreak,
      gamesPlayedCount: state.gamesPlayed.length,
      gamesPlayed: state.gamesPlayed,
      cashbackClaimedTotalVC: state.cashbackClaimedTotalVC,
      cashbackClaimsCount: state.cashbackClaimsCount,
    },
    rewards: {
      cashbackPendingVC: state.cashbackPendingVC,
      tierBonusPendingVC: state.tierBonusPendingVC,
      totalPendingVC: state.cashbackPendingVC + state.tierBonusPendingVC,
      cashbackRatePercent: Math.round(current.cashbackRate * 100),
    },
    badges,
    badgesUnlockedCount: badges.filter((b) => b.unlocked).length,
    badgesTotalCount: badges.length,
    recentRewards: state.recentRewards,
    updatedAt: state.updatedAt,
  };
}
