import { appScale } from '../fitToScreen';
import { getSettings } from '../settings/settings';

export type ParticleKind = 'sand' | 'coin' | 'gold' | 'sparkle' | 'confetti' | 'smoke';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  spin: number;
  angle: number;
  color: string;
  gravity: number;
}

const SAND = ['#f6d58c', '#e8b860', '#fff0c4', '#d9a24a'];
const GOLD = ['#ffd84a', '#ffbe1a', '#fff3a6'];
const CONFETTI = ['#ff5a5f', '#ffd34a', '#2ec4b6', '#3a86ff', '#ff8fd0', '#8ce99a'];
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

/**
 * One full-screen canvas of particles: sand bursts, coins, sparkles, confetti and smoke. Effects start at page
 * pixels (so they can start at any element), but the particles live in the app's own pixels: when the app is
 * scaled down to fit a small screen (fitToScreen.ts), they shrink and slow with it. It only animates while
 * particles are alive.
 */
class ParticleSystem {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private particles: Particle[] = [];
  private frame: number | null = null;
  private last = 0;
  private dpr = 1;

  attach(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.resize();
  }

  detach(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.canvas = null;
    this.ctx = null;
    this.particles = [];
  }

  resize(): void {
    if (!this.canvas) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(window.innerWidth * this.dpr);
    this.canvas.height = Math.round(window.innerHeight * this.dpr);
  }

  /** count is scaled down when the player asked for less motion. */
  burst(kind: ParticleKind, x: number, y: number, count: number, power = 1): void {
    if (!this.ctx) return;
    const n = Math.round(count * (getSettings().reducedMotion ? 0.25 : 1));
    const scale = appScale();
    for (let i = 0; i < n; i++) {
      const angle = kind === 'smoke' ? -Math.PI / 2 + (Math.random() - 0.5) * 1.2 : Math.random() * Math.PI * 2;
      const speed = (kind === 'smoke' ? 40 : 160 + Math.random() * 380) * power;
      const up = kind === 'sand' || kind === 'coin' || kind === 'gold' ? -260 * power : 0;
      this.particles.push({
        kind,
        x: x / scale,
        y: y / scale,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * (kind === 'sand' ? 0.6 : 1) + up * Math.random(),
        life: 0,
        max: kind === 'smoke' ? 1.2 + Math.random() * 0.6 : kind === 'confetti' ? 2.6 : 0.9 + Math.random() * 0.8,
        size: kind === 'coin' ? 9 + Math.random() * 6 : kind === 'smoke' ? 14 + Math.random() * 12 : kind === 'confetti' ? 5 + Math.random() * 4 : 2 + Math.random() * 3.5,
        spin: (Math.random() - 0.5) * 14,
        angle: Math.random() * Math.PI * 2,
        color: kind === 'sand' ? pick(SAND) : kind === 'confetti' ? pick(CONFETTI) : kind === 'smoke' ? '#ece6e6' : pick(GOLD),
        gravity: kind === 'smoke' ? -30 : kind === 'confetti' ? 220 : kind === 'sparkle' ? 0 : 900,
      });
    }
    this.start();
  }

  /** Coins falling from the top of the screen. */
  rain(kind: 'coin' | 'confetti', count: number): void {
    if (!this.ctx) return;
    const n = Math.round(count * (getSettings().reducedMotion ? 0.25 : 1));
    const scale = appScale();
    for (let i = 0; i < n; i++) {
      this.particles.push({
        kind,
        x: (Math.random() * window.innerWidth) / scale,
        y: -20 - (Math.random() * window.innerHeight * 0.5) / scale,
        vx: (Math.random() - 0.5) * 80,
        vy: 120 + Math.random() * 200,
        life: 0,
        max: 3.2,
        size: kind === 'coin' ? 10 + Math.random() * 7 : 6 + Math.random() * 4,
        spin: (Math.random() - 0.5) * 10,
        angle: Math.random() * Math.PI * 2,
        color: kind === 'coin' ? pick(GOLD) : pick(CONFETTI),
        gravity: kind === 'coin' ? 380 : 120,
      });
    }
    this.start();
  }

  private start(): void {
    if (this.frame !== null) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number): void => {
    const ctx = this.ctx;
    if (!ctx || !this.canvas) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const zoom = this.dpr * appScale();
    ctx.setTransform(zoom, 0, 0, zoom, 0, 0);

    this.particles = this.particles.filter((p) => (p.life += dt) < p.max);
    for (const p of this.particles) {
      p.vy += p.gravity * dt;
      p.vx *= 1 - (p.kind === 'confetti' ? 1.2 : 0.4) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      const fade = Math.min(1, (p.max - p.life) / 0.35);
      ctx.globalAlpha = Math.max(0, fade);
      this.draw(ctx, p);
    }
    ctx.globalAlpha = 1;
    this.frame = this.particles.length ? requestAnimationFrame(this.tick) : null;
    if (!this.particles.length) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  };

  private draw(ctx: CanvasRenderingContext2D, p: Particle): void {
    switch (p.kind) {
      case 'coin': {
        const w = Math.abs(Math.cos(p.angle)) * p.size + 1.5;
        ctx.fillStyle = '#b97800';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 1.5, w, p.size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, w, p.size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,90,0,0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, w * 0.65, p.size * 0.65, 0, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'sparkle': {
        const s = p.size * 2.2 * (1 - p.life / p.max) + 1;
        ctx.fillStyle = '#fffbe0';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? s : s * 0.3;
          const a = p.angle + (i * Math.PI) / 4;
          ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
        }
        ctx.fill();
        break;
      }
      case 'confetti':
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 + Math.abs(Math.sin(p.angle)) * p.size * 0.6);
        ctx.restore();
        break;
      case 'smoke': {
        const r = p.size * (0.6 + p.life / p.max);
        ctx.globalAlpha *= 0.55;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      default:
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    }
  }
}

export const fx = new ParticleSystem();

/** Centre of an element in page pixels, for starting effects at it. */
export function centreOf(el: Element | null): { x: number; y: number } {
  if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

type ShakeListener = (strength: number) => void;
const shakeListeners = new Set<ShakeListener>();

/** Shakes the game stage (GameStage listens). */
export function shakeScreen(strength = 1): void {
  if (getSettings().reducedMotion) return;
  shakeListeners.forEach((listener) => listener(strength));
}

export function onShake(listener: ShakeListener): () => void {
  shakeListeners.add(listener);
  return () => shakeListeners.delete(listener);
}
