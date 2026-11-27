import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import shellArt from '../../assets/crabs/shell.webp';
import openShellArt from '../../assets/crabs/shell-open.webp';
import { formatMoney } from '../../game/payoutCalculator';
import type { BonusPrize } from '../../game/types';
import { useCountUp } from '../../hooks/useCountUp';
import { useGame } from '../../hooks/useGame';
import { CrabCharacter } from '../CrabCharacter/CrabCharacter';

/**
 * The treasure shell: the artist's closed shell (public/shell.png, trimmed to 480 × 386). When it opens it
 * changes to the artist's open shell with its pearl (public/openshell.png, trimmed to 480 × 466): same width,
 * bottoms lined up, so the open lid stands 80 units taller. Both load with the shells, so the swap is instant.
 */
function TreasureShell({ open }: { open: boolean }) {
  return (
    <svg className="shell-art" viewBox="0 0 480 386" data-open={open} aria-hidden="true">
      <image className="shell-art__closed" href={shellArt} width="480" height="386" />
      <image className="shell-art__open" href={openShellArt} y="-80" width="480" height="466" />
    </svg>
  );
}

function ShellPrize({ prize, stake, mine }: { prize: BonusPrize; stake: number; mine: boolean }) {
  const { store } = useGame();
  return (
    <motion.div className="shell__prize" data-mine={mine} initial={{ y: 10, scale: 0.4, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14, delay: mine ? 0.15 : 0.5 }}>
      <span className="shell__prize-label">{prize.label}</span>
      <span className="shell__prize-mult">{prize.multiplier}×</span>
      <span className="shell__prize-amount">{formatMoney(stake * prize.multiplier, store.currency)}</span>
    </motion.div>
  );
}

export function BonusModal() {
  const { store, actions } = useGame();
  const round = store.round;
  const bonus = round?.bonus;
  const state = store.state;
  const visible = bonus && (state === 'BONUS_INTRO' || state === 'BONUS_ACTIVE' || state === 'BONUS_RESULT');
  const result = bonus?.result ?? null;
  const total = useCountUp(result?.amount ?? 0, 1400, Boolean(result));
  const collectRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (state === 'BONUS_RESULT') collectRef.current?.focus();
  }, [state]);

  return (
    <AnimatePresence>
      {visible && bonus && (
        <motion.div
          className="bonus"
          data-stage={state}
          data-testid="bonus"
          role="dialog"
          aria-modal="true"
          aria-label="King of the Beach bonus"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="bonus__sky" aria-hidden="true" />
          <motion.h2 className="bonus__title" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 12, delay: 0.3 }}>
            KING OF THE BEACH
          </motion.h2>
          <p className="bonus__subtitle">
            {bonus.offer.source === 'bought' ? 'You bought the King’s favour!' : 'The King Crab has risen!'} Prizes are multiples of your {formatMoney(bonus.offer.stake, store.currency)} bet.
          </p>

          <div className="bonus__stage">
            {state === 'BONUS_INTRO' && (
              <div className="bonus__runaways" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => (
                  <motion.span
                    key={i}
                    className="bonus__runaway"
                    initial={{ x: 0, y: 0, opacity: 1 }}
                    animate={{ x: (i % 2 ? 1 : -1) * (360 + i * 60), y: -20 + i * 10, opacity: 0 }}
                    transition={{ duration: 1.4, delay: 0.2 + i * 0.12, ease: 'easeIn' }}
                    style={{ left: `${30 + i * 12}%`, scaleX: i % 2 ? 1 : -1 }}
                  >
                    <CrabCharacter kind="baby" mood="scared" shadow={false} />
                  </motion.span>
                ))}
              </div>
            )}
            {state === 'BONUS_INTRO' && (
              <span className="bonus__claw-pit" aria-hidden="true">
                <motion.span
                  className="bonus__claw"
                  initial={{ y: '105%' }}
                  animate={{ y: ['105%', '0%', '0%', '105%'] }}
                  transition={{ duration: 2.2, times: [0, 0.4, 0.7, 1] }}
                />
              </span>
            )}
            <motion.div
              className="bonus__king"
              initial={{ y: 260, scale: 0.6 }}
              animate={{ y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 120, damping: 12, delay: 1.5 }}
            >
              <CrabCharacter kind="king" mood={state === 'BONUS_RESULT' ? 'dance' : state === 'BONUS_INTRO' ? 'attack' : 'idle'} />
            </motion.div>
          </div>

          <AnimatePresence>
            {state !== 'BONUS_INTRO' && (
              <motion.div className="bonus__shells" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}>
                {Array.from({ length: bonus.offer.shells }, (_, i) => {
                  const picked = bonus.picked === i;
                  const open = Boolean(result);
                  const prize = result?.shells[i];
                  return (
                    <motion.button
                      key={i}
                      type="button"
                      className="shell"
                      data-shell={i}
                      data-picked={picked}
                      data-open={open}
                      disabled={state !== 'BONUS_ACTIVE' || bonus.picked !== null}
                      onClick={() => actions.pickShell(i)}
                      aria-label={prize ? `Shell ${i + 1}: ${prize.label}, ${prize.multiplier}×` : `Treasure shell ${i + 1}`}
                      initial={{ y: 30, opacity: 0 }}
                      animate={picked && !open ? { x: [0, -6, 6, -6, 6, 0], y: 0, opacity: 1 } : { y: 0, opacity: 1, x: 0 }}
                      transition={picked && !open ? { duration: 0.4, repeat: Infinity } : { delay: i * 0.08 }}
                      whileHover={state === 'BONUS_ACTIVE' && bonus.picked === null ? { y: -10, scale: 1.06 } : undefined}
                    >
                      <TreasureShell open={open && (picked || Boolean(result))} />
                      {prize && <ShellPrize prize={prize} stake={bonus.offer.stake} mine={picked} />}
                    </motion.button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="bonus__footer">
            {state === 'BONUS_ACTIVE' && <p className="bonus__hint">{bonus.picked === null ? 'Pick a treasure shell!' : 'Opening…'}</p>}
            {state === 'BONUS_RESULT' && result && (
              <motion.div className="bonus__result" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
                <span className="bonus__result-label">{result.prize.label}!</span>
                <span className="bonus__result-amount" data-testid="bonus-amount">
                  {formatMoney(Math.round(total * 100) / 100, store.currency)}
                </span>
                <button ref={collectRef} type="button" className="overlay__button overlay__button--win" onClick={actions.collectBonus}>
                  COLLECT
                </button>
              </motion.div>
            )}
          </div>
          <p className="bonus__fine">The King’s prize was chosen by the game before the shells appeared. Your pick only decides which shell shows it.</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

