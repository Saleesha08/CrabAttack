import { memo, type CSSProperties } from 'react';
import angryArt from '../../assets/crabs/angry.webp';
import babyArt from '../../assets/crabs/baby.webp';
import diamondArt from '../../assets/crabs/diamond.webp';
import kingArt from '../../assets/crabs/king.webp';
import luckyArt from '../../assets/crabs/lucky.webp';
import pirateArt from '../../assets/crabs/pirate.webp';
import type { CrabKind } from '../../game/types';

export type CrabLook = CrabKind | 'king';
export type CrabMood = 'idle' | 'happy' | 'dance' | 'attack' | 'peek' | 'scared';

interface Picture {
  src: string;
  /** The trimmed picture's width ÷ height. */
  aspect: number;
  /** How wide it stands in the 240 × 220 crab box, feet on the shadow. */
  width: number;
  /** Twinkling stars round the crab. */
  sparkles?: string;
}

/**
 * Every crab is one of the artist's pictures (public/*crab.png, trimmed to the crab and saved as WebP
 * in assets/crabs). The Golden Crab found in the holes wears the King's picture too.
 */
const PICTURES: Record<CrabLook, Picture> = {
  angry: { src: angryArt, aspect: 1.4355, width: 250 }, // public/angrycrab.png, the red Angry Crab
  diamond: { src: diamondArt, aspect: 1.3079, width: 232, sparkles: '#e9fdff' }, // public/bluecrab.png
  lucky: { src: luckyArt, aspect: 1.4186, width: 236 }, // public/greencrab.png
  pirate: { src: pirateArt, aspect: 1.1753, width: 222 }, // public/orangecrab.png
  baby: { src: babyArt, aspect: 1.4539, width: 236 }, // public/pinkcrab.png
  golden: { src: kingArt, aspect: 1.3535, width: 236, sparkles: '#fff8cf' }, // public/kingcrab.png
  king: { src: kingArt, aspect: 1.3535, width: 250, sparkles: '#fff8cf' }, // public/kingcrab.png
};

// Load the pictures up front, so a crab is ready the moment its hole is dug.
if (typeof Image !== 'undefined') for (const src of new Set(Object.values(PICTURES).map((p) => p.src))) new Image().src = src;

interface CrabCharacterProps {
  kind: CrabLook;
  mood?: CrabMood;
  /** Rendered width in px; the height follows (11:10). Omit to fill the parent's width. */
  size?: number;
  shadow?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Starts the idle loops at a different point, so crabs side by side don't move in step. */
  phase?: number;
}

/**
 * One crab in a 240 × 220 box. It moves as a whole, by mood (animations.scss): bobbing, dancing,
 * shaking in a rage, trembling when scared, still when peeking.
 */
function CrabCharacterBase({ kind, mood = 'idle', size, shadow = true, className, style, phase = 0 }: CrabCharacterProps) {
  const picture = PICTURES[kind];
  const baby = kind === 'baby';
  const height = picture.width / picture.aspect;
  return (
    <svg
      className={['crab', `crab--${kind}`, className].filter(Boolean).join(' ')}
      data-mood={mood}
      viewBox="0 0 240 220"
      width={size}
      height={size ? (size * 220) / 240 : undefined}
      style={{ ...style, ['--phase' as string]: `${phase}s` }}
      aria-hidden="true"
      overflow="visible"
    >
      {shadow && <ellipse className="crab__shadow" cx="120" cy="206" rx={baby ? 64 : 82} ry="9" fill="rgba(40,20,0,0.28)" />}
      <g className="crab__body-wrap" transform={baby ? 'translate(120 206) scale(0.86) translate(-120 -206)' : undefined}>
        <g className="crab__bob">
          <image href={picture.src} x={120 - picture.width / 2} y={212 - height} width={picture.width} height={height} />
          {picture.sparkles && (
            <g className="crab__sparkles" fill={picture.sparkles}>
              <path className="crab__sparkle" d="M196 66 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3 l9 -3 Z" />
              <path className="crab__sparkle crab__sparkle--b" d="M34 90 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 Z" />
              <path className="crab__sparkle crab__sparkle--c" d="M172 164 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 Z" />
            </g>
          )}
        </g>
      </g>
    </svg>
  );
}

export const CrabCharacter = memo(CrabCharacterBase);

export const CRAB_NAMES: Record<CrabLook, string> = {
  golden: 'Golden Crab',
  lucky: 'Lucky Crab',
  baby: 'Baby Crab',
  diamond: 'Diamond Crab',
  pirate: 'Pirate Crab',
  angry: 'Angry Crab',
  king: 'King Crab',
};
