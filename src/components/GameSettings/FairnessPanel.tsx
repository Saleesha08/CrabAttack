import { useEffect, useState } from 'react';
import { canVerify, checkRound, type RoundCheck } from '../../game/fair';
import { GAME_CONFIG } from '../../game/gameConfig';
import { canEditBet } from '../../game/gameState';
import { formatMoney } from '../../game/payoutCalculator';
import type { CrabKind, FairnessView, FairRound } from '../../game/types';
import { useGame } from '../../hooks/useGame';

const SHORT: Record<CrabKind, string> = { angry: 'Angry', baby: 'Baby', pirate: 'Pirate', lucky: 'Lucky', diamond: 'Diamond', golden: 'Golden' };
const prizeOf = (key: string) => GAME_CONFIG.bonus.prizes.find((p) => p.key === key);
const holeList = (holes: number[]) => holes.map((h) => h + 1).join(' and ');

function randomSeed(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function Value({ label, value }: { label: string; value: string }) {
  return (
    <div className="fair__value">
      <span className="fair__label">{label}</span>
      <code>{value}</code>
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: string }) {
  return <p className={`fair__check fair__check--${ok ? 'ok' : 'bad'}`}>{`${ok ? '✓' : '✗'} ${children}`}</p>;
}

/** The board drawn again from the seeds, holes numbered 1–9 like the keys; the holes dug are marked in order. */
function MiniBoard({ board, round }: { board: CrabKind[]; round: FairRound }) {
  return (
    <div className="fair__board" role="img" aria-label="The board drawn again from the seeds">
      {board.map((crab, h) => {
        const dug = round.dug.indexOf(h);
        return (
          <span key={h} className="fair__hole" data-crab={crab} data-dug={dug >= 0 || round.kingHole === h}>
            <small>{h + 1}</small>
            {round.kingHole === h ? 'King' : SHORT[crab]}
            {dug >= 0 && <em>{`dig ${dug + 1}`}</em>}
          </span>
        );
      })}
    </div>
  );
}

function outcome(round: FairRound, currency: string): string {
  if (round.status === 'bonus') {
    const prize = prizeOf(round.prize);
    return `King: ${prize?.label ?? round.prize} ${round.multiplier}×`;
  }
  if (round.status === 'crashed') return 'Angry Crab';
  return `Won ${formatMoney(round.payout, currency)} (${round.multiplier.toFixed(2)}×)`;
}

function RoundProof({ round, check, open, currency }: { round: FairRound; check?: RoundCheck; open: boolean; currency: string }) {
  const time = new Date(round.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const angry = check ? check.draw.board.flatMap((c, h) => (c === 'angry' ? [h] : [])) : [];
  const prize = prizeOf(round.prize);
  return (
    <details className="fair__round" open={open}>
      <summary>
        <span className="fair__time">{time}</span>
        <span>{round.bought ? `Bought King ${formatMoney(round.cost, currency)}` : `Bet ${formatMoney(round.bet, currency)}`}</span>
        <span className="fair__result">{outcome(round, currency)}</span>
        <span className="fair__mark" data-ok={check ? check.ok : undefined} aria-label={check ? (check.ok ? 'Verified' : 'Check failed') : 'Checking'}>
          {check ? (check.ok ? '✓' : '✗') : '…'}
        </span>
      </summary>
      <Value label="Server seed hash (shown before the bet)" value={round.serverSeedHash} />
      <Value label="Server seed (revealed after the round)" value={round.serverSeed} />
      <Value label="Client seed" value={round.clientSeed} />
      <Value label="Nonce" value={String(round.nonce)} />
      {check && (
        <>
          <Check ok={check.hash}>{check.hash ? 'The SHA-256 of the server seed matches its hash.' : 'The SHA-256 of the server seed does not match its hash.'}</Check>
          {check.announced !== undefined && (
            <Check ok={check.announced}>{check.announced ? 'This hash was shown before you bet.' : 'This hash is not the one shown before you bet.'}</Check>
          )}
          {check.board !== undefined && (
            <Check ok={check.board}>
              {check.board
                ? `Drawn again from the seeds, the board is the same: Angry Crabs under holes ${holeList(angry)}.`
                : 'Drawn again from the seeds, the board is different from the one played.'}
            </Check>
          )}
          {check.king !== undefined && (
            <Check ok={check.king}>
              {check.king ? (round.king ? 'The King was drawn for this bet, as played.' : 'No King was drawn for this bet, as played.') : 'The King draw does not match the round.'}
            </Check>
          )}
          {check.prize !== undefined && (
            <Check ok={check.prize}>
              {check.prize ? `The King’s prize, drawn again: ${prize?.label ?? round.prize} (${prize?.multiplier ?? round.multiplier}×), as paid.` : 'The King’s prize drawn again is not the one paid.'}
            </Check>
          )}
          {!round.bought && <MiniBoard board={check.draw.board} round={round} />}
        </>
      )}
    </details>
  );
}

/** The Provably fair tab: the next round's commitment, the client seed, and every finished round checked in the browser. */
export function FairnessPanel() {
  const { store, actions } = useGame();
  const [view, setView] = useState<FairnessView | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'demo' | 'failed'>('loading');
  const [checks, setChecks] = useState(() => new Map<string, RoundCheck>());
  const [seed, setSeed] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const between = canEditBet(store);

  // Read again after every round, so the next round's hash and the list are current.
  useEffect(() => {
    let alive = true;
    actions.loadFairness().then(
      (fairness) => {
        if (!alive) return;
        setView(fairness);
        setStatus(fairness ? 'ready' : 'demo');
        if (fairness) setSeed((current) => current || fairness.next.clientSeed);
      },
      () => alive && setStatus('failed'),
    );
    return () => {
      alive = false;
    };
  }, [actions, store.history.length]);

  useEffect(() => {
    if (!view || !canVerify()) return;
    let alive = true;
    void Promise.all(view.rounds.map(async (round) => [round.id, await checkRound(round)] as const)).then((results) => {
      if (alive) setChecks(new Map(results));
    });
    return () => {
      alive = false;
    };
  }, [view]);

  const save = async (value: string) => {
    setSaving(true);
    setMessage(null);
    try {
      const next = await actions.setClientSeed(value.trim());
      setView(next);
      setSeed(next.next.clientSeed);
      setMessage({ ok: true, text: 'Saved. Your next rounds use this client seed.' });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Couldn’t save the client seed.' });
    } finally {
      setSaving(false);
    }
  };

  const trimmed = seed.trim();
  const seedValid = trimmed.length >= 1 && trimmed.length <= 64;

  return (
    <div className="fair">
      <p className="rules__note">
        Before every bet the game server commits to a secret <strong>server seed</strong> by showing its SHA-256 hash. Your
        round is drawn from that seed, your <strong>client seed</strong> and a <strong>nonce</strong> (the round’s number):
        where the two Angry Crabs hide, every other crab, whether the King rises, and his prize. When the round ends the seed is
        revealed, and your browser hashes it and draws the round again, so you can see nothing changed after you bet.
      </p>

      {status === 'demo' ? (
        <p className="fair__empty">This demo draws its rounds in your browser, so there are no server seeds to check. Rounds played on the game server can be checked here.</p>
      ) : (
        <>
          <h3>Next round</h3>
          {view ? (
            <>
              <Value label="Server seed hash" value={view.next.serverSeedHash} />
              <Value label="Nonce" value={String(view.next.nonce)} />
              <form
                className="fair__seed"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (seedValid && between && !saving) void save(trimmed);
                }}
              >
                <label className="fair__label" htmlFor="client-seed">
                  Client seed
                </label>
                <div className="fair__seed-row">
                  <input id="client-seed" value={seed} maxLength={64} spellCheck={false} autoComplete="off" onChange={(e) => setSeed(e.target.value)} disabled={!between || saving} />
                  <button type="button" className="modal__button modal__button--ghost" onClick={() => setSeed(randomSeed())} disabled={!between || saving}>
                    New
                  </button>
                  <button type="submit" className="modal__button" disabled={!between || saving || !seedValid || trimmed === view.next.clientSeed}>
                    Save
                  </button>
                </div>
                {!between && <p className="fair__hint">The client seed can be changed between rounds.</p>}
                {message && <p className={`fair__hint fair__hint--${message.ok ? 'ok' : 'bad'}`}>{message.text}</p>}
              </form>
            </>
          ) : (
            <p className="fair__empty">{status === 'failed' ? 'Couldn’t reach the game server.' : 'Loading…'}</p>
          )}

          <h3>Your rounds</h3>
          {!canVerify() && <p className="fair__empty">This browser can only check rounds on a secure (https) page.</p>}
          {view && view.rounds.length === 0 ? (
            <p className="fair__empty">Finish a round and its seeds appear here, checked.</p>
          ) : (
            view?.rounds.map((round, i) => <RoundProof key={round.id} round={round} check={checks.get(round.id)} open={i === 0} currency={store.currency} />)
          )}

          <details className="fair__how">
            <summary>How to check a round yourself</summary>
            <ol className="rules__steps">
              <li>Hash the server seed with SHA-256 (as text). It must equal the hash shown before the bet.</li>
              <li>
                Mac(label) is HMAC-SHA256 with the server seed as key and <code>clientSeed:nonce:label</code> as message. Pick(mac, n)
                takes its first 8 bytes as a big-endian number, drops the last 12 bits, multiplies by n and drops the last 52 bits.
              </li>
              <li>
                Hole h (0–8) holds the crab whose weight range contains Pick(Mac("crab:h"), 100): Baby 30, Pirate 30, Lucky 20,
                Diamond 10, Golden 10, in that order.
              </li>
              <li>
                Angry Crabs: start from holes [0…8]; for i = 0 and 1 swap place i with place i + Pick(Mac("angry:i"), 9 − i). The
                Angry Crabs are under places 0 and 1.
              </li>
              <li>The King rises when Pick(Mac("king"), 600) is 0. His prize is Pick(Mac("prize"), 100) over the prize weights 40, 30, 18, 10, 2.</li>
            </ol>
            <p className="rules__note">Holes are numbered 1–9 above, left to right and top to bottom. The server keeps your last 50 rounds of this session.</p>
          </details>
        </>
      )}
    </div>
  );
}

