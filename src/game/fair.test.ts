import { describe, expect, it } from 'vitest';
import { redraw, sha256Hex } from './fair';

/**
 * Rounds drawn by the Game Engine API's CrabFair (2026-11-24) with their revealed seeds. The browser must draw every one
 * of them again exactly, or the Provably fair tab would flag honest rounds.
 */
const SERVER_ROUNDS = [
  { serverSeed: "0660ab97e823fcf8395e2219e3fe444933717dc41e0c634fd799886a32b55b48", clientSeed: "my-lucky-seed", nonce: 5, bought: false, king: false, prize: 'cashPrize', board: ['pirate', 'golden', 'angry', 'pirate', 'angry', 'pirate', 'baby', 'baby', 'golden'] },
  { serverSeed: "f0e43698e544d554307078177125b7c26671343d4e584b1ca8f43cca1c679ee5", clientSeed: "6a5b94daa8a000c3", nonce: 4, bought: true, king: true, prize: 'treasureJackpot', board: [] },
  { serverSeed: "af9554d5588a72baae4ae8e37fd4995001420ae569e98ad0cf14a32f34a896d8", clientSeed: "6a5b94daa8a000c3", nonce: 3, bought: false, king: false, prize: 'coinShower', board: ['golden', 'baby', 'lucky', 'diamond', 'pirate', 'angry', 'lucky', 'baby', 'angry'] },
  { serverSeed: "930163c88d96fac39817d929b4249bc1b936a4714c8fac8aa35cc8942fe7d921", clientSeed: "6a5b94daa8a000c3", nonce: 2, bought: false, king: false, prize: 'cashPrize', board: ['baby', 'pirate', 'lucky', 'angry', 'baby', 'angry', 'baby', 'lucky', 'diamond'] },
  { serverSeed: "fffb16dee366dc110ff1e956c3ba4ab08aa9785b72628be4e57503e53e6efb21", clientSeed: "6a5b94daa8a000c3", nonce: 1, bought: false, king: false, prize: 'multiplierReward', board: ['pirate', 'pirate', 'pirate', 'baby', 'angry', 'baby', 'angry', 'pirate', 'golden'] },
];

describe('provably fair re-draw', () => {
  it.each(SERVER_ROUNDS)('draws nonce $nonce exactly as the server did', async (round) => {
    const draw = await redraw(round.serverSeed, round.clientSeed, round.nonce);
    expect(draw.prize).toBe(round.prize);
    if (!round.bought) {
      expect(draw.board).toEqual(round.board);
      expect(draw.king).toBe(round.king);
    }
    expect(draw.board.filter((c) => c === 'angry')).toHaveLength(2);
  });

  it('hashes like the server', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
