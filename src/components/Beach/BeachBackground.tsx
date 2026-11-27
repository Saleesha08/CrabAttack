import { AnimatePresence, motion } from 'framer-motion';
import { memo, useEffect, useRef, useState } from 'react';
import beach from '../../assets/beach/beach.webp';
import { useSettings } from '../../settings/settings';
import { CrabCharacter } from '../CrabCharacter/CrabCharacter';
import { BEACH_SIZE, startBeachShader, type BeachShader } from './beachShader';

interface BeachBackgroundProps {
  /** 10× milestone: party lights over the beach. */
  party: boolean;
  /** 20× milestone: the King Crab rises out of the sea. */
  king: boolean;
  /** King of the Beach: rough sea. */
  stormy: boolean;
}

/**
 * The painted beach, covering the screen. On top of the picture a WebGL canvas plays it with the
 * surf, sea, palms, clouds, gulls and boat gently moving (see beachShader.ts). Without WebGL, or with
 * reduced motion, the still picture shows.
 */
function BeachBackgroundBase({ party, king, stormy }: BeachBackgroundProps) {
  const { reducedMotion } = useSettings();
  const image = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const shader = useRef<BeachShader | null>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const img = image.current;
    const cv = canvas.current;
    if (reducedMotion || !img || !cv) return;
    let cancelled = false;
    img
      .decode()
      .catch(() => undefined)
      .then(() => {
        if (cancelled || !img.naturalWidth) return;
        shader.current = startBeachShader(cv, img, () => setLive(true), () => setLive(false));
      });
    return () => {
      cancelled = true;
      shader.current?.stop();
      shader.current = null;
      setLive(false);
    };
  }, [reducedMotion]);

  useEffect(() => {
    shader.current?.setStormy(stormy);
  }, [stormy, live]);

  const { width, height } = BEACH_SIZE;
  return (
    <div className="beach" data-stormy={stormy} aria-hidden="true">
      <img ref={image} className="beach__image" src={beach} alt="" draggable={false} />
      {!reducedMotion && <canvas ref={canvas} className="beach__canvas" data-live={live} />}

      <svg className="beach__overlay" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice">
        <defs>
          {/* The King Crab comes up through the waves: its lower part fades into the sea. */}
          <linearGradient id="beach-sea-fade" gradientUnits="userSpaceOnUse" x1="0" y1="350" x2="0" y2="405">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#000" />
          </linearGradient>
          <mask id="beach-sea-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
            <rect width={width} height={height} fill="url(#beach-sea-fade)" />
          </mask>
        </defs>

        <g mask="url(#beach-sea-mask)">
          <AnimatePresence>
            {king && (
              <motion.g
                key="king"
                className="beach__king"
                initial={{ y: 300, opacity: 0 }}
                animate={{ y: 0, opacity: 0.94 }}
                exit={{ y: 300, opacity: 0 }}
                transition={{ duration: 2.4, ease: 'easeOut' }}
              >
                <foreignObject x="675" y="40" width="425" height="390">
                  <CrabCharacter kind="king" mood="idle" shadow={false} />
                </foreignObject>
              </motion.g>
            )}
          </AnimatePresence>
        </g>

        <AnimatePresence>
          {party && (
            <motion.g key="party" className="beach__party" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <path d={`M0 40 Q${width / 4} 110 ${width / 2} 40 Q${(width * 3) / 4} 110 ${width} 40`} stroke="#3b2a1a" strokeWidth="3" fill="none" />
              {Array.from({ length: 26 }, (_, i) => {
                // Each bulb hangs from the wire: two sagging swags, y = 40 + 140·t·(1 − t) along each.
                const x = (i + 0.5) * (width / 26);
                const t = (x % (width / 2)) / (width / 2);
                return <circle key={i} className={`bulb bulb--${i % 4}`} cx={x} cy={40 + 140 * t * (1 - t) + 12} r="10" />;
              })}
            </motion.g>
          )}
        </AnimatePresence>
      </svg>
    </div>
  );
}

export const BeachBackground = memo(BeachBackgroundBase);
