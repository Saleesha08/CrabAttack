import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { GAME_CONFIG } from '../../game/gameConfig';
import { buyCost, canBuyBonus, maxBuyBet } from '../../game/gameState';
import { buyBonusRtp } from '../../game/multiplierCalculator';
import { formatMoney } from '../../game/payoutCalculator';
import { useGame } from '../../hooks/useGame';
import { CrabCharacter } from '../CrabCharacter/CrabCharacter';
import { CloseIcon } from '../Icons';

export function BuyBonusModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { store, actions } = useGame();
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cost = buyCost(store.bet);
  const affordable = canBuyBonus(store);
  const prizes = GAME_CONFIG.bonus.prizes;

  useEffect(() => {
    if (!open) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const confirm = () => {
    onClose();
    actions.buyBonus();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="modal__panel modal__panel--buy"
            role="dialog"
            aria-modal="true"
            aria-labelledby="buy-title"
            initial={{ y: 40, scale: 0.92 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 30, scale: 0.95, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="modal__close" onClick={onClose} aria-label="Close">
              <CloseIcon />
            </button>
            <div className="buy__king" aria-hidden="true">
              <CrabCharacter kind="king" mood="happy" />
            </div>
            <h2 id="buy-title" className="modal__title">
              BUY KING CRAB
            </h2>
            <p className="buy__desc">
              Skip the digging and go straight to <strong>KING OF THE BEACH</strong>. Pick one of {GAME_CONFIG.bonus.shells} treasure shells to win{' '}
              {prizes[0].multiplier}× to {prizes[prizes.length - 1].multiplier}× your bet. The prize is drawn by the game before you pick, with the same odds as a
              King who rises by himself.
            </p>
            <dl className="buy__facts">
              <dt>Your bet</dt>
              <dd>{formatMoney(store.bet, store.currency)}</dd>
              <dt>Bonus cost ({GAME_CONFIG.bonus.buyCostMultiplier}× bet)</dt>
              <dd className="buy__cost" data-testid="buy-cost">
                {formatMoney(cost, store.currency)}
              </dd>
              <dt>Return to player</dt>
              <dd>{(buyBonusRtp() * 100).toFixed(2)}%</dd>
            </dl>
            {!affordable && (
              <p className="buy__warn">
                {store.bet > maxBuyBet() ? `Buy King Crab is for bets up to ${formatMoney(maxBuyBet(), store.currency)}.` : 'Not enough balance for the King at this bet.'}
              </p>
            )}
            <div className="modal__actions">
              <button type="button" className="modal__button modal__button--ghost" onClick={onClose}>
                Cancel
              </button>
              <button ref={confirmRef} type="button" className="modal__button" data-testid="buy-confirm" disabled={!affordable} onClick={confirm}>
                Buy for {formatMoney(cost, store.currency)}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
