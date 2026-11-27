import { motion } from 'framer-motion';
import { formatMultiplier } from '../../game/multiplierCalculator';
import { formatMoney } from '../../game/payoutCalculator';
import { useCountUp } from '../../hooks/useCountUp';
import { useGame } from '../../hooks/useGame';
import { useSettings } from '../../settings/settings';
import { CrabCharacter } from '../CrabCharacter/CrabCharacter';

/** The cash-out celebration: winning multiplier, total won, and crabs dancing. */
export function WinOverlay() {
  const { store, actions } = useGame();
  const settings = useSettings();
  const round = store.round;
  const settlement = round?.settlement;
  const bonusResult = round?.bonus?.result;
  const showing = (store.state === 'CASHING_OUT' && settlement) || (store.state === 'ROUND_COMPLETE' && (settlement || bonusResult));
  const amount = settlement?.payout ?? bonusResult?.amount ?? 0;
  const counted = useCountUp(amount, 1300, Boolean(showing) && !settings.reducedMotion);
  if (!showing || !round) return null;

  const multiplier = settlement?.multiplier ?? bonusResult?.prize.multiplier ?? 1;
  const title = bonusResult ? 'KING’S TREASURE!' : settlement?.reason === 'cleared' ? 'BEACH CLEARED!' : settlement?.reason === 'auto' ? 'AUTO CASH OUT!' : 'TREASURE SECURED!';

  return (
    <div className="overlay overlay--win" data-testid="win-overlay">
      <motion.div
        className="overlay__card overlay__card--win"
        initial={{ scale: 0.4, y: 40, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 15 }}
      >
        <div className="overlay__dancers" aria-hidden="true">
          <CrabCharacter kind="pirate" mood="dance" shadow={false} phase={0.2} />
          <CrabCharacter kind="golden" mood="dance" shadow={false} phase={0.5} />
          <CrabCharacter kind="lucky" mood="dance" shadow={false} phase={0.8} />
        </div>
        <h2 className="win-title">{title}</h2>
        <p className="overlay__line">
          {bonusResult ? bonusResult.prize.label : 'Winning multiplier'}: <strong>{formatMultiplier(multiplier)}</strong>
        </p>
        <p className="win-amount" data-testid="win-amount">
          {formatMoney(Math.round(counted * 100) / 100, store.currency)}
        </p>
        {store.state === 'ROUND_COMPLETE' && (
          <button type="button" className="overlay__button overlay__button--win" onClick={actions.newRound} data-testid="play-again">
            PLAY AGAIN
          </button>
        )}
      </motion.div>
    </div>
  );
}
