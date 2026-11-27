import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { toEngineError, newRequestId, type GameEngine } from '../game/gameEngine';
import { canBet, canBuyBonus, canCashOut, canPick, gameReducer, initialStore, type GameAction, type GameStore } from '../game/gameState';
import type { FairnessView, HistoryEntry } from '../game/types';
import { timing } from '../settings/settings';
import { localStore } from '../services/safeStorage';

export interface GameActions {
  setBet: (bet: number) => void;
  setAutoCashout: (change: { enabled?: boolean; target?: number }) => void;
  placeBet: () => void;
  pickHole: (hole: number) => void;
  cashOut: () => void;
  buyBonus: () => void;
  pickShell: (shell: number) => void;
  /** Skips the rest of the bonus result. */
  collectBonus: () => void;
  newRound: () => void;
  dismissError: () => void;
  /** Reads the balance again (after the demo wallet is reset). */
  reloadSession: () => void;
  /** Provably fair: the next round's seed hash and the finished rounds' seeds; null in the demo. */
  loadFairness: () => Promise<FairnessView | null>;
  /** Sets the client seed for the next rounds. */
  setClientSeed: (clientSeed: string) => Promise<FairnessView>;
}

interface GameContextValue {
  store: GameStore;
  actions: GameActions;
}

const GameContext = createContext<GameContextValue | null>(null);
const HISTORY_KEY = 'crab-attack:history';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * The game controller: sends player actions to the engine, then walks the state machine through the
 * animations (dig, crash, cash-out, bonus) in order. Components only read the store and call actions.
 */
