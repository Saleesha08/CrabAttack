import { GAME_CONFIG } from '../game/gameConfig';
import { getSettings, subscribeSettings, type Settings } from '../settings/settings';

export type SoundId =
  | 'click'
  | 'dig'
  | 'pop'
  | 'scuttle'
  | 'snap'
  | 'coin'
  | 'tick'
  | 'shake'
  | 'crash'
  | 'cashout'
  | 'chest'
  | 'roar'
  | 'bonusWin'
  | 'whoosh';

export type MusicMode = 'beach' | 'bonus' | 'off';

/** Some sounds may repeat sooner than others before they get annoying. */
const MIN_GAP_MS: Partial<Record<SoundId, number>> = { scuttle: 450, shake: 300, coin: 60, tick: 60 };

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/**
 * All sound is synthesised with the Web Audio API: no files to download. Effects go through one bus and
 * the music through another, so each has its own volume. Nothing plays until the player's first tap
 * or key press (browsers block audio before that).
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private music: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private lastPlayed = new Map<SoundId, number>();
  private settings: Settings = getSettings();

  private mode: MusicMode = 'off';
  private intensity = 0;
  private step = 0;
  private nextNoteAt = 0;
  private scheduler: number | null = null;

  constructor() {
    subscribeSettings(() => {
      this.settings = getSettings();
      this.applyVolumes();
    });
  }

  /** Call from a user gesture. Safe to call often. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.connect(this.master);
      this.music = this.ctx.createGain();
      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.value = 5200;
      this.music.connect(warmth).connect(this.master);
      this.noise = this.makeNoise(this.ctx);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.ensureScheduler();
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master || !this.sfx || !this.music) return;
    const now = this.ctx.currentTime;
    const s = this.settings;
    this.master.gain.setTargetAtTime(s.muted ? 0 : GAME_CONFIG.sound.master, now, 0.05);
    this.sfx.gain.setTargetAtTime(s.sfxVolume, now, 0.05);
    this.music.gain.setTargetAtTime(s.musicOn && this.mode !== 'off' ? s.musicVolume * 0.55 : 0, now, 0.4);
  }

  // ---------- Building blocks ----------

  private tone(o: { freq: number; to?: number; dur: number; type?: OscillatorType; gain?: number; at?: number; attack?: number; bus?: GainNode | null }): void {
    const ctx = this.ctx;
    const bus = o.bus ?? this.sfx;
    if (!ctx || !bus) return;
    const start = ctx.currentTime + (o.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(o.freq, start);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, start + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, start + (o.attack ?? 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, start + o.dur);
    osc.connect(g).connect(bus);
    osc.start(start);
    osc.stop(start + o.dur + 0.02);
  }

  private hiss(o: { dur: number; type?: BiquadFilterType; from: number; to?: number; q?: number; gain?: number; at?: number; bus?: GainNode | null }): void {
    const ctx = this.ctx;
    const bus = o.bus ?? this.sfx;
    if (!ctx || !bus || !this.noise) return;
    const start = ctx.currentTime + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type ?? 'bandpass';
    filter.Q.value = o.q ?? 1;
    filter.frequency.setValueAtTime(o.from, start);
    if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, start + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(o.gain ?? 0.3, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + o.dur);
    src.connect(filter).connect(g).connect(bus);
    src.start(start, Math.random());
    src.stop(start + o.dur + 0.02);
  }

  // ---------- Effects ----------

  /** pitch 0–1 raises tick and coin sounds as the multiplier climbs. */
  play(id: SoundId, pitch = 0): void {
    if (!this.ctx || this.settings.muted || this.ctx.state !== 'running') return;
    const now = performance.now();
    const gap = MIN_GAP_MS[id] ?? GAME_CONFIG.sound.minRepeatMs;
    if (now - (this.lastPlayed.get(id) ?? -Infinity) < gap) return;
    this.lastPlayed.set(id, now);

    switch (id) {
      case 'click':
        this.tone({ freq: 880, to: 560, dur: 0.06, gain: 0.12 });
        break;
      case 'dig':
        this.hiss({ dur: 0.28, from: 1400, to: 320, q: 0.8, gain: 0.35 });
        this.hiss({ dur: 0.12, from: 2600, to: 900, q: 2, gain: 0.15, at: 0.12 });
        break;
      case 'pop':
        this.tone({ freq: 260, to: 980, dur: 0.14, gain: 0.32 });
        this.tone({ freq: 1400, dur: 0.05, type: 'triangle', gain: 0.08, at: 0.1 });
        break;
      case 'scuttle':
        for (let i = 0; i < 5; i++) this.hiss({ dur: 0.025, type: 'highpass', from: 3200, gain: 0.12, at: i * 0.045 });
        break;
      case 'snap':
        for (const at of [0, 0.16]) {
          this.hiss({ dur: 0.05, type: 'highpass', from: 2500, gain: 0.4, at });
          this.tone({ freq: 1500, to: 600, dur: 0.06, type: 'square', gain: 0.06, at });
        }
        break;
      case 'coin':
        this.tone({ freq: 1318 * (1 + pitch * 0.25), dur: 0.08, type: 'square', gain: 0.06 });
        this.tone({ freq: 1760 * (1 + pitch * 0.25), dur: 0.26, type: 'square', gain: 0.06, at: 0.07 });
        this.tone({ freq: 3520, dur: 0.18, gain: 0.03, at: 0.07 });
        break;
      case 'tick': {
        const f = 520 + pitch * 900;
        this.tone({ freq: f, to: f * 1.5, dur: 0.16, type: 'triangle', gain: 0.18 });
        this.tone({ freq: f * 2, dur: 0.12, gain: 0.05, at: 0.05 });
        break;
      }
      case 'shake':
        this.hiss({ dur: 0.55, type: 'lowpass', from: 160, q: 2, gain: 0.5 });
        this.tone({ freq: 55, to: 42, dur: 0.5, gain: 0.25 });
        break;
      case 'crash':
        this.hiss({ dur: 0.7, type: 'lowpass', from: 900, to: 120, gain: 0.5 });
        this.tone({ freq: 420, to: 70, dur: 0.9, type: 'sawtooth', gain: 0.16 });
        // The "wah-wah-waaah" of a sad trombone.
        [349, 330, 311, 294].forEach((f, i) => this.tone({ freq: f / 2, to: i === 3 ? f / 2.4 : undefined, dur: i === 3 ? 0.9 : 0.32, type: 'sawtooth', gain: 0.12, at: 0.55 + i * 0.32 }));
        break;
      case 'cashout':
        [72, 76, 79, 84, 88].forEach((n, i) => this.tone({ freq: midi(n), dur: 0.35, type: 'triangle', gain: 0.18, at: i * 0.07 }));
        this.play('coin', 0.5);
        break;
      case 'chest':
        this.tone({ freq: 110, to: 190, dur: 0.35, type: 'sawtooth', gain: 0.07 });
        this.hiss({ dur: 0.3, from: 600, to: 300, q: 4, gain: 0.2 });
        [88, 91, 96].forEach((n, i) => this.tone({ freq: midi(n), dur: 0.6, gain: 0.08, at: 0.3 + i * 0.08 }));
        break;
      case 'roar':
        this.tone({ freq: 92, to: 58, dur: 1.3, type: 'sawtooth', gain: 0.32, attack: 0.08 });
        this.tone({ freq: 138, to: 80, dur: 1.2, type: 'sawtooth', gain: 0.16, attack: 0.1 });
        this.hiss({ dur: 1.2, type: 'lowpass', from: 700, to: 200, gain: 0.35 });
        break;
      case 'bonusWin':
        [72, 76, 79, 84].forEach((n, i) => this.tone({ freq: midi(n), dur: i === 3 ? 1.1 : 0.22, type: 'triangle', gain: 0.2, at: i * 0.13 }));
        [84, 88, 91].forEach((n) => this.tone({ freq: midi(n), dur: 1.2, gain: 0.06, at: 0.4 }));
        this.hiss({ dur: 1.2, type: 'highpass', from: 7000, gain: 0.05, at: 0.4 });
        break;
      case 'whoosh':
        this.hiss({ dur: 0.35, from: 300, to: 2600, q: 1.5, gain: 0.25 });
        break;
    }
  }

  // ---------- Music ----------

  /** beach: light tropical loop that builds with intensity (0–3). bonus: dramatic. off: fades out. */
  setMusic(mode: MusicMode, intensity = this.intensity): void {
    const changed = mode !== this.mode;
    this.mode = mode;
    this.intensity = Math.max(0, Math.min(3, intensity));
    if (changed) this.step = 0;
    this.applyVolumes();
    this.ensureScheduler();
  }

  private ensureScheduler(): void {
    if (this.scheduler !== null || !this.ctx) return;
    this.nextNoteAt = this.ctx.currentTime + 0.1;
    this.scheduler = window.setInterval(() => this.schedule(), 25);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.mode === 'off') {
      this.nextNoteAt = ctx.currentTime + 0.1;
      return;
    }
    const bpm = this.mode === 'bonus' ? 94 : 104 + this.intensity * 7;
    const sixteenth = 60 / bpm / 4;
    while (this.nextNoteAt < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextNoteAt - ctx.currentTime);
      this.step = (this.step + 1) % 64;
      this.nextNoteAt += sixteenth;
    }
  }

  private playStep(step: number, at: number): void {
    const bus = this.music;
    if (!bus || this.settings.muted || !this.settings.musicOn) return;
    const bar = Math.floor(step / 16);
    const s = step % 16;
    if (this.mode === 'bonus') {
      const roots = [57, 53, 55, 52]; // Am F G E
      const root = roots[bar];
      if ([0, 3, 6, 10, 12].includes(s)) this.tone({ freq: midi(root - 12), to: midi(root - 24), dur: 0.3, gain: 0.32, at, bus });
      if (s === 0) [0, 3, 7].forEach((i) => this.tone({ freq: midi(root + i), dur: 1.9, type: 'sawtooth', gain: 0.035, attack: 0.25, at, bus }));
      if (s % 4 === 2) this.hiss({ dur: 0.05, type: 'highpass', from: 6000, gain: 0.05, at, bus });
      if (s === 8 || s === 14) this.tone({ freq: midi(root + 12 + (s === 14 ? 7 : 3)), dur: 0.4, type: 'triangle', gain: 0.07, at, bus });
      return;
    }
    // Beach: C – Am – F – G on steel drum, bass and shaker.
    const chords = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]];
    const chord = chords[bar];
    const level = this.intensity;
    if ([0, 6, 8, 14].includes(s)) this.tone({ freq: midi(chord[0] - 24), dur: 0.26, type: 'triangle', gain: 0.22, at, bus });
    const melodySteps = level >= 2 ? [0, 3, 6, 8, 10, 12, 14] : [0, 3, 6, 10, 12];
    if (melodySteps.includes(s)) {
      const note = chord[(Math.floor(s / 2) + bar) % 3] + 12 + (s === 12 && level >= 1 ? 2 : 0);
      this.steelDrum(midi(note), at, 0.09);
    }
    if (level >= 1 && s % 2 === 0) this.hiss({ dur: 0.04, type: 'highpass', from: 7000, gain: s % 4 === 0 ? 0.05 : 0.03, at, bus });
    if (level >= 2 && (s === 0 || s === 8)) this.tone({ freq: 120, to: 45, dur: 0.18, gain: 0.35, at, bus });
    if (level >= 2 && (s === 4 || s === 12)) this.hiss({ dur: 0.1, from: 1800, q: 0.8, gain: 0.08, at, bus });
    if (level >= 3 && s % 2 === 1) this.steelDrum(midi(chord[s % 3] + 24), at, 0.04);
  }

  private steelDrum(freq: number, at: number, gain: number): void {
    const bus = this.music;
    this.tone({ freq, to: freq * 0.995, dur: 0.42, type: 'sine', gain, at, bus });
    this.tone({ freq: freq * 2.76, dur: 0.18, type: 'sine', gain: gain * 0.25, at, bus });
    this.tone({ freq: freq * 2, dur: 0.25, type: 'triangle', gain: gain * 0.3, at, bus });
  }
}

export const sound = new SoundEngine();
