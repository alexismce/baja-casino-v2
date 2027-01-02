import { randomInt, randomUUID } from 'node:crypto';

export const ALLOWED_BETS = Object.freeze([10, 25, 50, 100, 250, 500]);
export const SUITS = Object.freeze(['S', 'H', 'D', 'C']);
export const RANKS = Object.freeze(['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']);
export const DEALER_STAND_VALUE = 17;
export const NATURAL_BLACKJACK_MULTIPLIER = 2.5; // 3:2 total return (stake + 1.5x profit)

/**
 * Validates that a bet is a safe positive integer inside the allowed chip set.
 */
export function validateBet(bet) {
  return typeof bet === 'number' && Number.isSafeInteger(bet) && ALLOWED_BETS.includes(bet);
}

/**
 * Validates optional request fields for Blackjack actions.
 * Never trusts client-supplied cards, decks, balances, or outcomes.
 */
export function parseOptions(payload = {}) {
  if (payload == null) return { ok: true, options: {} };
  if (typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'INVALID_OPTIONS' };
  }
  const options = {};
  if (payload.handId !== undefined && payload.handId !== null && payload.handId !== '') {
    if (typeof payload.handId !== 'string' || !/^[a-zA-Z0-9-]{8,64}$/.test(payload.handId)) {
      return { ok: false, error: 'INVALID_HAND_ID' };
    }
    options.handId = payload.handId;
  }
  return { ok: true, options };
}

/**
 * Builds a fresh 52-card standard deck and shuffles it with Fisher-Yates using CSPRNG.
 */