export function GameProvider({ engine, children }: { engine: GameEngine; children: ReactNode }) {
  const [store, dispatchRaw] = useReducer(gameReducer, initialStore);
  const storeRef = useRef(store);
  storeRef.current = store;
  const alive = useRef(true);

  // Keeps storeRef in step immediately, so a second click in the same frame sees the first one's effect.
  const dispatch = useCallback((action: GameAction) => {
    storeRef.current = gameReducer(storeRef.current, action);
    dispatchRaw(action);
  }, []);

  useEffect(() => {
    alive.current = true;
    try {
      const saved = JSON.parse(localStore.getItem(HISTORY_KEY) ?? '[]') as HistoryEntry[];
      if (Array.isArray(saved)) dispatch({ type: 'LOAD_HISTORY', history: saved });
    } catch {
      // No history yet.
    }
    engine.getSession().then(
      (session) => alive.current && dispatch({ type: 'SESSION_LOADED', session }),
      (e) => alive.current && dispatch({ type: 'SESSION_FAILED', message: toEngineError(e).message }),
    );
    return () => {
      alive.current = false;
    };
  }, [engine, dispatch]);

  useEffect(() => {
    try {
      localStore.setItem(HISTORY_KEY, JSON.stringify(store.history));
    } catch {
      // Private mode.
    }
  }, [store.history]);

  const after = useCallback(async (ms: number, action: GameAction) => {
    await sleep(ms);
    if (alive.current) dispatch(action);
  }, [dispatch]);

  const actions = useMemo<GameActions>(() => {
    const placeBet = async () => {
      const s = storeRef.current;
      if (!canBet(s)) return;
      dispatch({ type: 'BET_REQUESTED' });
      try {
        const result = await engine.startRound({
          bet: s.bet,
          autoCashout: s.autoCashout.enabled ? s.autoCashout.target : null,
          requestId: newRequestId(),
        });
        dispatch({ type: 'ROUND_STARTED', result });
        await after(timing('roundStart'), { type: 'ROUND_READY' });
      } catch (e) {
        dispatch({ type: 'BET_FAILED', message: toEngineError(e).message });
      }
    };

    const pickHole = async (hole: number) => {
      const s = storeRef.current;
      if (!s.round || !canPick(s, hole)) return;
      dispatch({ type: 'REVEAL_REQUESTED', hole });
      const started = performance.now();
      try {
        const result = await engine.reveal({ roundId: s.round.id, hole, requestId: newRequestId() });
        dispatch({ type: 'REVEAL_RESULT', result });
        // The Angry Crab and the King take longer to climb out.
        const dig = timing('reveal') * (result.outcome === 'safe' ? 1 : 1.6);
        await sleep(Math.max(0, dig - (performance.now() - started)));
        if (!alive.current) return;
        dispatch({ type: 'REVEAL_SETTLED' });
        if (result.outcome === 'angry') await after(timing('crash'), { type: 'CRASH_SHOWN' });
        else if (result.outcome === 'bonus') await after(timing('bonusIntro'), { type: 'BONUS_READY' });
        else if (result.settled) await after(timing('cashout'), { type: 'CASHOUT_SHOWN' });
      } catch (e) {
        dispatch({ type: 'REVEAL_FAILED', message: toEngineError(e).message });
      }
    };

    const cashOut = async () => {
      const s = storeRef.current;
      if (!s.round || !canCashOut(s)) return;
      dispatch({ type: 'CASHOUT_REQUESTED' });
      try {
        const settlement = await engine.cashOut({ roundId: s.round.id, requestId: newRequestId() });
        dispatch({ type: 'CASHOUT_DONE', settlement });
        await after(timing('cashout'), { type: 'CASHOUT_SHOWN' });
      } catch (e) {
        dispatch({ type: 'CASHOUT_FAILED', message: toEngineError(e).message });
      }
    };

    const buyBonus = async () => {
      const s = storeRef.current;
      if (!canBuyBonus(s)) return;
      dispatch({ type: 'BUY_REQUESTED' });
      try {
        const result = await engine.buyBonus({ bet: s.bet, requestId: newRequestId() });
        dispatch({ type: 'BUY_DONE', result });
        await after(timing('bonusIntro'), { type: 'BONUS_READY' });
      } catch (e) {
        dispatch({ type: 'BUY_FAILED', message: toEngineError(e).message });
      }
    };

    const pickShell = async (shell: number) => {
      const s = storeRef.current;
      const roundId = s.round?.id;
      if (!roundId || s.state !== 'BONUS_ACTIVE' || s.round?.bonus?.picked !== null || s.pending) return;
      dispatch({ type: 'SHELL_REQUESTED', shell });
      const started = performance.now();
      try {
        const result = await engine.openShell({ roundId, shell, requestId: newRequestId() });
        // The picked shell shakes before it opens, however fast the answer came.
        await sleep(Math.max(0, timing('shellOpen') - (performance.now() - started)));
        if (!alive.current) return;
        dispatch({ type: 'SHELL_OPENED', result });
        await after(timing('bonusResult'), { type: 'BONUS_DONE' });
      } catch (e) {
        dispatch({ type: 'SHELL_FAILED', message: toEngineError(e).message });
      }
    };

    return {
      setBet: (bet) => dispatch({ type: 'SET_BET', bet }),
      setAutoCashout: (change) => dispatch({ type: 'SET_AUTO', ...change }),
      placeBet: () => void placeBet(),
      pickHole: (hole) => void pickHole(hole),
      cashOut: () => void cashOut(),
      buyBonus: () => void buyBonus(),
      pickShell: (shell) => void pickShell(shell),
      collectBonus: () => dispatch({ type: 'BONUS_DONE' }),
      newRound: () => dispatch({ type: 'NEW_ROUND' }),
      dismissError: () => dispatch({ type: 'DISMISS_ERROR' }),
      loadFairness: () => engine.getFairness(),
      setClientSeed: async (clientSeed) => {
        try {
          return await engine.setClientSeed(clientSeed);
        } catch (e) {
          throw toEngineError(e);
        }
      },
      reloadSession: () => {
        engine.getSession().then(
          (session) => alive.current && dispatch({ type: 'SESSION_LOADED', session }),
          (e) => alive.current && dispatch({ type: 'SESSION_FAILED', message: toEngineError(e).message }),
        );
      },
    };
  }, [engine, dispatch, after]);

  const value = useMemo(() => ({ store, actions }), [store, actions]);
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame must be used inside <GameProvider>.');
  return value;
}
