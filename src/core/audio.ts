// Crisp Web Audio API wooden chess sound synthesizer (zero external MP3 dependency)
export type SoundEvent =
  | 'move'
  | 'capture'
  | 'castle'
  | 'check'
  | 'promote'
  | 'gameEnd'
  | 'puzzleCorrect'
  | 'puzzleWrong'
  | 'notify';

export const SOUND_EVENTS: SoundEvent[] = [
  'move',
  'capture',
  'castle',
  'check',
  'promote',
  'gameEnd',
  'puzzleCorrect',
  'puzzleWrong',
  'notify',
];

class ChessAudioEngine {
  private ctx: AudioContext | null = null;
  private customBuffers = new Map<SoundEvent, AudioBuffer>();
  public enabled = true;
  public volume = 0.7;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playWoodTap(ctx: AudioContext, freq: number, gainPeak: number, delay = 0, duration = 0.065) {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.34, t + duration);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 1.4, t);
    filter.Q.setValueAtTime(1.6, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainPeak * this.volume, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.02);

    // Subtle wooden attack click noise
    const bufferSize = Math.floor(ctx.sampleRate * 0.022);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'highpass';
    nFilter.frequency.setValueAtTime(800, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gainPeak * 0.25 * this.volume, t);
    nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);

    noise.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(t);
  }

  private playTone(ctx: AudioContext, freq: number, gainPeak: number, delay: number, duration: number, type: OscillatorType = 'sine') {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(gainPeak * this.volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    return this.ctx;
  }

  /** Register a custom sample (mp3/wav/ogg bytes) that replaces the synthesized sound. */
  async setCustomSound(event: SoundEvent, data: ArrayBuffer): Promise<boolean> {
    const ctx = this.getContext();
    if (!ctx) return false;
    try {
      // decodeAudioData detaches the buffer, so decode a copy and keep the original for storage
      const buffer = await ctx.decodeAudioData(data.slice(0));
      this.customBuffers.set(event, buffer);
      return true;
    } catch {
      return false;
    }
  }

  clearCustomSounds() {
    this.customBuffers.clear();
  }

  get customSoundCount(): number {
    return this.customBuffers.size;
  }

  play(event: SoundEvent) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const custom = this.customBuffers.get(event);
    if (custom) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = this.volume;
      src.buffer = custom;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      return;
    }

    switch (event) {
      case 'move':
        this.playWoodTap(ctx, 290, 0.36, 0, 0.06);
        break;
      case 'capture':
        this.playWoodTap(ctx, 210, 0.5, 0, 0.085);
        this.playWoodTap(ctx, 420, 0.22, 0.008, 0.05);
        break;
      case 'castle':
        this.playWoodTap(ctx, 270, 0.34, 0, 0.06);
        this.playWoodTap(ctx, 310, 0.32, 0.08, 0.06);
        break;
      case 'check':
        this.playWoodTap(ctx, 310, 0.32, 0, 0.06);
        this.playTone(ctx, 880, 0.12, 0.02, 0.16, 'triangle');
        break;
      case 'promote':
        this.playWoodTap(ctx, 300, 0.3, 0, 0.06);
        this.playTone(ctx, 523.25, 0.16, 0.04, 0.18);
        this.playTone(ctx, 659.25, 0.18, 0.11, 0.24);
        break;
      case 'gameEnd':
      case 'puzzleCorrect':
        this.playTone(ctx, 523.25, 0.14, 0, 0.22);
        this.playTone(ctx, 659.25, 0.15, 0.09, 0.26);
        this.playTone(ctx, 783.99, 0.16, 0.18, 0.34);
        break;
      case 'puzzleWrong':
        this.playTone(ctx, 185, 0.18, 0, 0.16, 'sawtooth');
        this.playTone(ctx, 148, 0.16, 0.09, 0.2, 'sawtooth');
        break;
      case 'notify':
        this.playTone(ctx, 660, 0.1, 0, 0.12);
        break;
    }
  }
}

export const chessAudio = new ChessAudioEngine();
