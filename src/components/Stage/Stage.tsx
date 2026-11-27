import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { useEffect, useRef, type ReactNode } from 'react';
import { fx, onShake } from '../../effects/fx';
import { useGame } from '../../hooks/useGame';

/** The game area. Shakes when the crabs get rough. */
export function Stage({ children }: { children: ReactNode }) {
  const controls = useAnimationControls();
  useEffect(
    () =>
      onShake((strength) => {
        const d = 10 * strength;
        void controls.start({ x: [0, -d, d, -d * 0.7, d * 0.7, -d * 0.3, 0], y: [0, d * 0.4, -d * 0.4, d * 0.3, 0], transition: { duration: 0.5 } });
      }),
    [controls],
  );
  return (
    <motion.section className="stage" animate={controls}>
      {children}
    </motion.section>
  );
}

/** Full-screen canvas for particles. */
export function FxCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    fx.attach(ref.current);
    return () => fx.detach();
  }, []);
  return <canvas ref={ref} className="fx-canvas" aria-hidden="true" />;
}

export function ErrorToast() {
  const { store, actions } = useGame();
  useEffect(() => {
    if (!store.error) return;
    const timer = setTimeout(actions.dismissError, 4500);
    return () => clearTimeout(timer);
  }, [store.error, actions]);
  return (
    <AnimatePresence>
      {store.error && (
        <motion.div className="toast" role="alert" initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}>
          <span>{store.error}</span>
          <button type="button" onClick={actions.dismissError} aria-label="Dismiss">
            OK
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
