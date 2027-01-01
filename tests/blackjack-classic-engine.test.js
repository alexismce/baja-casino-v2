import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_BETS,
  validateBet,
  parseOptions,
  evaluateHand,
  startHand,
  applyHandAction
} from '../services/game-engine/games/blackjack-classic/engine.js';
import { resolveGameAction, AUTHORITATIVE_GAMES } from '../services/game-engine/games/registry.js';

function c(rank, suit = 'S') {
  return { rank, suit, code: `${rank}${suit}` };
}

test('blackjack-classic validates allowed chip bets strictly', () => {
  for (const bet of ALLOWED_BETS) {
    assert.equal(validateBet(bet), true);
  }
  assert.equal(validateBet(0), false);
  assert.equal(validateBet(-10), false);
  assert.equal(validateBet(15), false);
  assert.equal(validateBet(1000), false);
  assert.equal(validateBet('10'), false);
});

test('blackjack-classic parseOptions ignores client cards and validates handId', () => {
  assert.deepEqual(parseOptions({ handId: 'hand-12345678', deck: ['AS'] }), {
    ok: true,
    options: { handId: 'hand-12345678' }
  });
  assert.equal(parseOptions({ handId: '../evil' }).ok, false);
  assert.equal(parseOptions([]).ok, false);
  assert.deepEqual(parseOptions({}), { ok: true, options: {} });
});

test('blackjack-classic evaluateHand handles soft/hard aces, bust, and natural 21', () => {
  assert.deepEqual(evaluateHand([c('A'), c('K')]), { total: 21, soft: true, isBust: false, isBlackjack: true });
  assert.deepEqual(evaluateHand([c('A'), c('6')]), { total: 17, soft: true, isBust: false, isBlackjack: false });
  assert.deepEqual(evaluateHand([c('A'), c('6'), c('9')]), { total: 16, soft: false, isBust: false, isBlackjack: false });
  assert.deepEqual(evaluateHand([c('K'), c('9'), c('5')]), { total: 24, soft: false, isBust: true, isBlackjack: false });
});

test('blackjack-classic startHand redacts dealer hole card while open', () => {
  // Deck is popped from the end: player gets 9, 8 (17); dealer gets 7, 10 (17)
  const deck = [c('2'), c('10'), c('7'), c('8'), c('9')];
  const { hand, view } = startHand(100, { deck });

  assert.equal(hand.phase, 'player_turn');
  assert.equal(view.phase, 'player_turn');
  assert.equal(view.dealerHoleHidden, true);
  assert.equal(view.dealerHand[1].hidden, true);
  assert.equal(view.dealerHand[1].rank, '?');
  assert.equal(view.canHit, true);
  assert.equal(view.canStand, true);
  assert.equal(view.canDouble, true);
  assert.equal(view.payout, 0);
});

test('blackjack-classic pays 3:2 on natural blackjack and pushes dual blackjack', () => {
  const bjDeck = [c('5'), c('9'), c('K'), c('A')];
  const { view: bjView } = startHand(100, { deck: bjDeck });
  assert.equal(bjView.phase, 'settled');
  assert.equal(bjView.outcome, 'blackjack');
  assert.equal(bjView.payout, 250);
  assert.equal(bjView.dealerHoleHidden, false);

  const pushDeck = [c('Q'), c('A'), c('K'), c('A')];
  const { view: pushView } = startHand(100, { deck: pushDeck });
  assert.equal(pushView.phase, 'settled');
  assert.equal(pushView.outcome, 'push');
  assert.equal(pushView.payout, 100);

  const dealerBjDeck = [c('Q'), c('A'), c('9'), c('8')];
  const { view: dealerBjView } = startHand(100, { deck: dealerBjDeck });
  assert.equal(dealerBjView.phase, 'settled');
  assert.equal(dealerBjView.outcome, 'dealer_blackjack');
  assert.equal(dealerBjView.payout, 0);
});

