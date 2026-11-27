import { AnimatePresence, motion } from 'framer-motion';
import { formatMultiplier } from '../../game/multiplierCalculator';
import { useGame } from '../../hooks/useGame';
import { CrabCharacter } from '../CrabCharacter/CrabCharacter';

const TITLE = 'CRAB ATTACK!';

/** The crash: the Angry Crab lunges at the camera, then the round's result. */
export function CrashOverlay() {
  const { store, actions } = useGame();
  const crashing = store.state === 'CRASHING';
  const crashed = store.state === 'CRASHED';
  const crash = store.round?.crash;
  if (!crash || (!crashing && !crashed)) return null;

  return (
    <div className="overlay overlay--crash" data-testid="crash-overlay">
      <motion.div className="overlay__flash" initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.8 }} />
      <AnimatePresence>
        {crashing && (
          <motion.div
            key="lunge"
            className="overlay__lunge"
            initial={{ scale: 0.3, y: 140, opacity: 0 }}
            animate={{ scale: [0.3, 1.1, 2.3], y: [140, -10, 30], opacity: [0, 1, 1] }}
            exit={{ opacity: 0, scale: 2.6, transition: { duration: 0.35 } }}
            transition={{ duration: 1.1, times: [0, 0.45, 1], ease: 'easeIn' }}
          >
            <CrabCharacter kind="angry" mood="attack" shadow={false} />
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {crashed && (
          <motion.div
            key="card"
            className="overlay__card overlay__card--crash"
            initial={{ scale: 0.5, rotate: -6, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 14 }}
          >
            <h2 className="crash-title" aria-label={TITLE}>
              {TITLE.split(' ').map((word, w, words) => (
                <span key={w} className="crash-title__word" aria-hidden="true">
                  {word.split('').map((ch, i) => (
                    <span key={i} className="crash-title__ch" style={{ ['--i' as string]: words.slice(0, w).join('').length + i }}>
                      {ch}
                    </span>
                  ))}
                </span>
              ))}
            </h2>
            <p className="overlay__line overlay__line--loud">THE CRAB STOLE YOUR TREASURE!</p>
            <p className="overlay__line">
              Your multiplier: <strong data-testid="crash-multiplier">{formatMultiplier(crash.multiplier)}</strong>
            </p>
            <p className="overlay__line overlay__line--soft">Better luck next tide!</p>
            <button type="button" className="overlay__button" onClick={actions.newRound} data-testid="play-again">
              PLAY AGAIN
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
