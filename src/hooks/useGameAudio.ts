import { useEffect, useRef } from 'react';
import { sound } from '../audio/soundEngine';
import { GAME_CONFIG } from '../game/gameConfig';
import type { GameStore } from '../game/gameState';

/** How hard the music should play: builds with the multiplier. */
function intensityFor(store: GameStore): number {
  const m = store.round?.multiplier ?? 1;
  if (store.state === 'BETTING' || store.state === 'IDLE') return 0;
  return m >= GAME_CONFIG.milestones[1].at ? 3 : m >= GAME_CONFIG.milestones[0].at ? 2 : 1;
}

/**
 * Plays the game's sounds and music from its state changes. Purely a listener: it never changes the game.
 * Audio starts with the player's first tap or key, as browsers require.
 */
export function useGameAudio(store: GameStore): void {
  const previous = useRef<GameStore | null>(null);

  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    const prev = previous.current;
    previous.current = store;
    const round = store.round;
    const prevRound = prev?.round;

    // Music follows the state.
    if (store.state === 'CRASHING' || store.state === 'CRASHED') sound.setMusic('off');
    else if (store.state.startsWith('BONUS')) sound.setMusic('bonus');
    else if (store.state !== 'IDLE') sound.setMusic('beach', intensityFor(store));

    if (!prev || prev === store) return;
    const entered = store.state !== prev.state ? store.state : null;

    if (entered === 'ROUND_STARTING') sound.play('whoosh');
    if (entered === 'REVEALING') sound.play('dig');

    // The engine's answer arrived while the sand flies.
    const pending = round?.pendingReveal;
    if (pending && pending !== prevRound?.pendingReveal) {
      if (pending.outcome === 'angry') sound.play('shake');
      if (pending.outcome === 'bonus') sound.play('shake');
    }

    if (round && prevRound && round.revealed > prevRound.revealed) {
      sound.play('pop');
      const pitch = Math.min(1, Math.log(round.multiplier) / Math.log(20));
      setTimeout(() => sound.play('tick', pitch), 120);
      const crab = round.holes.find((h, i) => h.status === 'safe' && prevRound.holes[i].status !== 'safe')?.crab;
      if (crab === 'golden' || crab === 'pirate') setTimeout(() => sound.play('coin', pitch), 200);
      if (crab === 'baby' || crab === 'lucky') setTimeout(() => sound.play('scuttle'), 260);
    }
    if (round && prevRound && round.milestone > prevRound.milestone) {
      const effect = GAME_CONFIG.milestones[round.milestone].effect;
      setTimeout(() => sound.play(effect === 'kingCrab' ? 'roar' : 'bonusWin'), 350);
    }

    if (entered === 'CRASHING') {
      sound.play('snap');
      setTimeout(() => sound.play('crash'), 250);
    }
    if (entered === 'CASHING_OUT' && round?.settlement) sound.play('cashout');
    if (round?.settlement && !prevRound?.settlement && store.state === 'CASHING_OUT' && prev.state === 'CASHING_OUT') sound.play('cashout');
    if (entered === 'BONUS_INTRO') {
      sound.play('shake');
      setTimeout(() => sound.play('roar'), 900);
    }
    if (round?.bonus?.picked !== null && round?.bonus?.picked !== undefined && prevRound?.bonus?.picked === null) sound.play('shake');
    if (entered === 'BONUS_RESULT') {
      sound.play('chest');
      setTimeout(() => sound.play('bonusWin'), 350);
    }
  }, [store]);
}