test('blackjack-classic hit handles safe draw, bust, and 21 auto-stand', () => {
  // Player: 10+5=15; Dealer: 9+8=17; Next card: 10 -> bust
  const bustDeck = [c('10'), c('8'), c('9'), c('5'), c('10')];
  const started = startHand(50, { deck: bustDeck });
  const busted = applyHandAction(started.hand, 'hit');
  assert.equal(busted.extraDebit, 0);
  assert.equal(busted.view.phase, 'settled');
  assert.equal(busted.view.outcome, 'bust');
  assert.equal(busted.view.payout, 0);
  assert.equal(busted.view.dealerHoleHidden, false);

  // Player: 10+6=16; Dealer: 9+8=17; Next card: 5 -> 21 auto-stands and beats 17
  const twentyOneDeck = [c('5'), c('8'), c('9'), c('6'), c('10')];
  const started21 = startHand(50, { deck: twentyOneDeck });
  const autoStand = applyHandAction(started21.hand, 'hit');
  assert.equal(autoStand.view.phase, 'settled');
  assert.equal(autoStand.view.outcome, 'win');
  assert.equal(autoStand.view.payout, 100);
});

test('blackjack-classic stand draws dealer to 17+ and resolves win/loss/push', () => {
  // Player: 10+8=18; Dealer: 6+8=14, draws 5 -> 19 (dealer wins)
  const lossDeck = [c('5'), c('8'), c('6'), c('8'), c('10')];
  const s1 = startHand(25, { deck: lossDeck });
  const r1 = applyHandAction(s1.hand, 'stand');
  assert.equal(r1.view.dealerTotal, 19);
  assert.equal(r1.view.outcome, 'loss');
  assert.equal(r1.view.payout, 0);

  // Player: 10+9=19; Dealer: 6+10=16, draws 9 -> 25 (dealer busts)
  const winDeck = [c('9'), c('10'), c('6'), c('9'), c('10')];
  const s2 = startHand(25, { deck: winDeck });
  const r2 = applyHandAction(s2.hand, 'stand');
  assert.equal(r2.view.outcome, 'dealer_bust');
  assert.equal(r2.view.payout, 50);
});

test('blackjack-classic double doubles stake, draws one card, and blocks after hit', () => {
  // Player: 6+5=11; Dealer: 10+8=18; Double card: 9 -> 20 vs 18 (win 4x initial = 200)
  const deck = [c('9'), c('8'), c('10'), c('5'), c('6')];
  const started = startHand(50, { deck });
  const doubled = applyHandAction(started.hand, 'double');
  assert.equal(doubled.extraDebit, 50);
  assert.equal(doubled.view.doubled, true);
  assert.equal(doubled.view.bet, 100);
  assert.equal(doubled.view.phase, 'settled');
  assert.equal(doubled.view.outcome, 'win');
  assert.equal(doubled.view.payout, 200);

  // Cannot double after hitting
  const hitDeck = [c('2'), c('8'), c('10'), c('5'), c('6')];
  const s2 = startHand(50, { deck: hitDeck });
  const afterHit = applyHandAction(s2.hand, 'hit');
  assert.equal(afterHit.view.canDouble, false);
  assert.throws(() => applyHandAction(afterHit.hand, 'double'), /DOUBLE_NOT_ALLOWED/);
});

test('registry exposes blackjack-classic actions as stateful authoritative', () => {
  assert.equal(AUTHORITATIVE_GAMES['blackjack-classic'].stateful, true);
  for (const act of ['deal', 'hit', 'stand', 'double']) {
    const resolved = resolveGameAction('blackjack-classic', act);
    assert.ok(resolved, `Expected resolver for blackjack-classic:${act}`);
    assert.equal(resolved.reason, 'BLACKJACK_CLASSIC_ROUND');
  }
  assert.equal(resolveGameAction('blackjack-classic', 'split'), null);
});
