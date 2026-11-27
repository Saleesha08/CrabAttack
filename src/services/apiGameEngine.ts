import { applyServerLimits, GAME_CONFIG } from '../game/gameConfig';
import { EngineError, type EngineErrorCode, type GameEngine } from '../game/gameEngine';
import type {
  BonusOffer,
  BonusPrize,
  BuyBonusResult,
  CrabKind,
  FairnessView,
  FairRound,
  RevealResult,
  SafeCrabKind,
  Session,
  Settlement,
  ShellResult,
  StartRoundResult,
} from '../game/types';
import { forgetSessionToken, getSessionToken, isLobbySession } from './session';

/**
 * CRAB ATTACK on the Game Engine API (Engine Crab, game "crab-attack", api/crab). The server draws the whole round
 * when the bet is accepted, keeps it hidden until each hole is dug, and owns the balance and every payout. Every move
 * answers with the beach: the player's round as the server now sees it.
 *
 * requestId isn't sent: the server keeps one round per player, so a move can't be applied twice to a different round.
 * If the connection fails mid-move, the beach is read back, and a move that did land is carried on as if it had
 * answered. When the game opens, api/session/recover settles a round a closed tab or a dropped connection left open.
 *
 * Provably fair: every answer carries the next round's server seed hash, and the finished rounds with their seeds. The
 * hash seen before each bet is kept, so the Provably fair tab can show it was published before the bet.
 */

interface ServerPrize {
  key: BonusPrize['key'];
  label: string;
  multiplier: number;
  weight: number;
}

type ServerStatus = 'live' | 'king' | 'cashed' | 'auto' | 'cleared' | 'crashed' | 'bonus';

interface ServerRound {
  id: string;
  bet: number;
  cost: number;
  dug: number[];
  /** Every hole's crab once dug, or once the round is over; null while hidden. */
  holes: (CrabKind | null)[];
  kingHole: number | null;
  safe: number;
  multiplier: number;
  /** What cashing out now would pay; once the round is over, what it paid. */
  payout: number;
  status: ServerStatus;
  bonus: {
    stake: number;
    shells: number;
    source: 'triggered' | 'bought';
    picked: number | null;
    prize: ServerPrize | null;
    contents: ServerPrize[] | null;
  } | null;
  balance: number | null;
  /** The win was decided but the wallet credit failed; the server logged it for payment. */
  winPending: boolean;
}

interface Beach {
  round: ServerRound | null;
  fairness: { serverSeedHash: string; clientSeed: string; nonce: number };
  history: Omit<FairRound, 'announcedHash'>[];
}

interface Info {
  minBet: number;
  maxBet: number;
  maxWin: number;
  currency: string;
  crabs: { key: SafeCrabKind; factor: number }[];
}

const SERVER_CODES: Record<string, EngineErrorCode> = {
  INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
  INVALID_AMOUNT: 'INVALID_BET',
  INVALID_AUTO_CASHOUT: 'INVALID_BET',
  ROUND_IN_PLAY: 'ROUND_IN_PROGRESS',
  NO_ROUND: 'ROUND_NOT_ACTIVE',
  HOLE_TAKEN: 'HOLE_TAKEN',
  INVALID_HOLE: 'INVALID_HOLE',
  NOT_ALLOWED: 'NOTHING_TO_CASH_OUT',
};

const REASONS: Partial<Record<ServerStatus, Settlement['reason']>> = { cashed: 'cashout', auto: 'auto', cleared: 'cleared' };

const prize = (p: ServerPrize): BonusPrize => ({ key: p.key, label: p.label, multiplier: p.multiplier, weight: p.weight });

export class ApiGameEngine implements GameEngine {
  private readonly baseUrl: string;
  private balance = 0;
  private readonly factors = new Map<string, number>();
  /** The next round's server seed hash, as the server last published it. */
  private nextHash: string | null = null;
  /** Round id → the hash published before its bet. */
  private readonly announced = new Map<string, string>();

  /** @param baseUrl The API's address (VITE_API_BASE_URL). Empty means this site, where the dev server proxies /api. */
  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private async request<T>(method: 'GET' | 'POST', path: string, body?: unknown, retried = false): Promise<T> {
    const token = await getSessionToken(this.baseUrl);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new EngineError('NETWORK', 'The beach is out of reach. Check your connection and try again.', true);
    }
    if (response.ok) return (await response.json()) as T;

