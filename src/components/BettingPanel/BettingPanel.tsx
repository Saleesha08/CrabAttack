import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { GAME_CONFIG } from '../../game/gameConfig';
import { buyCost, canBet, canBuyBonus, canEditBet, maxBuyBet } from '../../game/gameState';
import { formatMoney } from '../../game/payoutCalculator';
import { useGame } from '../../hooks/useGame';
import { CrabCharacter } from '../CrabCharacter/CrabCharacter';
import { MinusIcon, PlusIcon } from '../Icons';
import { CashoutButton } from './CashoutButton';

const STEPS = [1, 2, 5, 10, 15, 20, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500];
const IN_ROUND = ['ROUND_STARTING', 'ACTIVE', 'REVEALING', 'CASHING_OUT'];

function stepFrom(bet: number, direction: 1 | -1): number {
  const levels = STEPS.filter((s) => s >= GAME_CONFIG.bet.min && s <= GAME_CONFIG.bet.max);
  if (direction > 0) return levels.find((s) => s > bet) ?? GAME_CONFIG.bet.max;
  return [...levels].reverse().find((s) => s < bet) ?? GAME_CONFIG.bet.min;
}

export function BettingPanel({ onBuyBonus }: { onBuyBonus: () => void }) {
  const { store, actions } = useGame();
  const editable = canEditBet(store);
  const inRound = IN_ROUND.includes(store.state);
  const [betText, setBetText] = useState(String(store.bet));
  const [autoText, setAutoText] = useState(store.autoCashout.target.toFixed(2));

  // Show the store's bet whenever it changes from elsewhere (steppers, presets, clamping).
  useEffect(() => setBetText(String(store.bet)), [store.bet]);
  useEffect(() => setAutoText(store.autoCashout.target.toFixed(2)), [store.autoCashout.target]);

  const commitBet = () => {
    const value = Number(betText.replace(',', '.'));
    if (Number.isFinite(value) && value > 0) actions.setBet(value);
    else setBetText(String(store.bet));
  };
  const commitAuto = () => {
    const value = Number(autoText.replace(',', '.').replace(/x$/i, ''));
    if (Number.isFinite(value) && value > 0) actions.setAutoCashout({ target: value });
    else setAutoText(store.autoCashout.target.toFixed(2));
  };

  const short = editable && store.balance < store.bet;
  const cost = buyCost(store.bet);

  return (
    <section className="panel" aria-label="Betting controls">
      <div className="panel__bet" data-locked={!editable}>
        <label className="panel__label" htmlFor="bet-amount">
          Bet amount
        </label>
        <div className="stepper">
          <button type="button" className="stepper__button" onClick={() => actions.setBet(stepFrom(store.bet, -1))} disabled={!editable || store.bet <= GAME_CONFIG.bet.min} aria-label="Lower bet">
            <MinusIcon />
          </button>
          <div className="stepper__field">
            <span className="stepper__currency">R</span>
            <input
              id="bet-amount"
              data-testid="bet-input"
              className="stepper__input"
              inputMode="decimal"
              autoComplete="off"
              value={betText}
              disabled={!editable}
              onChange={(e) => setBetText(e.target.value)}
              onBlur={commitBet}
              onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.blur(), commitBet())}
            />
          </div>
          <button type="button" className="stepper__button" onClick={() => actions.setBet(stepFrom(store.bet, 1))} disabled={!editable || store.bet >= GAME_CONFIG.bet.max} aria-label="Raise bet">
            <PlusIcon />
          </button>
        </div>
        <div className="quick-bets">
          {GAME_CONFIG.bet.quick.filter((value) => value >= GAME_CONFIG.bet.min && value <= GAME_CONFIG.bet.max).map((value) => (
            <button key={value} type="button" className="quick-bet" disabled={!editable} aria-pressed={store.bet === value} onClick={() => actions.setBet(value)}>
              R{value}
            </button>
          ))}
        </div>
        <p className="panel__limits">
          Min {formatMoney(GAME_CONFIG.bet.min)} · Max {formatMoney(GAME_CONFIG.bet.max)}
        </p>
      </div>

      <div className="panel__primary">
        {inRound ? (
          <CashoutButton />
        ) : (
          <motion.button
            type="button"
            className="primary-button primary-button--bet"
            data-testid="bet"
            disabled={!canBet(store)}
            onClick={actions.placeBet}
            whileTap={{ scale: 0.95 }}
          >
            <span className="primary-button__label">BET</span>
            <span className="primary-button__sub">{short ? 'Balance too low' : formatMoney(store.bet, store.currency)}</span>
          </motion.button>
        )}
      </div>

      <div className="panel__auto" data-locked={!editable}>
        <label className="switch">
          <input
            type="checkbox"
            data-testid="auto-toggle"
            checked={store.autoCashout.enabled}
            disabled={!editable}
            onChange={(e) => actions.setAutoCashout({ enabled: e.target.checked })}
          />
          <span className="switch__track" aria-hidden="true" />
          <span>Auto cash out at</span>
        </label>
        <div className="auto-field" data-off={!store.autoCashout.enabled}>
          <input
            className="auto-field__input"
            data-testid="auto-value"
            inputMode="decimal"
            aria-label="Auto cash-out multiplier"
            value={autoText}
            disabled={!editable || !store.autoCashout.enabled}
            onChange={(e) => setAutoText(e.target.value)}
            onBlur={commitAuto}
            onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget.blur(), commitAuto())}
          />
          <span className="auto-field__x">x</span>
        </div>
      </div>

      <motion.button
        type="button"
        className="buy-button"
        data-testid="buy-bonus"
        disabled={!canBuyBonus(store)}
        onClick={onBuyBonus}
        whileHover={canBuyBonus(store) ? { y: -2 } : undefined}
        whileTap={canBuyBonus(store) ? { scale: 0.96 } : undefined}
      >
        <span className="buy-button__crab" aria-hidden="true">
          <CrabCharacter kind="king" mood="idle" shadow={false} />
        </span>
        <span className="buy-button__text">
          <span className="buy-button__label">BUY KING CRAB</span>
          <span className="buy-button__cost">
            {store.bet > maxBuyBet() ? `Bets up to ${formatMoney(maxBuyBet(), store.currency)}` : formatMoney(cost, store.currency)}
          </span>
        </span>
      </motion.button>
    </section>
  );
}
