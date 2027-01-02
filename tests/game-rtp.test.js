import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spin as sunStoneSpin } from '../services/game-engine/games/sun-stone/engine.js';
import { spin as vaultSpin, SYMBOL_WEIGHTS as VAULT_WEIGHTS } from '../services/game-engine/games/vault-777/engine.js';
import { roll as diceRoll, computeOdds } from '../services/game-engine/games/dice-classic/engine.js';
import { spin as touchmanSpin, validateBet as validateTouchmanBet, parseOptions as parseTouchmanOptions } from '../services/game-engine/games/phantom-touchman/engine.js';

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

test('phantom-touchman base RTP and hit rate over 250k seeded spins stay inside calibrated bands', () => {
  const rng = seeded(77);
  const N = 250000;
  let paid = 0;
  let wagered = 0;
  let hits = 0;
  let hauntTriggers = 0;
  for (let i = 0; i < N; i++) {
    const r = touchmanSpin(100, { rng });
    assert.equal(r.grid.length, 3);
    assert.equal(r.grid[0].length, 5);
    paid += r.payout;
    wagered += 100;
    if (r.payout > 0) hits++;
    if (r.state.haunt.triggered) hauntTriggers++;
  }
  const rtp = paid / wagered;
  const hitRate = hits / N;
  const triggerRate = hauntTriggers / N;
  assert.ok(rtp >= 0.92 && rtp <= 0.98, `phantom-touchman base RTP ${rtp} outside 0.92-0.98`);
  assert.ok(hitRate >= 0.25 && hitRate <= 0.38, `phantom-touchman hit rate ${hitRate} outside 0.25-0.38`);
  assert.ok(triggerRate >= 0.015 && triggerRate <= 0.05, `phantom-touchman haunt trigger ${triggerRate} outside 0.015-0.05`);
});

test('phantom-touchman validates bets, sanitizes lockedRows, and locks wild rows during Free Spin Haunt', () => {
  assert.equal(validateTouchmanBet(25), true);
  assert.equal(validateTouchmanBet(999), false);
  assert.deepEqual(parseTouchmanOptions({ lockedRows: [2, 0, 99, 'bad'] }), { ok: true, options: { lockedRows: [2] } });

  // Deterministic Haunt spin with locked wild row 1
  const hauntRes = touchmanSpin(50, {
    hauntActive: true,
    hauntSpins: 3,
    lockedRows: [1],
    rng: () => 40 // coin-wisp
  });
  assert.deepEqual(hauntRes.grid[1], ['phantom-wild', 'phantom-wild', 'phantom-wild', 'phantom-wild', 'phantom-wild']);
  assert.equal(hauntRes.state.haunt.active, true);
  assert.equal(hauntRes.state.haunt.spinsRemaining, 2);
  assert.equal(hauntRes.state.haunt.multiplier, 2);
  assert.deepEqual(hauntRes.state.haunt.lockedRows, [1]);
  assert.ok(hauntRes.winningRows.includes(1));
  assert.ok(hauntRes.payout > 0);

  // Client-supplied lockedRows without active hauntSpins must NOT force wild rows
  const parsed = parseTouchmanOptions({ lockedRows: [0] });
  const exploitAttempt = touchmanSpin(100, { ...parsed.options, rng: () => 40 });
  assert.deepEqual(exploitAttempt.grid[0], ['coin-wisp', 'coin-wisp', 'coin-wisp', 'coin-wisp', 'coin-wisp']);
});

test('configurable rtpBps scales observed RTP for sun-stone, vault-777, and phantom-touchman', () => {
  const measure = (fn, bet, config, seedNum, rounds = 60000) => {
    const rng = seeded(seedNum);
    let paid = 0;
    for (let i = 0; i < rounds; i += 1) {
      paid += fn(bet, { rng }, config).payout;
    }
    return paid / (bet * rounds);
  };

  const sunLow = measure(sunStoneSpin, 100, { rtpBps: 8000 }, 101);
  const sunHigh = measure(sunStoneSpin, 100, { rtpBps: 9850 }, 101);
  assert.ok(sunLow >= 0.77 && sunLow <= 0.83, `sun-stone 8000 bps RTP ${sunLow} out of band`);
  assert.ok(sunHigh >= 0.955 && sunHigh <= 1.015, `sun-stone 9850 bps RTP ${sunHigh} out of band`);
  assert.ok(sunHigh - sunLow >= 0.14, `sun-stone RTP delta too small: ${sunHigh - sunLow}`);

  const vaultLow = measure(vaultSpin, 100, { rtpBps: 8000 }, 202);
  const vaultHigh = measure(vaultSpin, 100, { rtpBps: 9850 }, 202);
  assert.ok(vaultLow >= 0.77 && vaultLow <= 0.83, `vault-777 8000 bps RTP ${vaultLow} out of band`);
  assert.ok(vaultHigh >= 0.955 && vaultHigh <= 1.015, `vault-777 9850 bps RTP ${vaultHigh} out of band`);

  const touchLow = measure(touchmanSpin, 100, { rtpBps: 8200 }, 303);
  const touchHigh = measure(touchmanSpin, 100, { rtpBps: 9800 }, 303);
  assert.ok(touchLow >= 0.78 && touchLow <= 0.86, `phantom-touchman 8200 bps RTP ${touchLow} out of band`);
  assert.ok(touchHigh >= 0.94 && touchHigh <= 1.02, `phantom-touchman 9800 bps RTP ${touchHigh} out of band`);
});
