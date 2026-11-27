import { motion } from 'framer-motion';
import { baseMultiplier, displayMultiplier, formatMultiplier, maxSafeReveals } from '../../game/multiplierCalculator';
import { formatMoney, payoutFor } from '../../game/payoutCalculator';
import { useGame } from '../../hooks/useGame';
import type { GameState } from '../../game/types';

function Stat({ label, value, testId, accent }: { label: string; value: string; testId?: string; accent?: boolean }) {
  return (
    <div className="hud__stat" data-accent={accent}>
      <span className="hud__label">{label}</span>
      <motion.span key={value} className="hud__value" data-testid={testId} initial={{ y: -6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }}>
        {value}
      </motion.span>
    </div>
  );
}

const SHORT_STATUS: Record<GameState, string> = {
  IDLE: 'Loading',
  BETTING: 'Ready',
  ROUND_STARTING: 'Starting',
  ACTIVE: 'Live',
  REVEALING: 'Digging',
  CASHING_OUT: 'Cashing out',
  CRASHING: 'Crashed!',
  CRASHED: 'Crashed',
  BONUS_INTRO: 'King!',
  BONUS_ACTIVE: 'Pick a shell',
  BONUS_RESULT: 'Bonus won',
  ROUND_COMPLETE: 'Won',
};

/** Round numbers at a glance: multiplier, cash-out value, the next safe crab's typical value, crabs found and status. */
export function GameHud() {
  const { store } = useGame();
  const round = store.round;
  const bet = round?.bet ?? store.bet;
  const multiplier = round?.multiplier ?? 1;
  const revealed = round?.revealed ?? 0;
  const max = maxSafeReveals();
  const inRound = Boolean(round) && store.state !== 'BETTING';
  const live = ['ROUND_STARTING', 'ACTIVE', 'REVEALING'].includes(store.state);
  // The next crab's value before its own boost: the ladder ratio applied to today's multiplier.
  const nextBase = revealed < max ? displayMultiplier(multiplier * (baseMultiplier(revealed + 1) / baseMultiplier(revealed))) : null;

  return (
    <div className="hud" aria-label="Round details">
      <Stat label="Multiplier" value={formatMultiplier(multiplier)} accent />
      <Stat label="Cash out" value={inRound && revealed > 0 ? formatMoney(round!.payout, store.currency) : '—'} testId="cashout-value" />
      <Stat label="Next crab ≈" value={live && nextBase ? formatMoney(payoutFor(bet, nextBase), store.currency) : '—'} />
      <Stat label="Crabs found" value={`${revealed} / ${max}`} testId="crabs-found" />
      <Stat label="Status" value={SHORT_STATUS[store.state]} testId="hud-status" />
    </div>
  );
}
