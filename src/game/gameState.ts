import { GAME_CONFIG } from './gameConfig';
import { roundMoney } from './payoutCalculator';
import type { BonusOffer, CrabKind, GameState, HistoryEntry, RevealResult, Session, Settlement, ShellResult, StartRoundResult, BuyBonusResult } from './types';

export interface HoleView {
  status: 'hidden' | 'digging' | 'safe' | 'angry' | 'king';
  crab: CrabKind | null;
  /** After the round: what was under a hole nobody dug, shown faintly. */
  ghost: CrabKind | null;
  /** The multiplier this crab took the round to. */
  multiplierAfter: number | null;
  factor: number | null;
}

export interface RoundView {
  id: string;
  bet: number;
  source: 'bet' | 'buy';
  holes: HoleView[];
  revealed: number;
  multiplier: number;
  /** Bet × multiplier: what cashing out now pays. */
  payout: number;
  /** The hole being dug right now. */
  activeHole: number | null;
  /** What the engine said about the hole being dug, applied once its animation has played. */
  pendingReveal: RevealResult | null;
  settlement: Settlement | null;
  crash: { hole: number; multiplier: number } | null;
  bonus: { offer: BonusOffer; picked: number | null; result: ShellResult | null } | null;
  /** Index into GAME_CONFIG.milestones of the highest one reached, −1 for none. */
  milestone: number;
}

export type Pending = 'session' | 'bet' | 'reveal' | 'cashout' | 'buy' | 'shell';

export interface GameStore {
  state: GameState;
  balance: number;
  currency: string;
  bet: number;
  autoCashout: { enabled: boolean; target: number };
  round: RoundView | null;
  /** A request to the engine is in flight: nothing else may be sent. */
  pending: Pending | null;
  history: HistoryEntry[];
  error: string | null;
}

export type GameAction =
  | { type: 'SESSION_LOADED'; session: Session }
  | { type: 'SESSION_FAILED'; message: string }
  | { type: 'SET_BET'; bet: number }
  | { type: 'SET_AUTO'; enabled?: boolean; target?: number }
  | { type: 'BET_REQUESTED' }
  | { type: 'ROUND_STARTED'; result: StartRoundResult }
  | { type: 'ROUND_READY' }
  | { type: 'BET_FAILED'; message: string }
  | { type: 'REVEAL_REQUESTED'; hole: number }
  | { type: 'REVEAL_RESULT'; result: RevealResult }
  | { type: 'REVEAL_SETTLED' }
  | { type: 'REVEAL_FAILED'; message: string }
  | { type: 'CASHOUT_REQUESTED' }
  | { type: 'CASHOUT_DONE'; settlement: Settlement }
  | { type: 'CASHOUT_FAILED'; message: string }
  | { type: 'CASHOUT_SHOWN' }
  | { type: 'CRASH_SHOWN' }
  | { type: 'BUY_REQUESTED' }
  | { type: 'BUY_DONE'; result: BuyBonusResult }
  | { type: 'BUY_FAILED'; message: string }
  | { type: 'BONUS_READY' }
  | { type: 'SHELL_REQUESTED'; shell: number }
  | { type: 'SHELL_OPENED'; result: ShellResult }
  | { type: 'SHELL_FAILED'; message: string }
  | { type: 'BONUS_DONE' }
  | { type: 'NEW_ROUND' }
  | { type: 'LOAD_HISTORY'; history: HistoryEntry[] }
  | { type: 'DISMISS_ERROR' };

export const initialStore: GameStore = {
  state: 'IDLE',
  balance: 0,
  currency: GAME_CONFIG.currency,
  bet: GAME_CONFIG.bet.default,
  autoCashout: { enabled: GAME_CONFIG.autoCashout.enabled, target: GAME_CONFIG.autoCashout.target },
  round: null,
  pending: null,
  history: [],
  error: null,
};

const BETWEEN_ROUNDS: readonly GameState[] = ['BETTING', 'CRASHED', 'ROUND_COMPLETE'];

/** The bet and auto cash-out can only change between rounds. */
export function canEditBet(store: GameStore): boolean {
  return BETWEEN_ROUNDS.includes(store.state) && store.pending === null;
}

export function canBet(store: GameStore): boolean {
  return canEditBet(store) && betIsValid(store.bet) && store.balance >= store.bet;
}

export function buyCost(bet: number): number {
  return roundMoney(bet * GAME_CONFIG.bonus.buyCostMultiplier);
}

/** The biggest bet BUY KING CRAB takes: its price is one debit, which may not be more than the max bet. */
export function maxBuyBet(): number {
  return Math.floor((GAME_CONFIG.bet.max / GAME_CONFIG.bonus.buyCostMultiplier) * 100 + 1e-6) / 100;
}

export function canBuyBonus(store: GameStore): boolean {
  return canEditBet(store) && betIsValid(store.bet) && store.bet <= maxBuyBet() && store.balance >= buyCost(store.bet);
}

