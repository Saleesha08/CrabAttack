// Fits the whole game on screens too small for the desktop layout, with no scrolling: a lobby's iframe, a laptop
// with a short window, a phone on its side, a portrait tablet. The app is laid out at a bigger size (at least
// MIN_WIDTH × MIN_HEIGHT, where the desktop layout fits) and scaled down to the screen, the way most casino games
// do. Phones held upright (up to 700px wide) keep the mobile layout. The CSS side is in game.scss (.app).

const MIN_WIDTH = 1000;
// From 640px tall the desktop layout has room for a full row of Recent rounds beside the sand.
const MIN_HEIGHT = 640;
const PHONE_WIDTH = 700;

let current = 1;

/** The app's current scale (1 when it isn't scaled), for things drawn in page pixels such as the particles. */
export const appScale = (): number => current;

/** How much to scale the app down for a screen of this size: 1 means it fits as it is. */
export function fitScale(width: number, height: number): number {
  const phoneUpright = width <= PHONE_WIDTH && height > width;
  if (phoneUpright) return 1;
  return Math.min(1, width / MIN_WIDTH, height / MIN_HEIGHT);
}

export function fitToScreen(root: HTMLElement = document.documentElement): () => void {
  const apply = () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const scale = fitScale(width, height);
    current = scale;
    if (scale < 1) {
      root.dataset.fit = 'scaled';
      root.style.setProperty('--app-scale', String(scale));
      root.style.setProperty('--app-w', `${width / scale}px`);
      root.style.setProperty('--app-h', `${height / scale}px`);
    } else {
      delete root.dataset.fit;
      for (const name of ['--app-scale', '--app-w', '--app-h']) root.style.removeProperty(name);
    }
  };
  apply();
  window.addEventListener('resize', apply);
  return () => window.removeEventListener('resize', apply);
}
