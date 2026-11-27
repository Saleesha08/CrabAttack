import { AnimatePresence, motion } from 'framer-motion';
import { memo } from 'react';
import type { HoleView } from '../../game/gameState';
import { formatMultiplier } from '../../game/multiplierCalculator';
import { CRAB_NAMES, CrabCharacter } from '../CrabCharacter/CrabCharacter';

/** Cosmetic life on the beach. Neutral sand-coloured shapes only, so they never hint at what a hole holds. */
export type AmbientEffect = 'shake' | 'bubbles' | 'claws' | 'eyes' | 'shadow';

interface CrabHoleProps {
  index: number;
  hole: HoleView;
  /** What the engine said is under this hole, while it is being dug. */
  pendingOutcome: 'safe' | 'angry' | 'bonus' | null;
  pickable: boolean;
  ambient: AmbientEffect | null;
  /** Crab dance milestone: every found crab dances. */
  dancing: boolean;
  /** The round is over: the beach goes still. */
  frozen: boolean;
  appearDelay: number;
  onPick: (index: number) => void;
}

function HoleBack() {
  return (
    <svg className="hole__back" viewBox="0 0 200 104" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="hole-rim" cx="50%" cy="30%" r="70%">
          <stop offset="0" stopColor="#fff2c8" />
          <stop offset="0.55" stopColor="#f2cd7e" />
          <stop offset="1" stopColor="#c99543" />
        </radialGradient>
        <radialGradient id="hole-pit" cx="50%" cy="65%" r="65%">
          <stop offset="0" stopColor="#2b1606" />
          <stop offset="0.6" stopColor="#5a3412" />
          <stop offset="1" stopColor="#8a5a26" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="60" rx="98" ry="42" fill="rgba(80,45,10,0.22)" />
      <ellipse className="hole__rim" cx="100" cy="54" rx="96" ry="44" fill="url(#hole-rim)" />
      <ellipse cx="100" cy="54" rx="74" ry="30" fill="url(#hole-pit)" />
      <path d="M28 52 C40 26 160 26 172 52 C150 36 50 36 28 52 Z" fill="#1d0e03" opacity="0.55" />
      <g fill="#fff6d8" opacity="0.7">
        <circle cx="34" cy="34" r="2.2" />
        <circle cx="170" cy="38" r="1.8" />
        <circle cx="120" cy="16" r="1.6" />
        <circle cx="60" cy="18" r="1.4" />
      </g>
    </svg>
  );
}

function HoleFront() {
  return (
    <svg className="hole__front" viewBox="0 0 200 104" preserveAspectRatio="none" aria-hidden="true">
      <path d="M4 54 C4 80 48 98 100 98 C152 98 196 80 196 54 C196 54 174 84 100 84 C26 84 4 54 4 54 Z" fill="#e7bb68" />
      <path d="M26 54 C34 74 66 84 100 84 C134 84 166 74 174 54 C166 70 134 80 100 80 C66 80 34 70 26 54 Z" fill="#b98439" opacity="0.65" />
      <path d="M20 66 C40 84 70 92 100 92" stroke="#fff3cf" strokeWidth="3" strokeLinecap="round" fill="none" opacity="0.6" />
    </svg>
  );
}

/** Two sand-coloured claw tips poking out: the same for every hole, whatever is under it. */
function PeekingClaws({ angry = false }: { angry?: boolean }) {
  const fill = angry ? '#e8331d' : '#c7924a';
  const rim = angry ? '#5e0702' : '#7a5222';
  return (
    <svg className="hole__claws-svg" viewBox="0 0 200 80" aria-hidden="true">
      {[52, 148].map((x, i) => (
        <g key={x} transform={`translate(${x} 70) scale(${i ? -1 : 1} 1)`}>
          <path d="M0 0 C-8 -18 -6 -40 8 -50 C4 -38 6 -28 14 -24 C20 -32 28 -34 32 -30 C26 -24 22 -10 14 0 Z" fill={fill} stroke={rim} strokeWidth="3.5" strokeLinejoin="round" />
        </g>
      ))}
    </svg>
  );
}

function CrabHoleBase({ index, hole, pendingOutcome, pickable, ambient, dancing, frozen, appearDelay, onPick }: CrabHoleProps) {
  const shown = hole.status === 'safe' || hole.status === 'angry';
  const crab = hole.crab;
  const label =
    hole.status === 'safe' && crab
      ? `Hole ${index + 1}: ${CRAB_NAMES[crab]}, ${formatMultiplier(hole.multiplierAfter ?? 1)}`
      : hole.status === 'angry'
        ? `Hole ${index + 1}: Angry Crab`
        : `Hole ${index + 1}${pickable ? ': dig here' : ''}`;
  const live = !frozen && hole.status === 'hidden' ? ambient : null;
  const digging = hole.status === 'digging';

  return (
    <motion.button
      type="button"
      className="hole"
      data-hole={index}
      data-status={hole.status}
      data-ambient={live ?? undefined}
      data-pending={digging ? (pendingOutcome ?? 'unknown') : undefined}
      data-crab={crab ?? hole.ghost ?? undefined}
      data-pickable={pickable}
      disabled={!pickable}
      aria-label={label}
      onClick={() => onPick(index)}
      initial={{ scale: 0.6, opacity: 0, y: 20 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 22, delay: appearDelay }}
      whileHover={pickable ? { y: -4, scale: 1.03 } : undefined}
      whileTap={pickable ? { scale: 0.96 } : undefined}
    >
      <span className="hole__glow" aria-hidden="true" />
      <HoleBack />

      <span className="hole__pit-life" aria-hidden="true">
        <span className="hole__lump" />
        <span className="hole__eyes">
          <i />
          <i />
        </span>
      </span>

      <span className="hole__crab-clip" aria-hidden="true">
        <AnimatePresence>
          {shown && crab && (
            <motion.span
              key={crab}
              className="hole__crab"
              initial={{ y: '95%', scale: 0.85 }}
              animate={{ y: '0%', scale: hole.status === 'angry' ? 1.12 : 1 }}
              exit={{ y: '95%' }}
              transition={{ type: 'spring', stiffness: 520, damping: hole.status === 'angry' ? 9 : 16 }}
            >
              <CrabCharacter
                kind={crab}
                mood={hole.status === 'angry' ? 'attack' : dancing ? 'dance' : 'happy'}
                shadow={false}
                phase={index * 0.37}
              />
            </motion.span>
          )}
          {!shown && hole.ghost && (
            <motion.span key="ghost" className="hole__crab hole__crab--ghost" initial={{ y: '95%' }} animate={{ y: '38%' }} transition={{ delay: 0.15 + index * 0.05 }}>
              <CrabCharacter kind={hole.ghost} mood="peek" shadow={false} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>

      <span className="hole__claws" aria-hidden="true">
        <PeekingClaws angry={digging && pendingOutcome === 'angry'} />
      </span>
      <HoleFront />

      <span className="hole__bubbles" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {digging && (
        <span className="hole__spray" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <i key={i} style={{ ['--a' as string]: `${i * 45}deg` }} />
          ))}
        </span>
      )}

      <AnimatePresence>
        {hole.status === 'safe' && hole.multiplierAfter !== null && (
          <motion.span
            className="hole__badge"
            data-boost={hole.factor !== null && hole.factor > 1 ? 'up' : hole.factor !== null && hole.factor < 1 ? 'down' : 'even'}
            initial={{ scale: 0, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 18, delay: 0.15 }}
          >
            {formatMultiplier(hole.multiplierAfter)}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export const CrabHole = memo(CrabHoleBase);