export function canCashOut(store: GameStore): boolean {
  return store.state === 'ACTIVE' && store.pending === null && (store.round?.revealed ?? 0) > 0;
}

export function canPick(store: GameStore, hole: number): boolean {
  return store.state === 'ACTIVE' && store.pending === null && store.round?.holes[hole]?.status === 'hidden';
}

export function betIsValid(bet: number): boolean {
  const { min, max } = GAME_CONFIG.bet;
  return Number.isFinite(bet) && bet >= min && bet <= max && roundMoney(bet) === bet;
}

export function clampBet(bet: number): number {
  const { min, max } = GAME_CONFIG.bet;
  return Math.min(max, Math.max(min, roundMoney(bet)));
}

function freshHoles(): HoleView[] {
  return Array.from({ length: GAME_CONFIG.board.holes }, () => ({ status: 'hidden', crab: null, ghost: null, multiplierAfter: null, factor: null }));
}

function newRound(id: string, bet: number, source: RoundView['source']): RoundView {
  return {
    id,
    bet,
    source,
    holes: freshHoles(),
    revealed: 0,
    multiplier: 1,
    payout: bet,
    activeHole: null,
    pendingReveal: null,
    settlement: null,
    crash: null,
    bonus: null,
    milestone: -1,
  };
}

function milestoneFor(multiplier: number): number {
  return GAME_CONFIG.milestones.reduce((reached, m, i) => (multiplier >= m.at ? i : reached), -1);
}

/** Fills in what every undug hole held, faintly, once the round is over. */
function withGhosts(holes: HoleView[], board: CrabKind[]): HoleView[] {
  return holes.map((hole, i) => (hole.status === 'hidden' && board[i] ? { ...hole, ghost: board[i] } : hole));
}

function addHistory(history: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [entry, ...history].slice(0, GAME_CONFIG.history.size);
}

