import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/titan-one/400.css';
import '@fontsource-variable/nunito';
import App from './App';
import { CrabGallery } from './dev/CrabGallery';
import { fitToScreen } from './fitToScreen';
import type { GameEngine } from './game/gameEngine';
import { MockGameEngine } from './game/mockGameEngine';
import { FORCED_OUTCOMES, type ForcedOutcome } from './game/outcomeGenerator';
import { GameProvider } from './hooks/useGame';
import { ApiGameEngine } from './services/apiGameEngine';
import './styles/animations.scss';
import './styles/game.scss';
import './styles/board.scss';
import { localStore } from './services/safeStorage';

const params = new URLSearchParams(window.location.search);
const root = createRoot(document.getElementById('root')!);

if (params.has('gallery')) {
  // Development: every crab in every mood.
  root.render(<CrabGallery />);
} else {
  fitToScreen();
  let engine: GameEngine;
  let resetBalance: (() => void) | undefined;
  if (import.meta.env.VITE_GAME_MODE === 'api') {
    // The Game Engine API decides every result. The player's token comes from the lobby's ?token=, or in
    // development from the API's dev-token.
    engine = new ApiGameEngine(import.meta.env.VITE_API_BASE_URL ?? '');
  } else {
    // Demo: pretend money. Development switches: ?force=crash|safe|bonus|golden|… and ?balance=500.
    const force = params.get('force');
    const demo = new MockGameEngine({
      storage: localStore,
      forced: FORCED_OUTCOMES.includes(force as ForcedOutcome) ? (force as ForcedOutcome) : null,
      startingBalance: Number(params.get('balance')) || undefined,
    });
    engine = demo;
    resetBalance = () => demo.resetBalance();
  }
  root.render(
    <StrictMode>
      <GameProvider engine={engine}>
        <App onResetBalance={resetBalance} />
      </GameProvider>
    </StrictMode>,
  );
}
