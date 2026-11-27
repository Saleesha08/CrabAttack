import { useCallback, useEffect, useRef, useState } from 'react';
import { BeachBackground } from './components/Beach/BeachBackground';
import { BettingPanel } from './components/BettingPanel/BettingPanel';
import { BonusModal } from './components/BonusModal/BonusModal';
import { BuyBonusModal } from './components/BonusModal/BuyBonusModal';
import { GameBoard } from './components/GameBoard/GameBoard';
import { GameHeader } from './components/GameHeader/GameHeader';
import { GameHistory } from './components/GameHistory/GameHistory';
import { GameHud } from './components/GameHud/GameHud';
import { GameSettings, type SettingsTab } from './components/GameSettings/GameSettings';
import { MultiplierDisplay } from './components/MultiplierDisplay/MultiplierDisplay';
import { CrashOverlay } from './components/Overlays/CrashOverlay';
import { WinOverlay } from './components/Overlays/WinOverlay';
import { ErrorToast, FxCanvas, Stage } from './components/Stage/Stage';
import { GAME_CONFIG } from './game/gameConfig';
import { canBet, canCashOut, canPick } from './game/gameState';
import { useAnimations } from './hooks/useAnimations';
import { useGame } from './hooks/useGame';
import { useGameAudio } from './hooks/useGameAudio';
import { useSettings } from './settings/settings';

const milestoneIndex = (effect: string) => GAME_CONFIG.milestones.findIndex((m) => m.effect === effect);

export default function App({ onResetBalance }: { onResetBalance?: () => void }) {
  const { store, actions } = useGame();
  const settings = useSettings();
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const settingsOpen = settingsTab !== null;
  const [buyOpen, setBuyOpen] = useState(false);
  useGameAudio(store);
  useAnimations(store);

  const closeSettings = useCallback(() => setSettingsTab(null), []);
  const closeBuy = useCallback(() => setBuyOpen(false), []);

  // The latest rendered state, so a key pressed in the same frame as a state change sees it.
  const latest = useRef(store);
  latest.current = store;

  // Space: BET or CASH OUT. 1–9: dig that hole (top-left to bottom-right).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen || buyOpen || e.repeat) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [role="dialog"]')) return;
      const s = latest.current;
      if (e.code === 'Space') {
        e.preventDefault();
        if (canCashOut(s)) actions.cashOut();
        else if (canBet(s)) actions.placeBet();
      } else if (/^[1-9]$/.test(e.key) && canPick(s, Number(e.key) - 1)) {
        actions.pickHole(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actions, settingsOpen, buyOpen]);

  const milestone = store.round?.milestone ?? -1;
  const live = !['BETTING', 'IDLE'].includes(store.state);

  return (
    <div className={`app${settings.reducedMotion ? ' reduce-motion' : ''}`} data-state={store.state}>
      <BeachBackground
        party={live && milestone >= milestoneIndex('beachParty')}
        king={live && milestone >= milestoneIndex('kingCrab')}
        stormy={store.state.startsWith('BONUS')}
      />
      <GameHeader onOpenSettings={() => setSettingsTab('settings')} onOpenFairness={() => setSettingsTab('fair')} />
      <main className="layout">
        <Stage>
          <MultiplierDisplay />
          <div className="stage__board">
            <GameBoard />
            <CrashOverlay />
            <WinOverlay />
          </div>
          <GameHud />
        </Stage>
        <aside className="side">
          <BettingPanel onBuyBonus={() => setBuyOpen(true)} />
          <GameHistory />
        </aside>
      </main>
      <FxCanvas />
      <BonusModal />
      <BuyBonusModal open={buyOpen} onClose={closeBuy} />
      <GameSettings
        open={settingsOpen}
        initialTab={settingsTab ?? 'settings'}
        onClose={closeSettings}
        onResetBalance={
          onResetBalance
            ? () => {
                onResetBalance();
                actions.reloadSession();
              }
            : undefined
        }
      />
      <ErrorToast />
    </div>
  );
}
