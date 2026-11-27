/**
 * DEMO ONLY. A stand-in for the game server while there is none: it keeps a pretend wallet and decides
 * rounds with the browser's CSPRNG. It behaves like a server would (outcomes fixed at the bet, hidden
 * from the UI until revealed, duplicate requests answered once), but nothing here may decide a
 * real-money result.
 */
import { GAME_CONFIG, type GameConfig } from './gameConfig';
import { EngineError, newRequestId, type GameEngine } from './gameEngine';
import { maxSafeReveals, roundMultiplier, displayMultiplier } from './multiplierCalculator';
import { cryptoRandom, generateBonus, generateRound, type BonusOutcome, type ForcedOutcome, type RandomSource, type RoundOutcome } from './outcomeGenerator';
import { payoutFor, roundMoney } from './payoutCalculator';
import type { BonusOffer, BonusPrize, BuyBonusResult, FairnessView, RevealResult, SafeCrabKind, Session, Settlement, ShellResult, StartRoundResult } from './types';

export interface MockEngineOptions {
  config?: GameConfig;
  random?: RandomSource;
  startingBalance?: number;
  /** Every round comes out this way. Development and tests only. */
  forced?: ForcedOutcome | null;
  latencyMs?: [number, number];
  /** Keeps the demo balance between visits. */
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

interface ServerRound {
  id: string;
  bet: number;
  outcome: RoundOutcome;
  revealed: number[];
  crabs: SafeCrabKind[];
  autoCashout: number | null;
  status: 'active' | 'bonus' | 'over';
  bonus: BonusOutcome | null;
  source: 'triggered' | 'bought';
}

// v2 since the starting balance went up to R10,000 (2026-11-20), so saved R1,000 wallets start afresh.
const BALANCE_KEY = 'crab-attack:demo-balance-v2';

export class MockGameEngine implements GameEngine {
  private readonly config: GameConfig;
  private readonly random: RandomSource;
  private readonly forced: ForcedOutcome | null;
  private readonly latency: [number, number];
  private readonly storage: MockEngineOptions['storage'];
  private balance: number;
  private readonly rounds = new Map<string, ServerRound>();
  private readonly answered = new Map<string, Promise<unknown>>();
  private activeRoundId: string | null = null;

  constructor(options: MockEngineOptions = {}) {
    this.config = options.config ?? GAME_CONFIG;
    this.random = options.random ?? cryptoRandom;
    this.forced = options.forced ?? null;
    this.latency = options.latencyMs ?? this.config.demoLatencyMs;
    this.storage = options.storage ?? null;
    const stored = Number(this.storage?.getItem(BALANCE_KEY));
    this.balance = options.startingBalance ?? (stored > 0 ? stored : this.config.startingBalance);
  }

  /** Demo: give the player a fresh wallet. */
  resetBalance(amount: number = this.config.startingBalance): void {
    this.balance = amount;
    this.save();
  }

  private save(): void {
    this.storage?.setItem(BALANCE_KEY, String(this.balance));
  }

  private async wait(): Promise<void> {
    const [min, max] = this.latency;
    if (max <= 0) return;
    await new Promise((resolve) => setTimeout(resolve, min + this.random() * (max - min)));
  }

  /** Runs a request once per requestId; a repeat gets the first answer (or the same error). */
  private once<T>(requestId: string, work: () => T): Promise<T> {
    const existing = this.answered.get(requestId);
    if (existing) return existing as Promise<T>;
    const answer = this.wait().then(work);
    this.answered.set(requestId, answer);
    return answer;
  }

  private newId(): string {
    return newRequestId();
  }

  private round(roundId: string): ServerRound {
    const round = this.rounds.get(roundId);
    if (!round) throw new EngineError('ROUND_NOT_ACTIVE', 'That round has ended.');
    return round;
  }

  private checkBet(bet: number, price: number): void {
    const { min, max } = this.config.bet;
    if (!Number.isFinite(bet) || bet < min || bet > max || roundMoney(bet) !== bet)
      throw new EngineError('INVALID_BET', `Bets are ${min}–${max}.`);
    if (this.activeRoundId) throw new EngineError('ROUND_IN_PROGRESS', 'Finish the current round first.');
    if (price > this.balance) throw new EngineError('INSUFFICIENT_FUNDS', 'Not enough balance for that.');
  }

  private settle(round: ServerRound, reason: Settlement['reason']): Settlement {
    const multiplier = displayMultiplier(roundMultiplier(round.crabs, this.config));
    const payout = payoutFor(round.bet, multiplier, this.config.maxWin);
    this.balance = roundMoney(this.balance + payout);
    round.status = 'over';
    this.activeRoundId = null;
    this.save();
    return { reason, multiplier, payout, balance: this.balance, board: [...round.outcome.board] };
  }

  private offer(round: ServerRound): BonusOffer {
    return { roundId: round.id, stake: round.bet, shells: this.config.bonus.shells, source: round.source };
  }

  /** The demo draws in the browser, so it has no server seeds to show. */
  getFairness(): Promise<FairnessView | null> {
    return Promise.resolve(null);
  }

  setClientSeed(): Promise<FairnessView> {
    return Promise.reject(new EngineError('SERVER', 'The demo has no seeds to set.'));
  }

  getSession(): Promise<Session> {
    return this.wait().then(() => ({ balance: this.balance, currency: this.config.currency }));
  }

