import { useSyncExternalStore } from 'react';
import { GAME_CONFIG } from '../game/gameConfig';
import { localStore } from '../services/safeStorage';

export interface Settings {
  muted: boolean;
  musicOn: boolean;
  /** 0–1. */
  musicVolume: number;
  /** 0–1. */
  sfxVolume: number;
  speed: keyof typeof GAME_CONFIG.speeds;
  reducedMotion: boolean;
}

const KEY = 'crab-attack:settings';

const DEFAULTS: Settings = {
  muted: false,
  musicOn: true,
  musicVolume: GAME_CONFIG.sound.music,
  sfxVolume: GAME_CONFIG.sound.sfx,
  speed: 'normal',
  reducedMotion: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
};

function load(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStore.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return DEFAULTS;
  }
}

let current: Settings = load();
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  return current;
}

export function updateSettings(partial: Partial<Settings>): void {
  current = { ...current, ...partial };
  try {
    localStore.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode: settings last for this visit only.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings, getSettings);
}

/** Animation lengths scale with the speed setting. */
export function timing(name: keyof typeof GAME_CONFIG.timings): number {
  return GAME_CONFIG.timings[name] * GAME_CONFIG.speeds[current.speed];
}
