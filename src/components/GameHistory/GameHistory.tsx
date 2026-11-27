import { AnimatePresence, motion } from "framer-motion";
import { formatMultiplier } from "../../game/multiplierCalculator";
import { formatMoney } from "../../game/payoutCalculator";
import { useGame } from "../../hooks/useGame";

export function GameHistory() {
  const { store } = useGame();
  return (
    <section className="history" aria-label="Recent rounds">
      <div className="history__head">
        <h2 className="history__title">Recent rounds</h2>
        <span className="history__note">Every round is independent</span>
      </div>
      <div className="history__body">
        {store.history.length === 0 ? (
          <p className="history__empty">Your rounds will wash up here.</p>
        ) : (
          <ol className="history__chips" data-testid="history">
            <AnimatePresence initial={false}>
              {store.history.map((h) => (
                <motion.li
                  key={h.id}
                  layout
                  className="chip"
                  data-kind={h.kind}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  title={
                    h.kind === "crash"
                      ? `Crashed at ${formatMultiplier(h.multiplier)}`
                      : `Won ${formatMoney(h.payout, store.currency)}`
                  }
                >
                  {h.kind === "crash" ? (
                    <>
                      <span className="chip__main">CRASH</span>
                      <span className="chip__sub">
                        {formatMultiplier(h.multiplier)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="chip__main">
                        {h.kind === "bonus" && (
                          <span className="chip__crown" aria-hidden="true" />
                        )}
                        {formatMultiplier(h.multiplier)}
                      </span>
                      <span className="chip__sub">
                        {h.kind === "bonus" ? "King" : "Win"}
                      </span>
                    </>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        )}
      </div>
    </section>
  );
}
