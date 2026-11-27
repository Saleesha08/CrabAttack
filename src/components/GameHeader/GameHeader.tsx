import { motion } from 'framer-motion';
import { formatMoney } from '../../game/payoutCalculator';
import { useGame } from '../../hooks/useGame';
import { updateSettings, useSettings } from '../../settings/settings';
import { CrabCharacter } from '../CrabCharacter/CrabCharacter';
import { CoinIcon, GearIcon, ShieldIcon, SoundOffIcon, SoundOnIcon } from '../Icons';

export function Logo() {
  return (
    <h1 className="logo">
      <span className="logo__crab" aria-hidden="true">
        <CrabCharacter kind="angry" shadow={false} />
      </span>
      <span className="logo__text">
        <span className="logo__word logo__word--crab">CRAB</span>
        <span className="logo__word logo__word--attack">ATTACK!</span>
      </span>
    </h1>
  );
}

export function GameHeader({ onOpenSettings, onOpenFairness }: { onOpenSettings: () => void; onOpenFairness: () => void }) {
  const { store } = useGame();
  const settings = useSettings();
  const loaded = store.state !== 'IDLE';

  return (
    <header className="header">
      <Logo />
      <div className="header__actions">
        <div className="balance" data-testid="balance-box">
          <CoinIcon size={26} />
          <span className="balance__text">
            <span className="balance__label">Balance</span>
            <motion.span key={store.balance} className="balance__value" data-testid="balance" initial={{ scale: 1.12 }} animate={{ scale: 1 }}>
              {loaded ? formatMoney(store.balance, store.currency) : '—'}
            </motion.span>
          </span>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={() => updateSettings({ muted: !settings.muted })}
          aria-label={settings.muted ? 'Turn sound on' : 'Turn sound off'}
          aria-pressed={!settings.muted}
          title={settings.muted ? 'Sound off' : 'Sound on'}
        >
          {settings.muted ? <SoundOffIcon /> : <SoundOnIcon />}
        </button>
        <button type="button" className="icon-button" onClick={onOpenFairness} aria-label="Provably fair" title="Provably fair">
          <ShieldIcon />
        </button>
        <button type="button" className="icon-button" onClick={onOpenSettings} aria-label="Settings and rules" title="Settings">
          <GearIcon />
        </button>
      </div>
    </header>
  );
}
