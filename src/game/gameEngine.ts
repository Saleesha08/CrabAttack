import type { BuyBonusResult, FairnessView, RevealResult, Session, Settlement, ShellResult, StartRoundResult } from './types';

/**
 * Everything the game needs from whoever decides results. The UI only talks to this interface, so the
 * demo engine (mockGameEngine.ts) can be swapped for a real server without touching components.
 *
 * Rules every implementation must keep:
 * - A round's outcome (every hole, and whether it is a bonus round) is fixed when the bet is accepted.
 * - Reveals only report what is already under a hole; picking a hole never changes what is there.
 * - The engine owns the balance and every payout.
 * - Each request carries a unique requestId. Sending the same one again returns the first answer
 *   instead of doing the work twice (double clicks, retries).
 */
export interface GameEngine {
  getSession(): Promise<Session>;
  startRound(request: { bet: number; autoCashout: number | null; requestId: string }): Promise<StartRoundResult>;
  reveal(request: { roundId: string; hole: number; requestId: string }): Promise<RevealResult>;
  cashOut(request: { roundId: string; requestId: string }): Promise<Settlement>;
  buyBonus(request: { bet: number; requestId: string }): Promise<BuyBonusResult>;
  openShell(request: { roundId: string; shell: number; requestId: string }): Promise<ShellResult>;
  /** Provably fair: the next round's seed hash and the finished rounds' seeds. null when results aren't drawn by a server (demo). */
  getFairness(): Promise<FairnessView | null>;
  /** Sets the client seed for the next rounds (between rounds only). */
  setClientSeed(clientSeed: string): Promise<FairnessView>;
}

export type EngineErrorCode =
  | 'INSUFFICIENT_FUNDS'
  | 'INVALID_BET'
  | 'ROUND_IN_PROGRESS'
  | 'ROUND_NOT_ACTIVE'
  | 'HOLE_TAKEN'
  | 'INVALID_HOLE'
  | 'NOTHING_TO_CASH_OUT'
  | 'SESSION_EXPIRED'
  | 'SERVER'
  | 'NETWORK';

export class EngineError extends Error {
  readonly code: EngineErrorCode;
  readonly retryable: boolean;

  constructor(code: EngineErrorCode, message: string, retryable = false) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
    this.retryable = retryable;
  }
}

export function toEngineError(error: unknown): EngineError {
  if (error instanceof EngineError) return error;
  return new EngineError('NETWORK', 'The beach is out of reach. Check your connection and try again.', true);
}

/**
 * A random UUID. crypto.randomUUID only exists on secure (https) pages, and a page in an iframe counts as secure
 * only if every page around it is too: in a lobby served over plain http, the UUID is built by hand instead.
 */
export function newRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
