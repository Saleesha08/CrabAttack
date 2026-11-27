import { GAME_CONFIG, type GameConfig } from './gameConfig';
import { SAFE_CRABS, type BonusPrize, type CrabKind, type SafeCrabKind } from './types';

/** Uniform in [0, 1). */
export type RandomSource = () => number;

/** The browser's CSPRNG. Fine for the demo engine; a real-money server draws its own outcomes. */
export const cryptoRandom: RandomSource = () => {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] / 2 ** 32;
};

/** Development only: make every round come out a certain way (?force=… in the address bar). */
export type ForcedOutcome = 'crash' | 'safe' | 'bonus' | SafeCrabKind;

export const FORCED_OUTCOMES: readonly ForcedOutcome[] = ['crash', 'safe', 'bonus', ...SAFE_CRABS];

export interface BonusOutcome {
  prize: BonusPrize;
  /** What the other shells show. Decoration, drawn from the same prize table. */
  decoys: BonusPrize[];
}

/** Everything about a round, fixed when the bet is placed, before the player touches the board. */
export interface RoundOutcome {
  board: CrabKind[];
  /** Set when this bet opens KING OF THE BEACH on its first pick instead of playing the board. */
  bonus: BonusOutcome | null;
}

export function pickWeighted<T>(items: readonly T[], weightOf: (item: T) => number, random: RandomSource): T {
  const total = items.reduce((sum, item) => sum + weightOf(item), 0);
  let roll = random() * total;
  for (const item of items) {
    roll -= weightOf(item);
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

function pickCrab(random: RandomSource, config: GameConfig): SafeCrabKind {
  return pickWeighted(SAFE_CRABS, (crab) => config.crabs[crab].weight, random);
}

export function generateBonus(random: RandomSource, config: GameConfig = GAME_CONFIG): BonusOutcome {
  const prizes = config.bonus.prizes;
  const prize = pickWeighted(prizes, (p) => p.weight, random);
  const decoys = Array.from({ length: config.bonus.shells - 1 }, () => pickWeighted(prizes, (p) => p.weight, random));
  return { prize, decoys };
}

export function generateRound(random: RandomSource, config: GameConfig = GAME_CONFIG, forced: ForcedOutcome | null = null): RoundOutcome {
  const { holes, angryCrabs } = config.board;
  const board: CrabKind[] = Array.from({ length: holes }, () => pickCrab(random, config));

  // Angry Crabs go under distinct random holes (a partial Fisher–Yates shuffle of the hole numbers).
  const order = Array.from({ length: holes }, (_, i) => i);
  for (let i = 0; i < angryCrabs; i++) {
    const j = i + Math.floor(random() * (holes - i));
    [order[i], order[j]] = [order[j], order[i]];
    board[order[i]] = 'angry';
  }

  let bonus = random() < config.bonus.triggerChance ? generateBonus(random, config) : null;

  if (forced === 'crash') board.fill('angry');
  else if (forced === 'safe') board.forEach((c, i) => c === 'angry' && (board[i] = pickCrab(random, config)));
  else if (forced === 'bonus') bonus = generateBonus(random, config);
  else if (forced) board.forEach((c, i) => c !== 'angry' && (board[i] = forced));
  if (forced && forced !== 'bonus') bonus = null;

  return { board, bonus };
}