export function gameReducer(store: GameStore, action: GameAction): GameStore {
  const round = store.round;
  switch (action.type) {
    case 'SESSION_LOADED':
      return {
        ...store,
        balance: action.session.balance,
        currency: action.session.currency,
        // The server's limits may not include the default bet.
        bet: clampBet(store.bet),
        state: store.state === 'IDLE' ? 'BETTING' : store.state,
        pending: store.pending === 'session' ? null : store.pending,
      };
    case 'SESSION_FAILED':
      return { ...store, pending: null, error: action.message };

    case 'SET_BET':
      return canEditBet(store) ? { ...store, bet: clampBet(action.bet) } : store;
    case 'SET_AUTO': {
      if (!canEditBet(store)) return store;
      const { min, max } = GAME_CONFIG.autoCashout;
      const target = action.target === undefined ? store.autoCashout.target : Math.min(max, Math.max(min, Math.round(action.target * 100) / 100));
      return { ...store, autoCashout: { enabled: action.enabled ?? store.autoCashout.enabled, target } };
    }

    case 'BET_REQUESTED':
      if (!canBet(store)) return store;
      return { ...store, state: 'ROUND_STARTING', pending: 'bet', error: null, round: null };
    case 'ROUND_STARTED':
      if (store.state !== 'ROUND_STARTING') return store;
      return { ...store, balance: action.result.balance, pending: null, round: newRound(action.result.roundId, action.result.bet, 'bet') };
    case 'ROUND_READY':
      return store.state === 'ROUND_STARTING' && round ? { ...store, state: 'ACTIVE' } : store;
    case 'BET_FAILED':
      return { ...store, state: 'BETTING', pending: null, round: null, error: action.message };

    case 'REVEAL_REQUESTED': {
      if (!round || !canPick(store, action.hole)) return store;
      const holes = round.holes.map((h, i) => (i === action.hole ? { ...h, status: 'digging' as const } : h));
      return { ...store, state: 'REVEALING', pending: 'reveal', error: null, round: { ...round, holes, activeHole: action.hole } };
    }
    case 'REVEAL_RESULT': {
      if (store.state !== 'REVEALING' || !round) return store;
      // The result waits in pendingReveal while the sand flies; REVEAL_SETTLED applies it.
      return { ...store, pending: null, round: { ...round, pendingReveal: action.result } };
    }
    case 'REVEAL_SETTLED': {
      const result = round?.pendingReveal;
      if (store.state !== 'REVEALING' || !round || !result) return store;
      const base = { ...round, pendingReveal: null, activeHole: null };
      if (result.outcome === 'safe') {
        const holes = round.holes.map((h, i) =>
          i === result.hole ? { ...h, status: 'safe' as const, crab: result.crab, multiplierAfter: result.multiplier, factor: result.factor } : h,
        );
        const next: RoundView = {
          ...base,
          holes,
          revealed: result.revealed,
          multiplier: result.multiplier,
          payout: result.payout,
          milestone: Math.max(round.milestone, milestoneFor(result.multiplier)),
        };
        if (!result.settled) return { ...store, state: 'ACTIVE', round: next };
        // Auto cash-out, or every safe crab found: the engine has already paid.
        return settle({ ...store, round: next }, result.settled);
      }
      if (result.outcome === 'angry') {
        const holes = withGhosts(
          round.holes.map((h, i) => (i === result.hole ? { ...h, status: 'angry' as const, crab: 'angry' as const } : h)),
          result.board,
        );
        return {
          ...store,
          state: 'CRASHING',
          round: { ...base, holes, crash: { hole: result.hole, multiplier: result.multiplier } },
          history: addHistory(store.history, { id: round.id, kind: 'crash', multiplier: result.multiplier, bet: round.bet, payout: 0 }),
        };
      }
      const holes = round.holes.map((h, i) => (i === result.hole ? { ...h, status: 'king' as const } : h));
      return { ...store, state: 'BONUS_INTRO', round: { ...base, holes, bonus: { offer: result.bonus, picked: null, result: null } } };
    }
    case 'REVEAL_FAILED': {
      if (!round) return store;
      const holes = round.holes.map((h) => (h.status === 'digging' ? { ...h, status: 'hidden' as const } : h));
      return { ...store, state: 'ACTIVE', pending: null, error: action.message, round: { ...round, holes, activeHole: null, pendingReveal: null } };
    }

    case 'CASHOUT_REQUESTED':
      return canCashOut(store) ? { ...store, state: 'CASHING_OUT', pending: 'cashout', error: null } : store;
    case 'CASHOUT_DONE':
      if (store.state !== 'CASHING_OUT' || !round) return store;
      return settle({ ...store, pending: null }, action.settlement);
    case 'CASHOUT_FAILED':
      return { ...store, state: 'ACTIVE', pending: null, error: action.message };
    case 'CASHOUT_SHOWN':
      return store.state === 'CASHING_OUT' && round?.settlement ? { ...store, state: 'ROUND_COMPLETE' } : store;

    case 'CRASH_SHOWN':
      return store.state === 'CRASHING' ? { ...store, state: 'CRASHED' } : store;

    case 'BUY_REQUESTED':
      return canBuyBonus(store) ? { ...store, pending: 'buy', error: null } : store;
    case 'BUY_DONE': {
      if (store.pending !== 'buy') return store;
      const bought = newRound(action.result.bonus.roundId, action.result.bonus.stake, 'buy');
      return {
        ...store,
        state: 'BONUS_INTRO',
        pending: null,
        balance: action.result.balance,
        round: { ...bought, bonus: { offer: action.result.bonus, picked: null, result: null } },
      };
    }
    case 'BUY_FAILED':
      return { ...store, pending: null, error: action.message };

    case 'BONUS_READY':
      return store.state === 'BONUS_INTRO' ? { ...store, state: 'BONUS_ACTIVE' } : store;
    case 'SHELL_REQUESTED': {
      const bonus = round?.bonus;
      if (store.state !== 'BONUS_ACTIVE' || !round || !bonus || bonus.picked !== null || store.pending) return store;
      return { ...store, pending: 'shell', error: null, round: { ...round, bonus: { ...bonus, picked: action.shell } } };
    }
    case 'SHELL_OPENED': {
      const bonus = round?.bonus;
      if (store.state !== 'BONUS_ACTIVE' || !round || !bonus) return store;
      const { result } = action;
      return {
        ...store,
        state: 'BONUS_RESULT',
        pending: null,
        balance: result.balance,
        round: { ...round, bonus: { ...bonus, result } },
        history: addHistory(store.history, { id: round.id, kind: 'bonus', multiplier: result.prize.multiplier, bet: round.bet, payout: result.amount }),
      };
    }
    case 'SHELL_FAILED': {
      const bonus = round?.bonus;
      if (!round || !bonus) return store;
      return { ...store, pending: null, error: action.message, round: { ...round, bonus: { ...bonus, picked: null } } };
    }
    case 'BONUS_DONE':
      return store.state === 'BONUS_RESULT' ? { ...store, state: 'ROUND_COMPLETE' } : store;

    case 'NEW_ROUND':
      return BETWEEN_ROUNDS.includes(store.state) && store.pending === null ? { ...store, state: 'BETTING', round: null } : store;

    case 'LOAD_HISTORY':
      return { ...store, history: action.history.slice(0, GAME_CONFIG.history.size) };
    case 'DISMISS_ERROR':
      return { ...store, error: null };
  }
}

function settle(store: GameStore, settlement: Settlement): GameStore {
  const round = store.round!;
  return {
    ...store,
    state: 'CASHING_OUT',
    balance: settlement.balance,
    round: { ...round, settlement, multiplier: settlement.multiplier, payout: settlement.payout, holes: withGhosts(round.holes, settlement.board) },
    history: addHistory(store.history, { id: round.id, kind: 'win', multiplier: settlement.multiplier, bet: round.bet, payout: settlement.payout }),
  };
}
