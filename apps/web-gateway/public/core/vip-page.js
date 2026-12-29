import { waitForAuthenticatedUser } from "/core/authGate.js";

const RARITY_LABELS = {
  common: "Common",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function showVipToast(message, isError = false) {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.append(container);
  }
  const toast = document.createElement("div");
  toast.className = isError ? "toast toast-error" : "toast toast-success";
  toast.setAttribute("role", "status");
  const msg = document.createElement("span");
  msg.className = "toast-message";
  msg.textContent = message;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "toast-close";
  closeBtn.setAttribute("aria-label", "Dismiss notification");
  closeBtn.textContent = "×";
  const dismiss = () => toast.remove();
  closeBtn.addEventListener("click", dismiss);
  toast.append(msg, closeBtn);
  container.append(toast);
  window.setTimeout(dismiss, 3600);
}

function renderTierOverview(vip) {
  const tierName = document.getElementById("vip-current-tier");
  const tierBadge = document.getElementById("vip-tier-pill");
  const xpText = document.getElementById("vip-xp-summary");
  const progressFill = document.getElementById("vip-progress-fill");
  const nextHint = document.getElementById("vip-next-hint");
  const cashbackRate = document.getElementById("vip-cashback-rate");
  const wagerTotal = document.getElementById("vip-total-wagered");
  const roundsTotal = document.getElementById("vip-total-rounds");
  const badgeCount = document.getElementById("vip-badges-count");

  if (tierName) {
    tierName.textContent = `${vip.tier.name} VIP`;
    tierName.style.color = vip.tier.color;
  }
  if (tierBadge) {
    tierBadge.textContent = `${vip.rewards.cashbackRatePercent}% Cashback`;
    tierBadge.style.borderColor = vip.tier.color;
    tierBadge.style.color = vip.tier.color;
  }
  if (xpText) {
    xpText.textContent = vip.nextTier
      ? `${vip.xp.toLocaleString()} / ${vip.nextTier.minXp.toLocaleString()} XP`
      : `${vip.xp.toLocaleString()} XP · Max Tier`;
  }
  if (progressFill) {
    progressFill.style.width = `${vip.progressPercent}%`;
    progressFill.style.background = `linear-gradient(90deg, ${vip.tier.color}, #f5c451)`;
  }
  if (nextHint) {
    nextHint.textContent = vip.nextTier
      ? `${vip.xpToNext.toLocaleString()} XP to ${vip.nextTier.name} (${Math.round(vip.nextTier.cashbackRate * 100)}% cashback · +${vip.nextTier.tierBonusVC.toLocaleString()} VC bonus)`
      : "You have unlocked the highest VIP tier and maximum 18% VC cashback!";
  }

  if (cashbackRate) cashbackRate.textContent = `${vip.rewards.cashbackRatePercent}%`;
  if (wagerTotal) wagerTotal.textContent = `${vip.stats.totalWageredVC.toLocaleString()} VC`;
  if (roundsTotal) roundsTotal.textContent = vip.stats.roundsPlayed.toLocaleString();
  if (badgeCount) badgeCount.textContent = `${vip.badgesUnlockedCount} / ${vip.badgesTotalCount}`;
}

function renderCashbackCard(vip, onClaim) {
  const pendingTotal = document.getElementById("vip-pending-total");
  const pendingBreakdown = document.getElementById("vip-pending-breakdown");
  const claimedTotal = document.getElementById("vip-claimed-total");
  const claimBtn = document.getElementById("vip-claim-btn");
  const historyList = document.getElementById("vip-reward-history");

  if (pendingTotal) {
    pendingTotal.textContent = `${vip.rewards.totalPendingVC.toLocaleString()} VC`;
  }
  if (pendingBreakdown) {
    pendingBreakdown.textContent = `Cashback: ${vip.rewards.cashbackPendingVC.toLocaleString()} VC · Tier Bonus: ${vip.rewards.tierBonusPendingVC.toLocaleString()} VC`;
  }
  if (claimedTotal) {
    claimedTotal.textContent = `Lifetime claimed: ${vip.stats.cashbackClaimedTotalVC.toLocaleString()} VC`;
  }
  if (claimBtn) {
    const hasPending = vip.rewards.totalPendingVC > 0;
    claimBtn.disabled = !hasPending;
    claimBtn.textContent = hasPending
      ? `Claim ${vip.rewards.totalPendingVC.toLocaleString()} VC`
      : "No Rewards Pending";
    claimBtn.onclick = hasPending ? onClaim : null;
  }

  if (historyList) {
    historyList.replaceChildren();
    if (!vip.recentRewards || vip.recentRewards.length === 0) {
      const empty = document.createElement("p");
      empty.className = "muted-note";
      empty.textContent = "Play any game to earn XP, cashback VC, and unlock tier bonuses.";
      historyList.append(empty);
      return;
    }

    for (const item of vip.recentRewards) {
      const row = document.createElement("div");
      row.className = "vip-history-row";

      const left = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent =
        item.type === "cashback+tier"
          ? "Cashback & Tier Bonus"
          : item.type === "tier-bonus"
            ? "Tier-Up Bonus"
            : "VC Cashback Claim";
      const sub = document.createElement("span");
      sub.className = "vip-history-sub";
      sub.textContent = `${(item.tier || "bronze").toUpperCase()} · ${formatDate(item.createdAt)}`;
      left.append(title, sub);

      const amount = document.createElement("span");
      amount.className = "vip-history-amount";
      amount.textContent = `+${Number(item.amountVC || 0).toLocaleString()} VC`;

      row.append(left, amount);
      historyList.append(row);
    }
  }
}

