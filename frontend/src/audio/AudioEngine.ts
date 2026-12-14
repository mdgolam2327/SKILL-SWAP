import { soundMap, type SoundName } from './soundMap.ts';

export type AudioChannel = 'master' | 'ambient' | 'ui' | 'effects';

export interface AudioVolumes {
  masterVolume: number;
  ambientVolume: number;
  uiVolume: number;
  effectsVolume: number;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * Singleton procedural Web Audio engine with 4 channel GainNodes
 * (ambient, ui, effects) routed into a master GainNode.
 * Respects browser autoplay policies by lazily initializing/resuming
 * AudioContext only on explicit user interaction.
 */
export class AudioEngine {
  private static instance: AudioEngine | null = null;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;

  private stopAmbientFn: (() => void) | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;

  private isEnabled = false;
  private isMuted = false;
  private volumes: AudioVolumes = {
    masterVolume: 0.75,
    ambientVolume: 0.25,
    uiVolume: 0.6,
    effectsVolume: 0.75,
  };

  private constructor() {}

  public static getInstance(): AudioEngine {
    if (!AudioEngine.instance) {
      AudioEngine.instance = new AudioEngine();
    }
    return AudioEngine.instance;
  }

  public isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
    );
  }

  private ensureContext(): AudioContext | null {
    if (!this.isSupported()) return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.uiGain = this.ctx.createGain();
      this.effectsGain = this.ctx.createGain();

      this.ambientGain.connect(this.masterGain);
      this.uiGain.connect(this.masterGain);
      this.effectsGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumesImmediate();
    }

    return this.ctx;
  }

  private applyVolumesImmediate(): void {
    if (!this.ctx || !this.masterGain || !this.ambientGain || !this.uiGain || !this.effectsGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const effectiveMaster = this.isMuted ? 0 : this.volumes.masterVolume;
    this.masterGain.gain.setTargetAtTime(effectiveMaster, now, 0.02);
    this.ambientGain.gain.setTargetAtTime(this.volumes.ambientVolume, now, 0.04);
    this.uiGain.gain.setTargetAtTime(this.volumes.uiVolume, now, 0.02);
    this.effectsGain.gain.setTargetAtTime(this.volumes.effectsVolume, now, 0.02);
  }

  public syncState(state: {
    isEnabled: boolean;
    isMuted: boolean;
    volumes: AudioVolumes;
  }): void {
    this.isEnabled = state.isEnabled;
    this.isMuted = state.isMuted;
    this.volumes = {
      masterVolume: clamp01(state.volumes.masterVolume),
      ambientVolume: clamp01(state.volumes.ambientVolume),
      uiVolume: clamp01(state.volumes.uiVolume),
      effectsVolume: clamp01(state.volumes.effectsVolume),
    };

    this.applyVolumesImmediate();

    if (!this.isEnabled || this.isMuted) {
      this.stopAmbient();
    } else if (this.ctx && this.ctx.state === 'running' && !this.stopAmbientFn) {
      this.startAmbient();
    }
  }

  /**
   * Must be invoked from a user gesture (e.g., clicking "Enable Sound").
   */
  public async enable(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    this.isEnabled = true;
    this.applyVolumesImmediate();

    if (!this.isMuted) {
      this.play('enableSound');
      this.startAmbient();
    }

    return ctx.state === 'running';
  }

  public disable(): void {
    this.isEnabled = false;
    this.stopAmbient();
  }

  public getChannelGain(channel: AudioChannel): GainNode | null {
    switch (channel) {
      case 'master':
        return this.masterGain;
      case 'ambient':
        return this.ambientGain;
      case 'ui':
        return this.uiGain;
      case 'effects':
        return this.effectsGain;
    }
  }

  /**
   * Generates and caches a 2-second stereo pink noise buffer for organic
   * sci-fi room drones, whooshes, and mechanical transients.
   */
  public getPinkNoiseBuffer(): AudioBuffer | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    if (this.pinkNoiseBuffer) return this.pinkNoiseBuffer;

    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }

    this.pinkNoiseBuffer = buffer;
    return buffer;
  }

  public startAmbient(): void {
    if (!this.isEnabled || this.isMuted || this.stopAmbientFn) return;
    const ctx = this.ctx;
    const bus = this.ambientGain;
    if (!ctx || !bus || ctx.state !== 'running') return;

    const cleanup = soundMap.ambientStart(ctx, bus, this);
    if (typeof cleanup === 'function') {
      this.stopAmbientFn = cleanup;
    }
  }

  public stopAmbient(): void {
    if (this.stopAmbientFn) {
      try {
        this.stopAmbientFn();
      } catch {
        // Ignore cleanup errors on already-stopped nodes
      }
      this.stopAmbientFn = null;
    }
  }

  public play(name: SoundName): void {
    if (!this.isEnabled || this.isMuted) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    if (name === 'ambientStart') {
      this.startAmbient();
      return;
    }

    const channel: AudioChannel =
      name === 'buttonClick' || name === 'navWhoosh' ? 'ui' : 'effects';
    const bus = this.getChannelGain(channel);
    if (!bus) return;

    try {
      soundMap[name](ctx, bus, this);
    } catch {
      // Never allow audio synthesis errors to crash UI components
    }
  }
}

export const audioEngine = AudioEngine.getInstance();
