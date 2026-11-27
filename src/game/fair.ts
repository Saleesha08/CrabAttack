import { GAME_CONFIG } from './gameConfig';
import type { BonusPrizeKey, CrabKind, FairRound, SafeCrabKind } from './types';

/**
 * Provably fair, checked in the browser. The Game Engine API draws each round from a secret server seed whose SHA-256
 * it shows before the bet, the player's client seed and a nonce, and reveals the seed when the round ends. This is the
 * server's recipe (CrabFair in Domain/Crab/Crab.cs), so any finished round can be drawn again here and compared.
 *
 * With Mac(label) = HMAC-SHA256(key: serverSeed, message: "clientSeed:nonce:label") and
 * Pick(mac, n) = (the first 8 bytes of mac as a big-endian integer, shifted right 12 bits, × n) >> 52:
 *   Crab under hole h:  the crab whose weight range holds Pick(Mac("crab:h"), 100), in the order below.
 *   Angry Crabs:        order = [0..8]; for i = 0, 1: j = i + Pick(Mac("angry:i"), 9 − i), swap order[i] and
 *                       order[j]; the Angry Crabs replace the crabs under order[0] and order[1].
 *   King:               Pick(Mac("king"), 600) = 0. A bought King is always a King.
 *   Prize:              the prize whose weight range holds Pick(Mac("prize"), 100); decoys from Mac("decoy:0…3").
 */

/** The server lists the safe crabs in this order; a draw falls into their weight ranges in this order. */
const CRAB_ORDER: readonly SafeCrabKind[] = ['baby', 'pirate', 'lucky', 'diamond', 'golden'];

const text = new TextEncoder();

/** True where the browser offers Web Crypto (https, or localhost). */
export const canVerify = (): boolean => Boolean(globalThis.crypto?.subtle);

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', text.encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function pick(mac: Uint8Array, n: number): number {
  const top = new DataView(mac.buffer, mac.byteOffset, 8).getBigUint64(0) >> 12n;
  return Number((top * BigInt(n)) >> 52n);
}

function weighted<T>(mac: Uint8Array, items: readonly T[], weight: (item: T) => number): T {
  let roll = pick(mac, items.reduce((sum, item) => sum + weight(item), 0));
  for (const item of items) {
    roll -= weight(item);
    if (roll < 0) return item;
  }
  return items[items.length - 1];
}

export interface FairDraw {
  board: CrabKind[];
  king: boolean;
  prize: BonusPrizeKey;
  decoys: BonusPrizeKey[];
}

/** Draws a round again from its seeds, exactly as the server did. */
export async function redraw(serverSeed: string, clientSeed: string, nonce: number): Promise<FairDraw> {
  const key = await crypto.subtle.importKey('raw', text.encode(serverSeed), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = async (label: string) => new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(`${clientSeed}:${nonce}:${label}`)));
  const { holes, angryCrabs } = GAME_CONFIG.board;

  const board: CrabKind[] = [];
  for (let h = 0; h < holes; h++) board.push(weighted(await mac(`crab:${h}`), CRAB_ORDER, (c) => GAME_CONFIG.crabs[c].weight));
  const order = Array.from({ length: holes }, (_, i) => i);
  for (let i = 0; i < angryCrabs; i++) {
    const j = i + pick(await mac(`angry:${i}`), holes - i);
    [order[i], order[j]] = [order[j], order[i]];
    board[order[i]] = 'angry';
  }

  const prizes = GAME_CONFIG.bonus.prizes;
  const king = pick(await mac('king'), Math.round(1 / GAME_CONFIG.bonus.triggerChance)) === 0;
  const prize = weighted(await mac('prize'), prizes, (p) => p.weight).key;
  const decoys: BonusPrizeKey[] = [];
  for (let i = 0; i < GAME_CONFIG.bonus.shells - 1; i++) decoys.push(weighted(await mac(`decoy:${i}`), prizes, (p) => p.weight).key);
  return { board, king, prize, decoys };
}

export interface RoundCheck {
  /** SHA-256(serverSeed) equals the hash. */
  hash: boolean;
  /** The hash is the one the game showed before the bet; undefined when this visit didn't see it. */
  announced?: boolean;
  /** The board drawn again equals the board played (board rounds). */
  board?: boolean;
  /** Whether the King was drawn, as played (board rounds). */
  king?: boolean;
  /** The King's prize drawn again equals the prize paid (King rounds). */
  prize?: boolean;
  draw: FairDraw;
  /** Every check passed. */
  ok: boolean;
}

/** Checks a finished round: its seed against its hash, and every result against a fresh draw from its seeds. */
export async function checkRound(round: FairRound): Promise<RoundCheck> {
  const [hash, draw] = await Promise.all([sha256Hex(round.serverSeed), redraw(round.serverSeed, round.clientSeed, round.nonce)]);
  const check: RoundCheck = { hash: hash === round.serverSeedHash.toLowerCase(), draw, ok: false };
  if (round.announcedHash) check.announced = round.announcedHash.toLowerCase() === round.serverSeedHash.toLowerCase();
  if (!round.bought) {
    check.board = draw.board.length === round.board.length && draw.board.every((crab, i) => crab === round.board[i]);
    check.king = draw.king === round.king;
  }
  if (round.status === 'bonus') check.prize = draw.prize === round.prize;
  check.ok = [check.hash, check.announced, check.board, check.king, check.prize].every((v) => v !== false);
  return check;
}
