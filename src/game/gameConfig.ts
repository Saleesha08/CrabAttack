import type { BonusPrize, SafeCrabKind } from './types';

/** The game's id on the Game Engine API (Engine Crab, api/crab). */
export const API_GAME_ID = 'crab-attack';

/**
 * Every tunable number in the game. Components and the engine read from here; nothing else hardcodes them.
 *
 * Maths (see multiplierCalculator.ts):
 * - A board has `board.holes` holes, `board.angryCrabs` of them Angry Crabs, placed before the first pick.
 * - After k safe reveals the multiplier is fairOdds(k) × boardRtp × the boosts of the crabs found so far.
 * - Each crab's boost (`crabs.*.factor`) is drawn with its weight; the boosts average exactly ×1, so every
 *   way of playing (cash out early, late, on a Golden Crab…) returns the same RTP.
 * - A bet opens KING OF THE BEACH instead with `bonus.triggerChance`. The board's RTP is lowered to pay for
 *   it, so the whole game returns `rtp`. Buying the bonus costs `buyCostMultiplier` × bet and pays the same
 *   prizes, so it returns meanPrize / buyCostMultiplier. Its price is one wallet debit, and no debit may be more than
 *   the max bet, so it is offered for bets up to bet.max / buyCostMultiplier.
 *
 * The Game Engine API's CrabRules (Domain/Crab/Crab.cs) has the same maths; change the two together.
 */
export const GAME_CONFIG = {
  currency: 'ZAR',
  locale: 'en-ZA',
  /** Demo wallet only. */
  startingBalance: 10000,

  bet: {
    min: 1,
    max: 500,
    step: 1,
    default: 10,
    quick: [1, 5, 10, 25, 50],
  },
  /** Cap on what one round can pay. */
  maxWin: 150_000,

  board: {
    holes: 9,
    /** How many holes hide an Angry Crab: the crash odds. */
    angryCrabs: 2,
  },
  /** Return to player of the whole game, bonus included. */
  rtp: 0.96,

  /** Safe crabs: how often each appears under a safe hole, and its boost to the multiplier. */
  crabs: {
    baby: { weight: 30, factor: 0.88 },
    pirate: { weight: 30, factor: 1.0 },
    lucky: { weight: 20, factor: 1.05 },
    diamond: { weight: 10, factor: 1.12 },
    golden: { weight: 10, factor: 1.14 },
  } satisfies Record<SafeCrabKind, { weight: number; factor: number }>,

  bonus: {
    /** Chance that a bet opens KING OF THE BEACH on its first pick. */
    triggerChance: 1 / 600,
    /** BUY KING CRAB price, times the bet. */
    buyCostMultiplier: 25,
    shells: 5,
    prizes: [
      { key: 'coinShower', label: 'Coin Shower', multiplier: 8, weight: 40 },
      { key: 'cashPrize', label: 'Cash Prize', multiplier: 15, weight: 30 },
      { key: 'multiplierReward', label: 'Multiplier Reward', multiplier: 25, weight: 18 },
      { key: 'treasureJackpot', label: 'Treasure Jackpot', multiplier: 60, weight: 10 },
      { key: 'megaReward', label: 'Mega Reward', multiplier: 290, weight: 2 },
    ] satisfies BonusPrize[],
  },

  /** Effects when the multiplier first passes each value. */
  milestones: [
    { at: 2, effect: 'crabDance', label: 'Crab dance!' },
    { at: 5, effect: 'goldenSand', label: 'Golden sand!' },
    { at: 10, effect: 'beachParty', label: 'Beach party!' },
    { at: 20, effect: 'kingCrab', label: 'The King is watching…' },
  ] as const,

  autoCashout: {
    enabled: false,
    target: 2,
    min: 1.1,
    max: 100,
  },

  /** Animation lengths in ms, scaled by the speed setting. */
  timings: {
    roundStart: 900,
    reveal: 700,
    crash: 2300,
    cashout: 1100,
    bonusIntro: 3800,
    shellOpen: 1500,
    bonusResult: 2600,
  },
  speeds: { normal: 1, fast: 0.6 },

  sound: {
    master: 0.8,
    music: 0.45,
    sfx: 0.8,
    /** The same sound never starts twice within this many ms. */
    minRepeatMs: 80,
  },

  history: { size: 16 },

  /** Pretend network delay of the demo engine, in ms. */
  demoLatencyMs: [90, 220] as [number, number],
};

export type GameConfig = typeof GAME_CONFIG;

/** On the Game Engine API the game's limits are the server's (the back office can change them). */
export function applyServerLimits(limits: { minBet: number; maxBet: number; maxWin: number }): void {
  GAME_CONFIG.bet.min = limits.minBet;
  GAME_CONFIG.bet.max = limits.maxBet;
  GAME_CONFIG.maxWin = limits.maxWin;
  GAME_CONFIG.bet.default = Math.min(Math.max(GAME_CONFIG.bet.default, limits.minBet), limits.maxBet);
}
export type MilestoneEffect = (typeof GAME_CONFIG.milestones)[number]['effect'];
