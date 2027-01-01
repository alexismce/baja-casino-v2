import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spin as sunStoneSpin } from '../services/game-engine/games/sun-stone/engine.js';
import { spin as vaultSpin, SYMBOL_WEIGHTS as VAULT_WEIGHTS } from '../services/game-engine/games/vault-777/engine.js';
import { roll as diceRoll, computeOdds } from '../services/game-engine/games/dice-classic/engine.js';

// Deterministic PRNG (mulberry32). rng(n) returns an integer in [0, n).
function seeded(seed) {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const u = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Math.floor(u * n);
  };
}

// Bands from the production RTP targets.
const SUN_STONE_RTP = [0.95, 0.97];
const SUN_STONE_HIT = [0.28, 0.35];
const VAULT_RTP = [0.945, 0.965];
const DICE_RTP = [0.97, 0.99];

test('vault-777 exact RTP (full enumeration of reel combinations) is inside 94.5%-96.5%', () => {
  const symbols = Object.keys(VAULT_WEIGHTS);
  const total = symbols.reduce((a, s) => a + VAULT_WEIGHTS[s], 0);
  let expected = 0;
  for (const a of symbols) for (const b of symbols) for (const c of symbols) {
    const p = (VAULT_WEIGHTS[a] * VAULT_WEIGHTS[b] * VAULT_WEIGHTS[c]) / (total ** 3);
    const picks = [a, b, c];
    // Use the engine's own rules: reproduce the reels via an rng that returns the chosen symbol indices.
    const index = picks.map((s) => symbols.indexOf(s));
    const cumulative = [];
    let acc = 0;
    for (const s of symbols) { cumulative.push(acc); acc += VAULT_WEIGHTS[s]; }
    let i = 0;
    const rng = () => {
      const k = index[i++];
      return cumulative[k];
    };
    const result = vaultSpin(10, { rng });
    expected += p * result.payout / 10;
  }
  assert.ok(expected >= VAULT_RTP[0] && expected <= VAULT_RTP[1], `vault RTP ${expected} outside ${VAULT_RTP}`);
});

test('sun-stone RTP and hit rate over 300k seeded spins stay inside the 95-97% and 28-35% bands', () => {
  const rng = seeded(21);
  const N = 300000;
  let paid = 0;
  let wagered = 0;
  let hits = 0;
  for (let i = 0; i < N; i++) {
    const r = sunStoneSpin(10, { rng });
    paid += r.payout;
    wagered += 10;
    if (r.payout > 0) hits++;
  }
  const rtp = paid / wagered;
  const hit = hits / N;
  assert.ok(rtp >= SUN_STONE_RTP[0] && rtp <= SUN_STONE_RTP[1], `sun-stone RTP ${rtp} outside ${SUN_STONE_RTP}`);
  assert.ok(hit >= SUN_STONE_HIT[0] && hit <= SUN_STONE_HIT[1], `sun-stone hit ${hit} outside ${SUN_STONE_HIT}`);
});

test('dice-classic exact RTP for every target and direction at default 9800 bps is inside 97-99%', () => {
  for (const direction of ['under', 'over']) {
    for (let target = 5; target <= 95; target++) {
      const { winChance, multiplier } = computeOdds(target, direction, 9800);
      // Exact: each roll 1..100 wins with probability winChance/100, paying floor(bet*multiplier).
      const bet = 100;
      const payout = Math.floor(bet * multiplier);
      const rtp = (winChance / 100) * payout / bet;
      assert.ok(rtp >= DICE_RTP[0] && rtp <= DICE_RTP[1], `dice ${direction} ${target} RTP ${rtp} outside ${DICE_RTP}`);
    }
  }
});

test('dice-classic roll reports the chosen target/direction and pays only on a win', () => {
  for (let i = 0; i < 200; i++) {
    const r = diceRoll(10, { target: 30, direction: 'over' }, { rtpBps: 9800 });
    assert.equal(r.target, 30);
    assert.equal(r.direction, 'over');
    assert.equal(r.won, r.roll > 30);
    assert.equal(r.payout, r.won ? Math.floor(10 * r.multiplier) : 0);
  }
});
