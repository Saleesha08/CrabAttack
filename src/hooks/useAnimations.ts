import { useEffect, useRef } from 'react';
import { centreOf, fx, shakeScreen } from '../effects/fx';
import { GAME_CONFIG } from '../game/gameConfig';
import type { GameStore } from '../game/gameState';

const holeEl = (i: number) => document.querySelector(`[data-hole="${i}"]`);

/**
 * Particles and screen shake, driven by the game's state changes. Like useGameAudio, it only watches;
 * the outcome was settled by the engine before any of this plays.
 */
export function useAnimations(store: GameStore): void {
  const previous = useRef<GameStore | null>(null);

  useEffect(() => {
    const onResize = () => fx.resize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const prev = previous.current;
    previous.current = store;
    if (!prev || prev === store) return;
    const round = store.round;
    const prevRound = prev.round;
    const entered = store.state !== prev.state ? store.state : null;

    // Digging: sand sprays from the hole.
    if (entered === 'REVEALING' && round?.activeHole != null) {
      const { x, y } = centreOf(holeEl(round.activeHole));
      fx.burst('sand', x, y, 18, 0.5);
    }

    const pending = round?.pendingReveal;
    if (pending && pending !== prevRound?.pendingReveal && pending.outcome !== 'safe') shakeScreen(0.5);

    // A crab climbed out.
    if (round && prevRound && round.revealed > prevRound.revealed) {
      const i = round.holes.findIndex((h, j) => h.status === 'safe' && prevRound.holes[j].status !== 'safe');
      const crab = round.holes[i]?.crab;
      const { x, y } = centreOf(holeEl(i));
      fx.burst('sand', x, y, 34, 0.9);
      if (crab === 'golden') fx.burst('coin', x, y, 22, 1);
      else if (crab === 'pirate') fx.burst('coin', x, y, 10, 0.8);
      else if (crab === 'diamond') fx.burst('sparkle', x, y, 18, 0.7);
      else if (crab === 'lucky') fx.burst('confetti', x, y, 14, 0.6);
      else fx.burst('sparkle', x, y, 6, 0.5);
    }

    // Milestones.
    if (round && prevRound && round.milestone > prevRound.milestone) {
      const effect = GAME_CONFIG.milestones[round.milestone].effect;
      const board = centreOf(document.querySelector('.board'));
      if (effect === 'goldenSand') {
        fx.burst('gold', board.x, board.y, 70, 1.3);
        fx.burst('sparkle', board.x, board.y, 30, 1.2);
      }
      if (effect === 'beachParty') fx.rain('confetti', 140);
      if (effect === 'kingCrab') shakeScreen(0.6);
      if (effect === 'crabDance') fx.burst('sparkle', board.x, board.y, 16, 1);
    }

    if (entered === 'CRASHING' && round?.crash) {
      const { x, y } = centreOf(holeEl(round.crash.hole));
      shakeScreen(1.4);
      fx.burst('sand', x, y, 70, 1.6);
      fx.burst('coin', x, y, 26, 1.5);
      fx.burst('smoke', x, y - 30, 14, 1);
    }

    if (round?.settlement && !prevRound?.settlement) {
      fx.rain('coin', 50 + Math.min(120, Math.round(round.settlement.multiplier * 12)));
      fx.burst('sparkle', window.innerWidth / 2, window.innerHeight * 0.4, 24, 1.2);
    }

    if (entered === 'BONUS_INTRO') shakeScreen(1.2);
    if (entered === 'BONUS_RESULT' && round?.bonus?.result) {
      const shell = document.querySelector(`[data-shell="${round.bonus.result.shell}"]`);
      const { x, y } = centreOf(shell);
      fx.burst('coin', x, y, 40, 1.4);
      fx.burst('sparkle', x, y, 24, 1);
      fx.rain('coin', 120);
    }
  }, [store]);
}