    if (response.status === 401) {
      // A refused request did nothing on the server. A demo player whose token lapsed gets a new one;
      // a lobby player has to come back through the lobby.
      forgetSessionToken();
      if (!retried && !isLobbySession()) return this.request<T>(method, path, body, true);
      throw new EngineError('SESSION_EXPIRED', 'Your session has expired. Reopen Crab Attack from the casino lobby.');
    }
    const problem = (await response.json().catch(() => null)) as { error?: string; code?: string } | null;
    if (problem?.code === 'INSUFFICIENT_FUNDS') throw new EngineError('INSUFFICIENT_FUNDS', 'Not enough balance for that.');
    const code = SERVER_CODES[problem?.code ?? ''];
    if (code) throw new EngineError(code, problem?.error ?? 'That move isn’t allowed right now.');
    // The wallet or the server had trouble (5xx): nothing was played.
    throw new EngineError('SERVER', problem?.error ?? 'The game server had a problem. Nothing was played; please try again.', response.status >= 500);
  }

  /** A move. If the connection fails, the beach is read back: when `landed` says the move went through, carry on. */
  private async move(path: string, body: unknown, landed: (round: ServerRound) => boolean): Promise<ServerRound> {
    let beach: Beach;
    try {
      beach = await this.request<Beach>('POST', path, body);
    } catch (error) {
      if (!(error instanceof EngineError) || error.code !== 'NETWORK') throw error;
      const now = await this.request<Beach>('GET', '/api/crab/state').catch(() => null);
      if (!now?.round || !landed(now.round)) throw error;
      beach = now;
    }
    this.nextHash = beach.fairness?.serverSeedHash ?? this.nextHash;
    const round = beach.round;
    if (!round) throw new EngineError('ROUND_NOT_ACTIVE', 'That round has ended.');
    if (round.balance !== null) this.balance = round.balance;
    return round;
  }

  private ensure(round: ServerRound, roundId: string): ServerRound {
    if (round.id !== roundId) throw new EngineError('ROUND_NOT_ACTIVE', 'That round has ended.');
    return round;
  }

  private settlement(round: ServerRound): Settlement {
    return { reason: REASONS[round.status]!, multiplier: round.multiplier, payout: round.payout, balance: this.balance, board: round.holes as CrabKind[] };
  }

  private offer(round: ServerRound): BonusOffer {
    const bonus = round.bonus!;
    return { roundId: round.id, stake: bonus.stake, shells: bonus.shells, source: bonus.source };
  }

  async getSession(): Promise<Session> {
    const info = await this.request<Info>('GET', '/api/crab/info');
    applyServerLimits(info);
    for (const crab of info.crabs) this.factors.set(crab.key, crab.factor);
    // Settles a round that a closed tab or a dropped connection left open: refunded before the first crab, cashed out
    // after it, a King opened on its first shell.
    const recovered = await this.request<{ balance: number | null; currency: string }>('POST', '/api/session/recover');
    if (recovered.balance === null) throw new EngineError('NETWORK', 'Couldn’t load your balance. Please try again.', true);
    this.balance = recovered.balance;
    // The first bet's seed hash, so it is on record before that bet.
    await this.getFairness().catch(() => null);
    return { balance: recovered.balance, currency: recovered.currency || info.currency };
  }

  async startRound({ bet, autoCashout }: { bet: number; autoCashout: number | null }): Promise<StartRoundResult> {
    const announced = this.nextHash;
    // An open round with nothing dug must be this bet: the server refuses a bet while a round is open.
    const round = await this.move('/api/crab/bet', { stake: bet, autoCashOut: autoCashout }, (r) => r.status === 'live' && r.dug.length === 0);
    if (announced) this.announced.set(round.id, announced);
    return { roundId: round.id, bet: round.bet, balance: this.balance };
  }

  async reveal({ roundId, hole }: { roundId: string; hole: number }): Promise<RevealResult> {
    const round = this.ensure(
      await this.move('/api/crab/dig', { hole }, (r) => r.id === roundId && (r.dug.includes(hole) || r.kingHole === hole)),
      roundId,
    );
    if (round.status === 'king') return { outcome: 'bonus', hole, bonus: this.offer(round) };
    if (round.status === 'crashed') return { outcome: 'angry', hole, multiplier: round.multiplier, board: round.holes as CrabKind[] };
    const crab = round.holes[hole] as SafeCrabKind;
    return {
      outcome: 'safe',
      hole,
      crab,
      factor: this.factors.get(crab) ?? GAME_CONFIG.crabs[crab].factor,
      multiplier: round.multiplier,
      revealed: round.safe,
      payout: round.payout,
      settled: REASONS[round.status] ? this.settlement(round) : null,
    };
  }

  async cashOut({ roundId }: { roundId: string }): Promise<Settlement> {
    const round = this.ensure(await this.move('/api/crab/cashout', undefined, (r) => r.id === roundId && Boolean(REASONS[r.status])), roundId);
    if (!REASONS[round.status]) throw new EngineError('ROUND_NOT_ACTIVE', 'That round has ended.');
    return this.settlement(round);
  }

  async buyBonus({ bet }: { bet: number }): Promise<BuyBonusResult> {
    const announced = this.nextHash;
    const round = await this.move('/api/crab/buy', { stake: bet }, (r) => r.status === 'king' && r.bonus?.source === 'bought');
    if (announced) this.announced.set(round.id, announced);
    return { bonus: this.offer(round), cost: round.cost, balance: this.balance };
  }

  async openShell({ roundId, shell }: { roundId: string; shell: number }): Promise<ShellResult> {
    const round = this.ensure(await this.move('/api/crab/shell', { shell }, (r) => r.id === roundId && r.status === 'bonus'), roundId);
    const bonus = round.bonus;
    if (round.status !== 'bonus' || !bonus?.prize || !bonus.contents) throw new EngineError('ROUND_NOT_ACTIVE', 'That bonus has ended.');
    return {
      roundId,
      shell: bonus.picked ?? shell,
      prize: prize(bonus.prize),
      amount: round.payout,
      shells: bonus.contents.map(prize),
      balance: this.balance,
    };
  }

  private fairness(beach: Beach): FairnessView {
    this.nextHash = beach.fairness.serverSeedHash;
    return {
      next: { ...beach.fairness },
      rounds: beach.history.map((r) => ({ ...r, announcedHash: this.announced.get(r.id) })),
    };
  }

  async getFairness(): Promise<FairnessView> {
    return this.fairness(await this.request<Beach>('GET', '/api/crab/state'));
  }

  async setClientSeed(clientSeed: string): Promise<FairnessView> {
    return this.fairness(await this.request<Beach>('POST', '/api/crab/seed', { clientSeed }));
  }
}
