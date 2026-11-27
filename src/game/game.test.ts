import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from './gameConfig';
import { EngineError } from './gameEngine';
import { canCashOut, gameReducer, initialStore, type GameStore } from './gameState';
import { MockGameEngine } from './mockGameEngine';
import {
  boardRtp,
  buyBonusRtp,
  displayMultiplier,
  fairOdds,
  maxSafeReveals,
  meanBonusMultiplier,
  meanCrabFactor,
  roundMultiplier,
} from './multiplierCalculator';
import { generateRound, type RandomSource } from './outcomeGenerator';
import { payoutFor } from './payoutCalculator';
import { SAFE_CRABS, type SafeCrabKind } from './types';

/** Repeatable random numbers. */
function seeded(seed: number): RandomSource {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const engine = (forced: ConstructorParameters<typeof MockGameEngine>[0] = {}) =>
  new MockGameEngine({ latencyMs: [0, 0], startingBalance: 1000, random: seeded(7), ...forced });

describe('maths', () => {
  it('crab boosts average exactly ×1, so every cash-out strategy returns the same RTP', () => {
    expect(meanCrabFactor()).toBeCloseTo(1, 12);
  });

  it('pays fair odds: survival chance × fair odds is 1 for every number of reveals', () => {
    const { holes, angryCrabs } = GAME_CONFIG.board;
    for (let k = 1; k <= maxSafeReveals(); k++) {
      let survive = 1;
      for (let i = 0; i < k; i++) survive *= (holes - angryCrabs - i) / (holes - i);
      expect(survive * fairOdds(k)).toBeCloseTo(1, 12);
    }
  });

  it('returns the configured RTP overall, and when the bonus is bought', () => {
    const p = GAME_CONFIG.bonus.triggerChance;
    expect((1 - p) * boardRtp() + p * meanBonusMultiplier()).toBeCloseTo(GAME_CONFIG.rtp, 12);
    expect(meanBonusMultiplier()).toBeCloseTo(24, 12);
    expect(buyBonusRtp()).toBeCloseTo(0.96, 12);
  });

  it('raises the multiplier on every safe reveal, even with the smallest boost', () => {
    const smallest = SAFE_CRABS.reduce((a, b) => (GAME_CONFIG.crabs[a].factor < GAME_CONFIG.crabs[b].factor ? a : b));
    let previous = 1;
    const crabs: SafeCrabKind[] = [];
    for (let k = 1; k <= maxSafeReveals(); k++) {
      crabs.push(smallest);
      const m = displayMultiplier(roundMultiplier(crabs));
      expect(m).toBeGreaterThan(previous);
      previous = m;
    }
  });

  it('pays bet × the shown multiplier, rounded down to the cent and capped at the max win', () => {
    expect(payoutFor(10, 3.5)).toBe(35);
    expect(payoutFor(3, 1.18999)).toBe(3.54);
    expect(payoutFor(500, 9999)).toBe(GAME_CONFIG.maxWin);
  });

  it('simulated play returns close to the board RTP for early, middle and late cash-outs', () => {
    const random = seeded(2024);
    for (const stopAt of [1, 3, 7]) {
      let staked = 0;
      let paid = 0;
      for (let n = 0; n < 300_000; n++) {
        const { board } = generateRound(random, GAME_CONFIG);
        const order = [...board.keys()];
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(random() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        const found: SafeCrabKind[] = [];
        staked += 1;
        for (const hole of order) {
          const crab = board[hole];
          if (crab === 'angry') break;
          found.push(crab);
          if (found.length === stopAt) {
            paid += displayMultiplier(roundMultiplier(found));
            break;
          }
        }
      }
      // Wider for late cash-outs, which win rarely but big.
      expect(Math.abs(paid / staked - boardRtp())).toBeLessThan(stopAt === 7 ? 0.04 : 0.012);
    }
  }, 60_000);
});

describe('outcome generator', () => {
  it('hides exactly the configured number of Angry Crabs', () => {
    const random = seeded(1);
    for (let i = 0; i < 500; i++) {
      const { board } = generateRound(random);
      expect(board).toHaveLength(GAME_CONFIG.board.holes);
      expect(board.filter((c) => c === 'angry')).toHaveLength(GAME_CONFIG.board.angryCrabs);
    }
  });

  it('can be forced for testing', () => {
    expect(generateRound(seeded(3), GAME_CONFIG, 'crash').board.every((c) => c === 'angry')).toBe(true);
    expect(generateRound(seeded(3), GAME_CONFIG, 'safe').board.includes('angry')).toBe(false);
    expect(generateRound(seeded(3), GAME_CONFIG, 'bonus').bonus).not.toBeNull();
    const golden = generateRound(seeded(3), GAME_CONFIG, 'golden').board;
    expect(golden.filter((c) => c !== 'angry').every((c) => c === 'golden')).toBe(true);
  });
});

describe('demo engine', () => {
  it('takes the bet once, however often the same request is sent', async () => {
    const e = engine();
    const [a, b] = await Promise.all([
      e.startRound({ bet: 10, autoCashout: null, requestId: 'r1' }),
      e.startRound({ bet: 10, autoCashout: null, requestId: 'r1' }),
    ]);
    expect(a).toEqual(b);
    expect((await e.getSession()).balance).toBe(990);
  });

  it('refuses a second round while one is open, and bets it can’t cover', async () => {
    const e = engine();
    await e.startRound({ bet: 10, autoCashout: null, requestId: 'a' });
    await expect(e.startRound({ bet: 10, autoCashout: null, requestId: 'b' })).rejects.toMatchObject({ code: 'ROUND_IN_PROGRESS' });
    const poor = new MockGameEngine({ latencyMs: [0, 0], startingBalance: 5 });
    await expect(poor.startRound({ bet: 10, autoCashout: null, requestId: 'c' })).rejects.toBeInstanceOf(EngineError);
  });

  it('won’t dig a hole twice or cash out before the first crab, and pays bet × multiplier', async () => {
    const e = engine({ forced: 'safe' });
    const { roundId } = await e.startRound({ bet: 10, autoCashout: null, requestId: 'a' });
    await expect(e.cashOut({ roundId, requestId: 'c0' })).rejects.toMatchObject({ code: 'NOTHING_TO_CASH_OUT' });
    const first = await e.reveal({ roundId, hole: 4, requestId: 'h1' });
    expect(first.outcome).toBe('safe');
    await expect(e.reveal({ roundId, hole: 4, requestId: 'h2' })).rejects.toMatchObject({ code: 'HOLE_TAKEN' });
    const settlement = await e.cashOut({ roundId, requestId: 'c1' });
    expect(settlement.payout).toBe(payoutFor(10, settlement.multiplier));
    expect(settlement.balance).toBe(990 + settlement.payout);
    await expect(e.cashOut({ roundId, requestId: 'c2' })).rejects.toMatchObject({ code: 'ROUND_NOT_ACTIVE' });
  });

  it('ends the round on an Angry Crab and shows the whole board', async () => {
    const e = engine({ forced: 'crash' });
    const { roundId } = await e.startRound({ bet: 10, autoCashout: null, requestId: 'a' });
    const result = await e.reveal({ roundId, hole: 0, requestId: 'h' });
    expect(result.outcome).toBe('angry');
    if (result.outcome === 'angry') expect(result.board).toHaveLength(9);
    await expect(e.cashOut({ roundId, requestId: 'c' })).rejects.toMatchObject({ code: 'ROUND_NOT_ACTIVE' });
    expect((await e.getSession()).balance).toBe(990);
  });

  it('cashes out by itself at the auto cash-out target', async () => {
    const e = engine({ forced: 'safe' });
    const { roundId } = await e.startRound({ bet: 10, autoCashout: 1.5, requestId: 'a' });
    let settled = null;
    for (let hole = 0; hole < 9 && !settled; hole++) {
      const r = await e.reveal({ roundId, hole, requestId: `h${hole}` });
      if (r.outcome === 'safe') settled = r.settled;
    }
    expect(settled?.reason).toBe('auto');
    expect(settled!.multiplier).toBeGreaterThanOrEqual(1.5);
  });

  it('plays a triggered and a bought King of the Beach for the prize drawn before the pick', async () => {
    const e = engine({ forced: 'bonus' });
    const { roundId } = await e.startRound({ bet: 10, autoCashout: null, requestId: 'a' });
    const reveal = await e.reveal({ roundId, hole: 2, requestId: 'h' });
    expect(reveal.outcome).toBe('bonus');
    const shell = await e.openShell({ roundId, shell: 3, requestId: 's' });
    expect(shell.shells[3]).toEqual(shell.prize);
    expect(shell.amount).toBe(10 * shell.prize.multiplier);
    expect(shell.balance).toBe(990 + shell.amount);

    const bought = await e.buyBonus({ bet: 2, requestId: 'b' });
    expect(bought.cost).toBe(50);
    expect(bought.balance).toBe(shell.balance - 50);
    const opened = await e.openShell({ roundId: bought.bonus.roundId, shell: 0, requestId: 's2' });
    expect(opened.amount).toBe(2 * opened.prize.multiplier);
  });
});

describe('state machine', () => {
  const ready = (): GameStore => gameReducer(initialStore, { type: 'SESSION_LOADED', session: { balance: 100, currency: 'ZAR' } });

  it('locks the bet once a round starts and ignores a second BET', () => {
    let s = gameReducer(ready(), { type: 'BET_REQUESTED' });
    expect(s.state).toBe('ROUND_STARTING');
    expect(gameReducer(s, { type: 'BET_REQUESTED' })).toBe(s);
    expect(gameReducer(s, { type: 'SET_BET', bet: 50 }).bet).toBe(GAME_CONFIG.bet.default);
    s = gameReducer(s, { type: 'ROUND_STARTED', result: { roundId: 'r', bet: 10, balance: 90 } });
    s = gameReducer(s, { type: 'ROUND_READY' });
    expect(s.state).toBe('ACTIVE');
    expect(canCashOut(s)).toBe(false);
  });

  it('applies a reveal after its animation, then allows cashing out', () => {
    let s = gameReducer(ready(), { type: 'BET_REQUESTED' });
    s = gameReducer(s, { type: 'ROUND_STARTED', result: { roundId: 'r', bet: 10, balance: 90 } });
    s = gameReducer(s, { type: 'ROUND_READY' });
    s = gameReducer(s, { type: 'REVEAL_REQUESTED', hole: 4 });
    expect(s.state).toBe('REVEALING');
    expect(gameReducer(s, { type: 'REVEAL_REQUESTED', hole: 5 })).toBe(s);
    s = gameReducer(s, {
      type: 'REVEAL_RESULT',
      result: { outcome: 'safe', hole: 4, crab: 'golden', factor: 1.14, multiplier: 1.34, revealed: 1, payout: 13.4, settled: null },
    });
    expect(s.round!.holes[4].status).toBe('digging');
    s = gameReducer(s, { type: 'REVEAL_SETTLED' });
    expect(s.state).toBe('ACTIVE');
    expect(s.round!.holes[4]).toMatchObject({ status: 'safe', crab: 'golden' });
    expect(canCashOut(s)).toBe(true);
    expect(gameReducer(s, { type: 'REVEAL_REQUESTED', hole: 4 })).toBe(s);
  });
});
