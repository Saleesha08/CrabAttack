import { AnimatePresence, motion } from 'framer-motion';
import { GAME_CONFIG } from '../../game/gameConfig';
import type { GameStore } from '../../game/gameState';
import { formatMultiplier } from '../../game/multiplierCalculator';
import { useGame } from '../../hooks/useGame';

/** What the round is doing, in a few words. */
export function statusText(store: GameStore): { text: string; tone: 'calm' | 'live' | 'win' | 'danger' | 'bonus' } {
  const round = store.round;
  switch (store.state) {
    case 'IDLE':
      return { text: 'Waking up the beach…', tone: 'calm' };
    case 'BETTING':
      return { text: 'Place your bet to start digging', tone: 'calm' };
    case 'ROUND_STARTING':
      return { text: 'The crabs are hiding…', tone: 'live' };
    case 'ACTIVE':
      return round && round.revealed > 0
        ? { text: 'Cash out, or dig again!', tone: 'live' }
        : { text: 'Pick a sand hole!', tone: 'live' };
    case 'REVEALING':
      return { text: 'Digging…', tone: 'live' };
    case 'CASHING_OUT':
      return { text: round?.settlement ? 'Treasure secured!' : 'Cashing out…', tone: 'win' };
    case 'CRASHING':
    case 'CRASHED':
      return { text: 'CRAB ATTACK!', tone: 'danger' };
    case 'BONUS_INTRO':
    case 'BONUS_ACTIVE':
    case 'BONUS_RESULT':
      return { text: 'KING OF THE BEACH', tone: 'bonus' };
    case 'ROUND_COMPLETE':
      return { text: 'Round complete', tone: 'win' };
  }
}

export function MultiplierDisplay() {
  const { store } = useGame();
  const round = store.round;
  const multiplier = round?.multiplier ?? 1;
  const crashed = store.state === 'CRASHING' || store.state === 'CRASHED';
  const level = multiplier >= 10 ? 3 : multiplier >= 5 ? 2 : multiplier >= 2 ? 1 : 0;
  const milestone = round && round.milestone >= 0 ? GAME_CONFIG.milestones[round.milestone] : null;
  const status = statusText(store);

  return (
    <div className="multiplier" data-level={level} data-crashed={crashed}>
      <div className="multiplier__ring" aria-hidden="true">
        {Array.from({ length: 2 + level * 2 }, (_, i) => (
          <span key={i} className="multiplier__coin" style={{ ['--i' as string]: i, ['--n' as string]: 2 + level * 2 }} />
        ))}
      </div>
      <motion.div
        key={`${round?.id ?? 'idle'}-${multiplier}`}
        className="multiplier__value"
        data-testid="multiplier"
        initial={{ scale: round && round.revealed > 0 ? 1.45 : 1, y: round && round.revealed > 0 ? -8 : 0 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 14 }}
        aria-live="polite"
      >
        {formatMultiplier(multiplier)}
      </motion.div>
      <div className="multiplier__status" data-tone={status.tone} data-testid="status">
        {status.text}
      </div>
      <AnimatePresence>
        {milestone && !crashed && (
          <motion.div
            key={milestone.at}
            className="multiplier__milestone"
            initial={{ scale: 0, rotate: -12 }}
            animate={{ scale: 1, rotate: -4 }}
            exit={{ scale: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 12 }}
          >
            {milestone.label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
