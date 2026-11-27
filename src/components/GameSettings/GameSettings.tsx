import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { GAME_CONFIG } from '../../game/gameConfig';
import { boardRtp, buyBonusRtp, formatMultiplier, ladder, maxSafeReveals } from '../../game/multiplierCalculator';
import { formatMoney } from '../../game/payoutCalculator';
import { SAFE_CRABS } from '../../game/types';
import { updateSettings, useSettings } from '../../settings/settings';
import { CRAB_NAMES, CrabCharacter } from '../CrabCharacter/CrabCharacter';
import { CloseIcon } from '../Icons';
import { FairnessPanel } from './FairnessPanel';

export type SettingsTab = 'settings' | 'rules' | 'fair';

const TITLES: Record<SettingsTab, string> = { settings: 'Settings', rules: 'Rules & paytable', fair: 'Provably fair' };

interface GameSettingsProps {
  open: boolean;
  /** The tab shown when it opens. */
  initialTab?: SettingsTab;
  onClose: () => void;
  /** Demo only: refill the pretend wallet. */
  onResetBalance?: () => void;
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="switch switch--row">
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch__track" aria-hidden="true" />
    </label>
  );
}

function Slider({ label, value, disabled, onChange }: { label: string; value: number; disabled?: boolean; onChange: (v: number) => void }) {
  return (
    <label className="slider">
      <span>{label}</span>
      <input type="range" min={0} max={100} value={Math.round(value * 100)} disabled={disabled} onChange={(e) => onChange(Number(e.target.value) / 100)} />
      <span className="slider__value">{Math.round(value * 100)}%</span>
    </label>
  );
}