export function createShuffledDeck(rng = (n) => randomInt(n)) {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, code: `${rank}${suit}` });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = rng(i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

/**
 * Calculates the best Blackjack hand total (treating Aces as 11 unless busting).
 */
export function evaluateHand(cards = []) {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (!card || typeof card.rank !== 'string') continue;
    if (card.rank === 'A') {
      total += 11;
      aces += 1;
    } else if (card.rank === 'K' || card.rank === 'Q' || card.rank === 'J') {
      total += 10;
    } else {
      const n = Number(card.rank);
      if (Number.isInteger(n) && n >= 2 && n <= 10) {
        total += n;
      }
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  const soft = aces > 0;
  const isBust = total > 21;
  const isBlackjack = cards.length === 2 && total === 21;
  return { total, soft, isBust, isBlackjack };
}

/**
 * Produces a client-safe projection of a server hand state.
 * Redacts the dealer hole card until the hand is settled.
 */
export function sanitizeHandView(hand) {
  const settled = hand.phase === 'settled';
  const playerEval = evaluateHand(hand.playerHand);
  const visibleDealerCards = settled
    ? hand.dealerHand
    : hand.dealerHand.slice(0, 1);
  const dealerEval = settled
    ? evaluateHand(hand.dealerHand)
    : evaluateHand(visibleDealerCards);

  return {
    gameId: 'blackjack-classic',
    handId: hand.handId,
    phase: hand.phase,
    bet: hand.bet,
    initialBet: hand.initialBet,
    doubled: Boolean(hand.doubled),
    playerHand: hand.playerHand,
    playerTotal: playerEval.total,
    playerSoft: playerEval.soft,
    playerBlackjack: playerEval.isBlackjack,
    dealerHand: settled
      ? hand.dealerHand
      : [...visibleDealerCards, { rank: '?', suit: '?', code: '??', hidden: true }],
    dealerTotal: dealerEval.total,
    dealerHoleHidden: !settled,
    dealerBlackjack: settled ? dealerEval.isBlackjack : false,
    canHit: !settled,
    canStand: !settled,
    canDouble: !settled && hand.playerHand.length === 2 && !hand.doubled,
    outcome: hand.outcome || null,
    multiplier: hand.multiplier ?? 0,
    payout: hand.payout ?? 0,
    audit: { ts: hand.updatedAt }
  };
}

export const DEFAULT_RTP_BPS = 9850;
export const MIN_RTP_BPS = 7500;
export const MAX_RTP_BPS = 9950;
const PUSH_CONTRIBUTION_BPS = 850;

export function normalizeRtpBps(rawRtpBps) {
  if (rawRtpBps === undefined || rawRtpBps === null || rawRtpBps === '') return null;
  const n = Number(rawRtpBps);
  if (!Number.isFinite(n)) return null;
  return Math.max(MIN_RTP_BPS, Math.min(MAX_RTP_BPS, Math.round(n)));
}

function scaleBlackjackPayout(basePayout, bet, outcome, rtpBps, rng = (n) => randomInt(n)) {
  if (rtpBps == null || rtpBps === DEFAULT_RTP_BPS || basePayout <= 0 || outcome === 'push') {
    return basePayout;
  }
  const winScale = (rtpBps - PUSH_CONTRIBUTION_BPS) / (DEFAULT_RTP_BPS - PUSH_CONTRIBUTION_BPS);
  const exact = basePayout * winScale;
  const floorPayout = Math.floor(exact);
  const fracBps = Math.round((exact - floorPayout) * 10000);
  const rolled = floorPayout + (fracBps > 0 && rng(10000) < fracBps ? 1 : 0);
  return Math.max(bet + 1, rolled);
}

function resolveDealerAndSettle(hand, rng = (n) => randomInt(n)) {
  while (evaluateHand(hand.dealerHand).total < DEALER_STAND_VALUE) {
    const nextCard = hand.deck.pop();
    if (!nextCard) break;
    hand.dealerHand.push(nextCard);
  }
  const playerEval = evaluateHand(hand.playerHand);
  const dealerEval = evaluateHand(hand.dealerHand);

  hand.phase = 'settled';
  hand.updatedAt = new Date().toISOString();

  if (dealerEval.isBust) {
    hand.outcome = 'dealer_bust';
    hand.payout = scaleBlackjackPayout(hand.bet * 2, hand.bet, hand.outcome, hand.rtpBps, rng);
    hand.multiplier = Number((hand.payout / hand.bet).toFixed(2));
  } else if (playerEval.total > dealerEval.total) {
    hand.outcome = 'win';
    hand.payout = scaleBlackjackPayout(hand.bet * 2, hand.bet, hand.outcome, hand.rtpBps, rng);
    hand.multiplier = Number((hand.payout / hand.bet).toFixed(2));
  } else if (playerEval.total === dealerEval.total) {
    hand.outcome = 'push';
    hand.multiplier = 1;
    hand.payout = hand.bet;
  } else {
    hand.outcome = 'loss';
    hand.multiplier = 0;
    hand.payout = 0;
  }
  return hand;
}

/**
 * Starts a new authoritative Blackjack hand from a CSPRNG-shuffled deck.
 * Returns `{ hand, view }` where `hand` is kept server-side and `view` is sent to the client.
 */
export function startHand(bet, options = {}, config = {}) {
  if (!validateBet(bet)) {
    throw new Error('INVALID_BET');
  }
  const rng = options.rng ?? ((n) => randomInt(n));
  const targetRtpBps = normalizeRtpBps(config?.rtpBps ?? options?.rtpBps);
  const deck = Array.isArray(options.deck)
    ? options.deck.map((c) => ({ ...c }))
    : createShuffledDeck(rng);

  const playerHand = [deck.pop(), deck.pop()];
  const dealerHand = [deck.pop(), deck.pop()];
  const now = new Date().toISOString();

  const hand = {
    handId: randomUUID(),
    bet,
    initialBet: bet,
    doubled: false,
    rtpBps: targetRtpBps,
    deck,
    playerHand,
    dealerHand,
    phase: 'player_turn',
    outcome: null,
    multiplier: 0,
    payout: 0,
    createdAt: now,
    updatedAt: now
  };

  const playerEval = evaluateHand(playerHand);
  const dealerEval = evaluateHand(dealerHand);

  if (playerEval.isBlackjack || dealerEval.isBlackjack) {
    hand.phase = 'settled';
    if (playerEval.isBlackjack && dealerEval.isBlackjack) {
      hand.outcome = 'push';
      hand.multiplier = 1;
      hand.payout = bet;
    } else if (playerEval.isBlackjack) {
      hand.outcome = 'blackjack';
      const basePayout = Math.floor(bet * NATURAL_BLACKJACK_MULTIPLIER);
      hand.payout = scaleBlackjackPayout(basePayout, bet, hand.outcome, hand.rtpBps, rng);
      hand.multiplier = Number((hand.payout / bet).toFixed(2));
    } else {
      hand.outcome = 'dealer_blackjack';
      hand.multiplier = 0;
      hand.payout = 0;
    }
  }

  return { hand, view: sanitizeHandView(hand) };
}

/**
 * Applies a player action ('hit' | 'stand' | 'double') to a server-stored hand.
 * Mutates a shallow copy of the hand and returns `{ hand, view, extraDebit }`.
 */
export function applyHandAction(existingHand, action) {
  if (!existingHand || existingHand.phase !== 'player_turn') {
    throw new Error('NO_ACTIVE_HAND');
  }

  const hand = {
    ...existingHand,
    deck: existingHand.deck.map((c) => ({ ...c })),
    playerHand: existingHand.playerHand.map((c) => ({ ...c })),
    dealerHand: existingHand.dealerHand.map((c) => ({ ...c })),
    updatedAt: new Date().toISOString()
  };

  if (action === 'hit') {
    const nextCard = hand.deck.pop();
    if (!nextCard) throw new Error('DECK_EXHAUSTED');
    hand.playerHand.push(nextCard);
    const evalNow = evaluateHand(hand.playerHand);
    if (evalNow.isBust) {
      hand.phase = 'settled';
      hand.outcome = 'bust';
      hand.multiplier = 0;
      hand.payout = 0;
    } else if (evalNow.total === 21) {
      resolveDealerAndSettle(hand);
    }
    return { hand, view: sanitizeHandView(hand), extraDebit: 0 };
  }

  if (action === 'stand') {
    resolveDealerAndSettle(hand);
    return { hand, view: sanitizeHandView(hand), extraDebit: 0 };
  }

  if (action === 'double') {
    if (hand.playerHand.length !== 2 || hand.doubled) {
      throw new Error('DOUBLE_NOT_ALLOWED');
    }
    const extraDebit = hand.initialBet;
    hand.bet = hand.initialBet * 2;
    hand.doubled = true;
    const nextCard = hand.deck.pop();
    if (!nextCard) throw new Error('DECK_EXHAUSTED');
    hand.playerHand.push(nextCard);
    const evalNow = evaluateHand(hand.playerHand);
    if (evalNow.isBust) {
      hand.phase = 'settled';
      hand.outcome = 'bust';
      hand.multiplier = 0;
      hand.payout = 0;
    } else {
      resolveDealerAndSettle(hand);
    }
    return { hand, view: sanitizeHandView(hand), extraDebit };
  }

  throw new Error('INVALID_ACTION');
}

/**
 * Registry-compatible single-call `deal` action (redacts hole card while open).
 */
export function deal(bet, options = {}, config = {}) {
  return startHand(bet, options, config).view;
}

/**
 * Registry-compatible handler helpers for stateful execution environments.
 */
export function hit(bet, options = {}) {
  if (!options.hand) throw new Error('NO_ACTIVE_HAND');
  return applyHandAction(options.hand, 'hit').view;
}

export function stand(bet, options = {}) {
  if (!options.hand) throw new Error('NO_ACTIVE_HAND');
  return applyHandAction(options.hand, 'stand').view;
}

export function doubleDown(bet, options = {}) {
  if (!options.hand) throw new Error('NO_ACTIVE_HAND');
  return applyHandAction(options.hand, 'double').view;
}
