# CRAB ATTACK!

A browser crash game on a tropical beach. Place a bet, dig up crabs from nine sand holes to grow your multiplier, and cash out before you find an Angry Crab. One bet in 600 wakes the King Crab for the **KING OF THE BEACH** treasure-shell bonus, which can also be bought.

React 19, TypeScript, Vite, SCSS and Framer Motion. Effects run on a canvas particle system and sound on the Web Audio API.
- **Art:** every crab, the beach and all props are vector SVG drawn in code.
- **Sound:** all effects and music are synthesised.
- **Size:** the whole production build is about 0.7 MB.

## Run it

```bash
npm install
npm run dev        # http://localhost:5181
npm test           # maths, outcome generator, demo engine and state machine
npm run build      # production build in dist/ (relative paths: serve from any folder)
```

### Development switches (address bar)

| Parameter | Effect |
|---|---|
| `?force=crash` | Every hole is an Angry Crab |
| `?force=safe` | No Angry Crabs |
| `?force=bonus` | Every bet opens KING OF THE BEACH |
| `?force=golden` | Every safe crab is that type. Also `lucky`, `baby`, `diamond`, `pirate` |
| `?balance=500` | Start the demo wallet at this amount |
| `?gallery` | Every crab character in every mood, for checking the art |

**Keys:** Space places a bet, or cashes out during a round. 1–9 dig a hole, top-left to bottom-right.

## How it plays

- 9 holes hide 2 Angry Crabs (`board.angryCrabs`). The other 7 hold safe crabs.
- **Safe crabs:** after k safe crabs the multiplier is `fairOdds(k) × boardRtp × crab boosts`. `fairOdds(k) = C(9, k) / C(7, k)`.
- **Crab boosts:** each safe crab adds its boost: Baby ×0.88, Pirate ×1.00, Lucky ×1.05, Diamond ×1.12, Golden ×1.14. The boosts are weighted to average exactly ×1, so every way of playing returns the same RTP, whenever the player cashes out.
- **Cash out:** pays `bet × multiplier`, rounded down to the cent, capped at `maxWin`. Auto cash-out banks the round once the multiplier reaches the target. Finding all 7 safe crabs cashes out automatically.
- **KING OF THE BEACH:**
  - It triggers on the first dig of 1 bet in 600, or is bought for 25× the bet.
  - The player picks one of 5 shells. The prize is 8×, 15×, 25×, 60× or 290× the bet, with a mean of exactly 24×.
- **RTP:**
  - Whole game: 96.00%.
  - Board rounds: 92.15%, lowered to pay for the bonus.
  - Bought bonus: 96.00%.
- The tests check all of this exactly, and also by simulating a million rounds.

Every number lives in `src/game/gameConfig.ts`: bets, crash odds, crab boosts and weights, bonus odds and prizes, milestones, timings and sound levels.

## Fairness and the engine

The game logic is separate from everything on screen:

- `src/game/gameEngine.ts` is the only thing the UI talks to: `startRound`, `reveal`, `cashOut`, `buyBonus`, `openShell`.
  - Each request carries a unique `requestId`. Sending it again returns the first answer, which guards against double clicks and retries.
- `src/game/mockGameEngine.ts` is the **demo engine**. It acts like a server:
  - The whole board, and whether the bet is a bonus round, is fixed when the bet is accepted.
  - Reveals only report what is already under a hole.
  - The engine owns the balance and every payout.
  - It refuses a second round, a hole dug twice, a cash-out before the first crab or after a crash, and bets it can't cover.
  - It uses the browser's CSPRNG. **It is for demos only and must never decide real-money results.**
- `src/game/gameState.ts` is the single state machine. Its states are IDLE, BETTING, ROUND_STARTING, ACTIVE, REVEALING, CASHING_OUT, CRASHING, CRASHED, BONUS_INTRO, BONUS_ACTIVE, BONUS_RESULT and ROUND_COMPLETE.
  - Guards such as `canBet`, `canPick` and `canCashOut` block double bets, re-digs and early cash-outs.
- **The beach's ambient life is cosmetic and never hints at a hole's contents:** wandering sand lumps, peeking eyes and claws, bubbles, the scuttling crab and the coin thief. The peeking shapes are neutral sand-coloured silhouettes.

For real money, a server has to implement `GameEngine`. It must draw and store each round's outcome before the bet response, validate and settle every request itself, and keep requests idempotent by `requestId`.

## Project layout

```
src/
  game/        gameConfig, types, outcomeGenerator, multiplierCalculator, payoutCalculator,
               gameState (reducer), gameEngine (interface), mockGameEngine (demo), game.test.ts
  hooks/       useGame (controller), useGameAudio (sound + music), useAnimations (particles + shake), useCountUp
  components/  CrabCharacter, CrabHole, GameBoard, Beach, GameHeader, MultiplierDisplay, GameHud,
               BettingPanel (+ CashoutButton), GameHistory, Overlays (crash, win), BonusModal (+ BuyBonusModal),
               GameSettings (settings, rules, paytable), Stage (shake, particle canvas, errors)
  audio/       soundEngine: synthesised effects and the tropical/bonus music
  effects/     fx: canvas particles (sand, coins, sparkles, confetti, smoke) and screen shake
  settings/    sound, music, volumes, speed and reduced motion, saved in localStorage
  styles/      game.scss, board.scss, animations.scss
  dev/         CrabGallery (?gallery)
```

## Art and sound

- **Crabs:** `CrabCharacter.tsx` draws each crab from parts: body, legs, two claws with snapping fingers, eyes with eyelids, face and accessories.
  - The parts are separate groups, so `animations.scss` can bob, blink, wave, snap, dance and shake each crab on its own.
  - Animated groups carry no SVG `transform` of their own. Their parent places them, and CSS rotates them about their own origin.
- **Holes:** each hole is drawn back to front: rim, dark pit, crab clipped at the mouth, then the front lip. That's why the crabs climb out of the sand.
- **Sound:** sounds are rate-limited so repeats never get irritating. The music builds with the multiplier, switches to a darker loop for the King's bonus, and stops on a crash.
- **Reduced motion:** a Reduce motion setting, which also follows the system preference, stops the loops and most particles.

## Screens

- **Desktop:** the board in the middle, with bets, auto cash-out, BUY KING CRAB and history beside it.
- **Tablet:** the controls drop below the board.
- **Phones:** portrait-first. BET / CASH OUT is pinned to the bottom of the screen, the HUD is one row, and nothing scrolls sideways.
