export type SafeCrabKind = 'golden' | 'lucky' | 'baby' | 'diamond' | 'pirate';
export type CrabKind = SafeCrabKind | 'angry';

export const SAFE_CRABS: readonly SafeCrabKind[] = ['golden', 'lucky', 'baby', 'diamond', 'pirate'];

/** The game's states. Only the reducer in gameState.ts moves between them. */
export type GameState =
  | 'IDLE'
  | 'BETTING'
  | 'ROUND_STARTING'
  | 'ACTIVE'
  | 'REVEALING'
  | 'CASHING_OUT'
  | 'CRASHING'
  | 'CRASHED'
  | 'BONUS_INTRO'
  | 'BONUS_ACTIVE'
  | 'BONUS_RESULT'
  | 'ROUND_COMPLETE';

export type BonusPrizeKey = 'coinShower' | 'cashPrize' | 'multiplierReward' | 'treasureJackpot' | 'megaReward';

export interface BonusPrize {
  key: BonusPrizeKey;
  label: string;
  /** Times the round's bet. */
  multiplier: number;
  weight: number;
}

export interface Session {
  balance: number;
  currency: string;
}

export interface StartRoundResult {
  roundId: string;
  bet: number;
  balance: number;
}

export interface Settlement {
  reason: 'cashout' | 'auto' | 'cleared';
  multiplier: number;
  payout: number;
  balance: number;
  /** Every hole's crab, shown once the round is over. */
  board: CrabKind[];
}

export interface BonusOffer {
  roundId: string;
  /** The amount the prizes are multiples of. */
  stake: number;
  shells: number;
  source: 'triggered' | 'bought';
}

export type RevealResult =
  | {
      outcome: 'safe';
      hole: number;
      crab: SafeCrabKind;
      /** This crab's boost to the multiplier. */
      factor: number;
      multiplier: number;
      revealed: number;
      payout: number;
      /** Set when the round ended on this reveal: auto cash-out, or every safe crab found. */
      settled: Settlement | null;
    }
  | { outcome: 'angry'; hole: number; multiplier: number; board: CrabKind[] }
  | { outcome: 'bonus'; hole: number; bonus: BonusOffer };

export interface BuyBonusResult {
  bonus: BonusOffer;
  cost: number;
  balance: number;
}

export interface ShellResult {
  roundId: string;
  shell: number;
  prize: BonusPrize;
  amount: number;
  /** What every shell held: the picked one holds the prize, the others the engine's decoys. */
  shells: BonusPrize[];
  balance: number;
}

export interface HistoryEntry {
  id: string;
  kind: 'win' | 'crash' | 'bonus';
  multiplier: number;
  bet: number;
  payout: number;
}

/** Provably fair, on the Game Engine API: the next round's commitment and the finished rounds with their seeds. */
export interface FairnessView {
  /** The next round: its server seed's SHA-256 (published before the bet), and the client seed and nonce it will use. */
  next: { serverSeedHash: string; clientSeed: string; nonce: number };
  /** Finished rounds, newest first (the server keeps the last 50 of this session). */
  rounds: FairRound[];
}

export interface FairRound {
  id: string;
  /** Unix ms. */
  time: number;
  bet: number;
  /** What was paid in: the bet, or 25× it for a bought King. */
  cost: number;
  bought: boolean;
  status: 'cashed' | 'auto' | 'cleared' | 'crashed' | 'bonus';
  multiplier: number;
  payout: number;
  /** Holes dug, in order. */
  dug: number[];
  kingHole: number | null;
  shell: number | null;
  /** Every hole's crab as drawn (empty for a bought King). */
  board: CrabKind[];
  king: boolean;
  prize: BonusPrizeKey;
  serverSeed: string;
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  /** The hash the game showed before this bet, when this visit saw it. */
  announcedHash?: string;
}