function Rules() {
  const crabTotal = SAFE_CRABS.reduce((sum, c) => sum + GAME_CONFIG.crabs[c].weight, 0);
  const prizeTotal = GAME_CONFIG.bonus.prizes.reduce((sum, p) => sum + p.weight, 0);
  return (
    <div className="rules">
      <h3>How to play</h3>
      <ol className="rules__steps">
        <li>Choose your bet and press <strong>BET</strong>. Nine sand holes appear and the crabs hide.</li>
        <li>Tap a hole to dig. Every safe crab raises your multiplier.</li>
        <li>
          {GAME_CONFIG.board.angryCrabs} holes hide an <strong>Angry Crab</strong>. Dig one up and the round ends: CRAB ATTACK!
        </li>
        <li>
          Press <strong>CASH OUT</strong> any time after your first crab to win bet × multiplier. Find all {maxSafeReveals()} safe crabs and you cash out by
          yourself.
        </li>
        <li>Set <strong>Auto cash out</strong> to bank your winnings as soon as the multiplier reaches your target.</li>
      </ol>
      <p className="rules__note">
        Every hole’s crab is decided by the game the moment your bet is accepted. Digging only reveals it; the crabs wandering under the sand are just for fun and never
        show what a hole holds.
      </p>

      <h3>Multiplier ladder</h3>
      <p className="rules__note">Before crab boosts. Each safe crab then adds its own boost below.</p>
      <div className="rules__ladder">
        {ladder().map((m, i) => (
          <div key={i} className="rules__rung">
            <span>Crab {i + 1}</span>
            <strong>{formatMultiplier(m)}</strong>
          </div>
        ))}
      </div>

      <h3>The crabs</h3>
      <table className="rules__table">
        <tbody>
          {SAFE_CRABS.map((crab) => (
            <tr key={crab}>
              <td className="rules__crab">
                <CrabCharacter kind={crab} mood="peek" shadow={false} size={46} />
              </td>
              <td>{CRAB_NAMES[crab]}</td>
              <td>×{GAME_CONFIG.crabs[crab].factor.toFixed(2)} boost</td>
              <td>{((GAME_CONFIG.crabs[crab].weight / crabTotal) * 100).toFixed(0)}% of safe crabs</td>
            </tr>
          ))}
          <tr>
            <td className="rules__crab">
              <CrabCharacter kind="angry" mood="peek" shadow={false} size={46} />
            </td>
            <td>Angry Crab</td>
            <td colSpan={2}>Ends the round</td>
          </tr>
        </tbody>
      </table>

      <h3>KING OF THE BEACH</h3>
      <p className="rules__note">
        About 1 bet in {Math.round(1 / GAME_CONFIG.bonus.triggerChance)} wakes the King Crab on its first dig. Or press BUY KING CRAB to go straight there for{' '}
        {GAME_CONFIG.bonus.buyCostMultiplier}× your bet. Pick one of {GAME_CONFIG.bonus.shells} treasure shells:
      </p>
      <table className="rules__table">
        <tbody>
          {GAME_CONFIG.bonus.prizes.map((p) => (
            <tr key={p.key}>
              <td>{p.label}</td>
              <td>{p.multiplier}× bet</td>
              <td>{((p.weight / prizeTotal) * 100).toFixed(0)}% chance</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="rules__facts">
        <dt>Return to player</dt>
        <dd>{(GAME_CONFIG.rtp * 100).toFixed(2)}%</dd>
        <dt>Board rounds</dt>
        <dd>{(boardRtp() * 100).toFixed(2)}%</dd>
        <dt>Bought bonus</dt>
        <dd>{(buyBonusRtp() * 100).toFixed(2)}%</dd>
        <dt>Bets</dt>
        <dd>
          {formatMoney(GAME_CONFIG.bet.min)} – {formatMoney(GAME_CONFIG.bet.max)}
        </dd>
        <dt>Max win per round</dt>
        <dd>{formatMoney(GAME_CONFIG.maxWin)}</dd>
      </dl>
      <p className="rules__note">Past results don’t predict future ones. Malfunction voids all pays and plays.</p>
    </div>
  );
}

export function GameSettings({ open, initialTab = 'settings', onClose, onResetBalance }: GameSettingsProps) {
  const settings = useSettings();
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            className="modal__panel modal__panel--settings"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            initial={{ y: 40, scale: 0.94 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 30, scale: 0.96, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button ref={closeRef} type="button" className="modal__close" onClick={onClose} aria-label="Close">
              <CloseIcon />
            </button>
            <h2 id="settings-title" className="modal__title">
              {TITLES[tab]}
            </h2>
            <div className="tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'settings'} className="tabs__tab" onClick={() => setTab('settings')}>
                Settings
              </button>
              <button type="button" role="tab" aria-selected={tab === 'rules'} className="tabs__tab" onClick={() => setTab('rules')}>
                Rules
              </button>
              <button type="button" role="tab" aria-selected={tab === 'fair'} className="tabs__tab" onClick={() => setTab('fair')}>
                Provably fair
              </button>
            </div>
            <div className="modal__body">
              {tab === 'fair' ? (
                <FairnessPanel />
              ) : tab === 'rules' ? (
                <Rules />
              ) : (
                <div className="settings">
                  <h3>Sound</h3>
                  <Toggle label="Sound" checked={!settings.muted} onChange={(on) => updateSettings({ muted: !on })} />
                  <Toggle label="Music" checked={settings.musicOn} onChange={(on) => updateSettings({ musicOn: on })} />
                  <Slider label="Music volume" value={settings.musicVolume} disabled={settings.muted || !settings.musicOn} onChange={(v) => updateSettings({ musicVolume: v })} />
                  <Slider label="Effects volume" value={settings.sfxVolume} disabled={settings.muted} onChange={(v) => updateSettings({ sfxVolume: v })} />
                  <h3>Game</h3>
                  <div className="segmented" role="radiogroup" aria-label="Animation speed">
                    <span>Animation speed</span>
                    {(['normal', 'fast'] as const).map((speed) => (
                      <button key={speed} type="button" role="radio" aria-checked={settings.speed === speed} onClick={() => updateSettings({ speed })}>
                        {speed === 'normal' ? 'Normal' : 'Fast'}
                      </button>
                    ))}
                  </div>
                  <Toggle label="Reduce motion" checked={settings.reducedMotion} onChange={(on) => updateSettings({ reducedMotion: on })} />
                  {onResetBalance && (
                    <>
                      <h3>Demo</h3>
                      <p className="rules__note">This build plays with pretend money. Results come from the built-in demo engine.</p>
                      <button type="button" className="modal__button modal__button--ghost" onClick={onResetBalance}>
                        Reset demo balance to {formatMoney(GAME_CONFIG.startingBalance)}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
