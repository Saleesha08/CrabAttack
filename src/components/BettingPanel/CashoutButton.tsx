import { motion } from 'framer-motion';
import { canCashOut } from '../../game/gameState';
import { formatMultiplier } from '../../game/multiplierCalculator';
import { formatMoney } from '../../game/payoutCalculator';
import { useGame } from '../../hooks/useGame';

/** Glows harder as the multiplier climbs; only works once a crab has been found. */
export function CashoutButton() {
  const { store, actions } = useGame();
  const round = store.round;
  const ready = canCashOut(store);
  const glow = Math.min(1, Math.log(round?.multiplier ?? 1) / Math.log(10));
  const label = store.state === 'CASHING_OUT' ? 'Cashing out…' : ready ? 'CASH OUT' : store.state === 'REVEALING' ? 'Digging…' : 'CASH OUT';
  const sub =
    round && round.revealed > 0
      ? `${formatMoney(round.payout, store.currency)} · ${formatMultiplier(round.multiplier)}`
      : 'Find a crab first';

  return (
    <motion.button
      type="button"
      className="primary-button primary-button--cashout"
      data-testid="cashout"
      data-ready={ready}
      style={{ ['--glow' as string]: glow }}
      disabled={!ready}
      onClick={actions.cashOut}
      whileTap={ready ? { scale: 0.95 } : undefined}
    >
      <span className="primary-button__label">{label}</span>
      <span className="primary-button__sub">{sub}</span>
    </motion.button>
  );
}