  startRound({ bet, autoCashout, requestId }: { bet: number; autoCashout: number | null; requestId: string }): Promise<StartRoundResult> {
    return this.once(requestId, () => {
      this.checkBet(bet, bet);
      if (autoCashout !== null && !(autoCashout >= this.config.autoCashout.min && autoCashout <= this.config.autoCashout.max))
        throw new EngineError('INVALID_BET', 'Auto cash-out is out of range.');
      this.balance = roundMoney(this.balance - bet);
      const outcome = generateRound(this.random, this.config, this.forced);
      const round: ServerRound = {
        id: this.newId(),
        bet,
        outcome,
        revealed: [],
        crabs: [],
        autoCashout,
        status: 'active',
        bonus: outcome.bonus,
        source: 'triggered',
      };
      this.rounds.set(round.id, round);
      this.activeRoundId = round.id;
      this.save();
      return { roundId: round.id, bet, balance: this.balance };
    });
  }

  reveal({ roundId, hole, requestId }: { roundId: string; hole: number; requestId: string }): Promise<RevealResult> {
    return this.once(requestId, (): RevealResult => {
      const round = this.round(roundId);
      if (round.status !== 'active') throw new EngineError('ROUND_NOT_ACTIVE', 'That round has ended.');
      if (!Number.isInteger(hole) || hole < 0 || hole >= this.config.board.holes) throw new EngineError('INVALID_HOLE', 'There is no such hole.');
      if (round.revealed.includes(hole)) throw new EngineError('HOLE_TAKEN', 'That hole is already dug up.');

      // A bonus round was decided at the bet: whichever hole is picked first, the King rises from it.
      if (round.bonus && round.revealed.length === 0) {
        round.status = 'bonus';
        return { outcome: 'bonus', hole, bonus: this.offer(round) };
      }

      round.revealed.push(hole);
      const crab = round.outcome.board[hole];
      if (crab === 'angry') {
        const multiplier = displayMultiplier(roundMultiplier(round.crabs, this.config));
        round.status = 'over';
        this.activeRoundId = null;
        return { outcome: 'angry', hole, multiplier, board: [...round.outcome.board] };
      }

      round.crabs.push(crab);
      const multiplier = displayMultiplier(roundMultiplier(round.crabs, this.config));
      const cleared = round.crabs.length >= maxSafeReveals(this.config) || round.revealed.length >= this.config.board.holes;
      const auto = round.autoCashout !== null && multiplier >= round.autoCashout;
      const settled = cleared ? this.settle(round, 'cleared') : auto ? this.settle(round, 'auto') : null;
      return {
        outcome: 'safe',
        hole,
        crab,
        factor: this.config.crabs[crab].factor,
        multiplier,
        revealed: round.crabs.length,
        payout: payoutFor(round.bet, multiplier, this.config.maxWin),
        settled,
      };
    });
  }

  cashOut({ roundId, requestId }: { roundId: string; requestId: string }): Promise<Settlement> {
    return this.once(requestId, () => {
      const round = this.round(roundId);
      if (round.status !== 'active') throw new EngineError('ROUND_NOT_ACTIVE', 'That round has ended.');
      if (round.crabs.length === 0) throw new EngineError('NOTHING_TO_CASH_OUT', 'Find a crab before cashing out.');
      return this.settle(round, 'cashout');
    });
  }

  buyBonus({ bet, requestId }: { bet: number; requestId: string }): Promise<BuyBonusResult> {
    return this.once(requestId, () => {
      const cost = roundMoney(bet * this.config.bonus.buyCostMultiplier);
      this.checkBet(bet, cost);
      // Like the real server: the price is one debit, and no debit may be more than the max bet.
      if (cost > this.config.bet.max) throw new EngineError('INVALID_BET', `Buy King Crab is for bets up to ${this.config.bet.max / this.config.bonus.buyCostMultiplier}.`);
      this.balance = roundMoney(this.balance - cost);
      const bonus = generateBonus(this.random, this.config);
      const round: ServerRound = {
        id: this.newId(),
        bet,
        outcome: { board: [], bonus },
        revealed: [],
        crabs: [],
        autoCashout: null,
        status: 'bonus',
        bonus,
        source: 'bought',
      };
      this.rounds.set(round.id, round);
      this.activeRoundId = round.id;
      this.save();
      return { bonus: this.offer(round), cost, balance: this.balance };
    });
  }

  openShell({ roundId, shell, requestId }: { roundId: string; shell: number; requestId: string }): Promise<ShellResult> {
    return this.once(requestId, () => {
      const round = this.round(roundId);
      if (round.status !== 'bonus' || !round.bonus) throw new EngineError('ROUND_NOT_ACTIVE', 'That bonus has ended.');
      if (!Number.isInteger(shell) || shell < 0 || shell >= this.config.bonus.shells) throw new EngineError('INVALID_HOLE', 'There is no such shell.');
      // The prize was drawn before the shells appeared; the pick only decides which shell shows it.
      const { prize, decoys } = round.bonus;
      const others = [...decoys];
      const shells: BonusPrize[] = Array.from({ length: this.config.bonus.shells }, (_, i) => (i === shell ? prize : others.shift()!));
      const amount = Math.min(roundMoney(round.bet * prize.multiplier), this.config.maxWin);
      this.balance = roundMoney(this.balance + amount);
      round.status = 'over';
      this.activeRoundId = null;
      this.save();
      return { roundId, shell, prize, amount, shells, balance: this.balance };
    });
  }
}
