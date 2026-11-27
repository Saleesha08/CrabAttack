import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { GAME_CONFIG } from '../../game/gameConfig';
import { canPick, type HoleView } from '../../game/gameState';
import { useGame } from '../../hooks/useGame';
import { useSettings } from '../../settings/settings';
import { CrabCharacter } from '../CrabCharacter/CrabCharacter';
import { CrabHole, type AmbientEffect } from '../CrabHole/CrabHole';

const IDLE_HOLES: HoleView[] = Array.from({ length: GAME_CONFIG.board.holes }, () => ({
  status: 'hidden',
  crab: null,
  ghost: null,
  multiplierAfter: null,
  factor: null,
}));

const EFFECTS: AmbientEffect[] = ['shake', 'bubbles', 'claws', 'eyes', 'shadow', 'bubbles'];

/** 0 (calm) to 1 (chaos): the beach gets busier as the multiplier climbs. Cosmetic only. */
function useActivity(): { activity: number; frozen: boolean } {
  const { store } = useGame();
  const m = store.round?.multiplier ?? 1;
  const live = ['ROUND_STARTING', 'ACTIVE', 'REVEALING'].includes(store.state);
  const frozen = ['CASHING_OUT', 'CRASHING', 'CRASHED', 'ROUND_COMPLETE'].includes(store.state) || store.state.startsWith('BONUS');
  const activity = frozen ? 0 : live ? Math.min(1, 0.35 + Math.log(m) / Math.log(12)) : 0.18;
  return { activity, frozen };
}

/** A little crab that dashes along the front of the board now and then. */
function Scuttler({ activity }: { activity: number }) {
  const [run, setRun] = useState<{ id: number; fromLeft: boolean } | null>(null);
  useEffect(() => {
    if (activity <= 0) return;
    const timer = setInterval(() => setRun({ id: Date.now(), fromLeft: Math.random() < 0.5 }), 9000 - activity * 5000);
    return () => clearInterval(timer);
  }, [activity]);
  return (
    <AnimatePresence>
      {run && (
        <motion.span
          key={run.id}
          className="board__scuttler"
          initial={{ left: run.fromLeft ? '-12%' : '104%' }}
          animate={{ left: run.fromLeft ? '104%' : '-12%' }}
          transition={{ duration: 2.4, ease: 'linear' }}
          onAnimationComplete={() => setRun(null)}
          style={{ scaleX: run.fromLeft ? 1 : -1 }}
        >
          <CrabCharacter kind="baby" mood="dance" shadow />
        </motion.span>
      )}
    </AnimatePresence>
  );
}

/** At high multipliers a pirate crab sneaks in from the edge and makes off with a coin. */
function CoinThief({ activity }: { activity: number }) {
  const [heist, setHeist] = useState<number | null>(null);
  useEffect(() => {
    if (activity < 0.5) return;
    const timer = setInterval(() => setHeist(Date.now()), 13000 - activity * 6000);
    return () => clearInterval(timer);
  }, [activity]);
  return (
    <AnimatePresence>
      {heist && (
        <motion.span
          key={heist}
          className="board__thief"
          initial={{ right: '-22%', opacity: 1 }}
          animate={{ right: ['-22%', '-4%', '-4%', '-30%'] }}
          transition={{ duration: 3.2, times: [0, 0.35, 0.55, 1], ease: 'easeInOut' }}
          onAnimationComplete={() => setHeist(null)}
        >
          <span className="board__thief-coin" />
          <CrabCharacter kind="pirate" mood="dance" shadow />
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export function GameBoard() {
  const { store, actions } = useGame();
  const settings = useSettings();
  const { activity, frozen } = useActivity();
  const round = store.round;
  const holes = round?.holes ?? IDLE_HOLES;
  const [ambient, setAmbient] = useState<(AmbientEffect | null)[]>(() => IDLE_HOLES.map(() => null));
  const dancing = (round?.milestone ?? -1) >= 0;
  const pending = round?.pendingReveal?.outcome ?? null;

  // Every so often a hole twitches. Faster as the multiplier climbs.
  useEffect(() => {
    if (frozen || activity <= 0 || settings.reducedMotion) {
      setAmbient(IDLE_HOLES.map(() => null));
      return;
    }
    const timer = setInterval(() => {
      const hole = Math.floor(Math.random() * GAME_CONFIG.board.holes);
      const effect = EFFECTS[Math.floor(Math.random() * EFFECTS.length)];
      setAmbient((current) => current.map((e, i) => (i === hole ? effect : e)));
      setTimeout(() => setAmbient((current) => current.map((e, i) => (i === hole && e === effect ? null : e))), 1100);
    }, 1500 - activity * 1050);
    return () => clearInterval(timer);
  }, [activity, frozen, settings.reducedMotion]);

  const onPick = useCallback((hole: number) => actions.pickHole(hole), [actions]);
  const roundKey = round?.id ?? 'idle';
  const delays = useMemo(() => holes.map((_, i) => (round ? i * 0.05 : 0)), [holes, round]);

  return (
    <div className="board" data-state={store.state} data-frozen={frozen}>
      <div className="board__sand" aria-hidden="true">
        <span className="board__rope" />
        <span className="board__shell board__shell--a" />
        <span className="board__shell board__shell--b" />
        <span className="board__star" />
      </div>
      {!settings.reducedMotion && <Scuttler activity={activity} />}
      {!settings.reducedMotion && <CoinThief activity={activity} />}
      <div className="board__grid" key={roundKey} role="group" aria-label="Sand holes">
        {holes.map((hole, i) => (
          <CrabHole
            key={i}
            index={i}
            hole={hole}
            pendingOutcome={round?.activeHole === i ? pending : null}
            pickable={canPick(store, i)}
            ambient={ambient[i]}
            dancing={dancing}
            frozen={frozen}
            appearDelay={delays[i]}
            onPick={onPick}
          />
        ))}
      </div>
    </div>
  );
}
