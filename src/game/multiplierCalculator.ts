import { GAME_CONFIG, type GameConfig } from './gameConfig';
import type { SafeCrabKind } from './types';

/** Fair odds of surviving `revealed` picks: C(holes, k) / C(holes − angry, k). */
export function fairOdds(revealed: number, config: GameConfig = GAME_CONFIG): number {
  const { holes, angryCrabs } = config.board;
  let odds = 1;
  for (let i = 0; i < revealed; i++) odds *= (holes - i) / (holes - angryCrabs - i);
  return odds;
}

export function maxSafeReveals(config: GameConfig = GAME_CONFIG): number {
  return config.board.holes - config.board.angryCrabs;
}

/** Average bonus prize, times the bet. */
export function meanBonusMultiplier(config: GameConfig = GAME_CONFIG): number {
  const prizes = config.bonus.prizes;
  const total = prizes.reduce((sum, p) => sum + p.weight, 0);
  return prizes.reduce((sum, p) => sum + p.multiplier * p.weight, 0) / total;
}

/** Average crab boost. Must be exactly 1 for every cash-out strategy to return the same RTP. */
export function meanCrabFactor(config: GameConfig = GAME_CONFIG): number {
  const crabs = Object.values(config.crabs);
  const total = crabs.reduce((sum, c) => sum + c.weight, 0);
  return crabs.reduce((sum, c) => sum + c.factor * c.weight, 0) / total;
}

/** RTP of a board round, set so the whole game (boards plus triggered bonuses) returns config.rtp. */
export function boardRtp(config: GameConfig = GAME_CONFIG): number {
  const p = config.bonus.triggerChance;
  return (config.rtp - p * meanBonusMultiplier(config)) / (1 - p);
}

/** RTP of buying the bonus. */
export function buyBonusRtp(config: GameConfig = GAME_CONFIG): number {
  return meanBonusMultiplier(config) / config.bonus.buyCostMultiplier;
}

/** The multiplier before crab boosts, after `revealed` safe reveals. 1.00 before the first. */
export function baseMultiplier(revealed: number, config: GameConfig = GAME_CONFIG): number {
  return revealed === 0 ? 1 : fairOdds(revealed, config) * boardRtp(config);
}

/** Exact multiplier after these safe crabs. */
export function roundMultiplier(crabs: readonly SafeCrabKind[], config: GameConfig = GAME_CONFIG): number {
  return crabs.reduce((m, crab) => m * config.crabs[crab].factor, baseMultiplier(crabs.length, config));
}

/** What players see and are paid on: rounded down to 2 decimals. */
export function displayMultiplier(multiplier: number): number {
  return Math.floor(multiplier * 100 + 1e-9) / 100;
}

export function formatMultiplier(multiplier: number): string {
  return `${displayMultiplier(multiplier).toFixed(2)}x`;
}

/** Base multipliers for 1…maxSafeReveals reveals, for the paytable. */
export function ladder(config: GameConfig = GAME_CONFIG): number[] {
  return Array.from({ length: maxSafeReveals(config) }, (_, i) => displayMultiplier(baseMultiplier(i + 1, config)));
}