function renderTiersTrack(vip) {
  const track = document.getElementById("vip-tiers-track");
  if (!track) return;
  track.replaceChildren();

  for (const tier of vip.tiers) {
    const isCurrent = tier.id === vip.tier.id;
    const isUnlocked = vip.xp >= tier.minXp;

    const card = document.createElement("article");
    card.className = `vip-tier-card level-${tier.id}`;
    if (isCurrent) card.classList.add("is-current");
    if (isUnlocked) card.classList.add("is-unlocked");

    const top = document.createElement("div");
    top.className = "vip-tier-card-top";
    const name = document.createElement("h3");
    name.textContent = tier.name;
    name.style.color = tier.color;
    const state = document.createElement("span");
    state.className = "vip-tier-state";
    state.textContent = isCurrent ? "CURRENT" : isUnlocked ? "UNLOCKED" : `${tier.minXp.toLocaleString()} XP`;
    top.append(name, state);

    const rate = document.createElement("div");
    rate.className = "vip-tier-rate";
    rate.textContent = `${Math.round(tier.cashbackRate * 100)}% Cashback`;

    const bonus = document.createElement("div");
    bonus.className = "vip-tier-bonus";
    bonus.textContent = tier.tierBonusVC > 0 ? `+${tier.tierBonusVC.toLocaleString()} VC Bonus` : "Starting Tier";

    const perks = document.createElement("ul");
    perks.className = "vip-tier-perks";
    for (const p of tier.perks) {
      const li = document.createElement("li");
      li.textContent = p;
      perks.append(li);
    }

    card.append(top, rate, bonus, perks);
    track.append(card);
  }
}

function renderBadgesGrid(vip) {
  const grid = document.getElementById("vip-badges-grid");
  if (!grid) return;
  grid.replaceChildren();

  for (const badge of vip.badges) {
    const card = document.createElement("article");
    card.className = `vip-badge-card rarity-${badge.rarity}`;
    if (badge.unlocked) card.classList.add("is-unlocked");

    const icon = document.createElement("div");
    icon.className = "vip-badge-icon";
    icon.textContent = badge.icon;

    const body = document.createElement("div");
    body.className = "vip-badge-body";

    const head = document.createElement("div");
    head.className = "vip-badge-head";
    const title = document.createElement("h3");
    title.textContent = badge.name;
    const rarity = document.createElement("span");
    rarity.className = `vip-rarity-tag is-${badge.rarity}`;
    rarity.textContent = RARITY_LABELS[badge.rarity] || badge.rarity;
    head.append(title, rarity);

    const desc = document.createElement("p");
    desc.textContent = badge.description;

    const meter = document.createElement("div");
    meter.className = "vip-badge-progress";
    const pct = Math.min(100, Math.round((badge.progress / badge.target) * 100));
    const fill = document.createElement("div");
    fill.className = "vip-badge-progress-fill";
    fill.style.width = `${pct}%`;
    meter.append(fill);

    const foot = document.createElement("span");
    foot.className = "vip-badge-foot";
    foot.textContent = badge.unlocked
      ? `Unlocked ${formatDate(badge.unlockedAt)}`
      : `${badge.progress.toLocaleString()} / ${badge.target.toLocaleString()}`;

    body.append(head, desc, meter, foot);
    card.append(icon, body);
    grid.append(card);
  }
}

async function fetchVipStatus() {
  const res = await fetch("/api/vip/status", { credentials: "same-origin" });
  if (!res.ok) throw new Error("VIP_LOAD_FAILED");
  const data = await res.json();
  if (!data?.ok || !data.vip) throw new Error("VIP_LOAD_FAILED");
  return data.vip;
}

async function initVipPage() {
  await waitForAuthenticatedUser();

  const renderAll = (vip) => {
    renderTierOverview(vip);
    renderTiersTrack(vip);
    renderBadgesGrid(vip);
    renderCashbackCard(vip, async () => {
      const btn = document.getElementById("vip-claim-btn");
      if (btn) btn.disabled = true;
      try {
        const res = await fetch("/api/vip/claim-cashback", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          showVipToast(data?.error === "NO_REWARDS_PENDING" ? "No rewards ready to claim yet." : "Could not claim rewards.", true);
          return;
        }
        showVipToast(`Claimed +${data.claimedVC.toLocaleString()} VC!`);
        if (Array.isArray(data.newlyUnlockedBadges)) {
          for (const b of data.newlyUnlockedBadges) {
            showVipToast(`Badge Unlocked: ${b.name} ${b.icon}`);
          }
        }
        if (typeof data.newBalance === "number") {
          const bus = window.modernUI?.eventBus || window.eventBus;
          bus?.emit?.("wallet:sync", { balance: data.newBalance });
          window.dispatchEvent(new CustomEvent("bc:wallet-refresh", { detail: { balance: data.newBalance } }));
        }
        renderAll(data.vip);
      } catch {
        showVipToast("Network error while claiming rewards.", true);
      }
    });
  };

  try {
    const vip = await fetchVipStatus();
    renderAll(vip);
  } catch {
    showVipToast("Unable to load VIP progression right now.", true);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => void initVipPage(), { once: true });
} else {
  void initVipPage();
}
