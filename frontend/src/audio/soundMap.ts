import type { AudioEngine } from './AudioEngine.ts';

export type SoundName =
  | 'ambientStart'
  | 'enableSound'
  | 'buttonClick'
  | 'navWhoosh'
  | 'bookingSuccess'
  | 'bookingFailed'
  | 'creditEarned'
  | 'creditDeducted'
  | 'refund'
  | 'sessionCompleted'
  | 'notification'
  | 'levelUp';

export type SoundSynthFn = (
  ctx: AudioContext,
  bus: GainNode,
  engine: AudioEngine
) => void | (() => void);

interface ToneOptions {
  type: OscillatorType;
  freq: number;
  freqEnd?: number;
  startTime: number;
  duration: number;
  gain: number;
  attack?: number;
  filterFreq?: number;
}

function playTone(ctx: AudioContext, dest: AudioNode, opts: ToneOptions): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  const attack = opts.attack ?? 0.008;
  const endTime = opts.startTime + opts.duration;

  osc.type = opts.type;
  osc.frequency.setValueAtTime(opts.freq, opts.startTime);
  if (opts.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.freqEnd),
      endTime
    );
  }

  env.gain.setValueAtTime(0.0001, opts.startTime);
  env.gain.linearRampToValueAtTime(opts.gain, opts.startTime + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, endTime);

  if (opts.filterFreq !== undefined) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(opts.filterFreq, opts.startTime);
    osc.connect(filter);
    filter.connect(env);
  } else {
    osc.connect(env);
  }

  env.connect(dest);
  osc.start(opts.startTime);
  osc.stop(endTime + 0.01);
}

export const soundMap: Record<SoundName, SoundSynthFn> = {
  /**
   * Soft futuristic digital arena hum (loopable, subtle).
   * Combines detuned low-frequency oscillators with low-pass filtered pink noise.
   */
  ambientStart(ctx, bus, engine) {
    const now = ctx.currentTime;
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.0001, now);
    droneGain.gain.linearRampToValueAtTime(0.28, now + 1.5);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(220, now);
    lowpass.Q.setValueAtTime(1.5, now);

    const oscA = ctx.createOscillator();
    oscA.type = 'sine';
    oscA.frequency.setValueAtTime(55, now);

    const oscB = ctx.createOscillator();
    oscB.type = 'triangle';
    oscB.frequency.setValueAtTime(82.41, now);
    oscB.detune.setValueAtTime(4, now);

    const oscBGain = ctx.createGain();
    oscBGain.gain.setValueAtTime(0.25, now);

    // Subtle LFO modulating filter cutoff for breathing sci-fi room feel
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.14, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(60, now);
    lfo.connect(lfoGain);
    lfoGain.connect(lowpass.frequency);

    oscA.connect(lowpass);
    oscB.connect(oscBGain);
    oscBGain.connect(lowpass);

    let noiseSource: AudioBufferSourceNode | null = null;
    const noiseBuffer = engine.getPinkNoiseBuffer();
    if (noiseBuffer) {
      noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(160, now);
      noiseFilter.Q.setValueAtTime(0.9, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.18, now);

      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(droneGain);
      noiseSource.start(now);
    }

    lowpass.connect(droneGain);
    droneGain.connect(bus);

    oscA.start(now);
    oscB.start(now);
    lfo.start(now);

    return () => {
      const stopAt = ctx.currentTime + 0.25;
      droneGain.gain.cancelScheduledValues(ctx.currentTime);
      droneGain.gain.setValueAtTime(droneGain.gain.value, ctx.currentTime);
      droneGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      oscA.stop(stopAt + 0.02);
      oscB.stop(stopAt + 0.02);
      lfo.stop(stopAt + 0.02);
      noiseSource?.stop(stopAt + 0.02);
    };
  },

  /**
   * Cinematic power-up startup chime.
   */
  enableSound(ctx, bus) {
    const now = ctx.currentTime;
    playTone(ctx, bus, {
      type: 'sine',
      freq: 110,
      freqEnd: 220,
      startTime: now,
      duration: 0.45,
      gain: 0.25,
      attack: 0.04,
    });
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      playTone(ctx, bus, {
        type: 'triangle',
        freq,
        startTime: now + idx * 0.06,
        duration: 0.42,
        gain: 0.14,
        attack: 0.015,
        filterFreq: 3200,
      });
    });
  },

  /**
   * Crisp, short digital mechanical click.
   */
  buttonClick(ctx, bus, engine) {
    const now = ctx.currentTime;
    playTone(ctx, bus, {
      type: 'triangle',
      freq: 1350,
      freqEnd: 320,
      startTime: now,
      duration: 0.038,
      gain: 0.22,
      attack: 0.002,
    });

    const noiseBuffer = engine.getPinkNoiseBuffer();
    if (noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2800, now);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.18, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

      src.connect(hp);
      hp.connect(env);
      env.connect(bus);
      src.start(now);
      src.stop(now + 0.03);
    }
  },

  /**
   * Fast filtered noise/sine sweep for route transitions.
   */
  navWhoosh(ctx, bus, engine) {
    const now = ctx.currentTime;
    const duration = 0.19;

    playTone(ctx, bus, {
      type: 'sine',
      freq: 240,
      freqEnd: 680,
      startTime: now,
      duration,
      gain: 0.12,
      attack: 0.02,
    });

    const noiseBuffer = engine.getPinkNoiseBuffer();
    if (noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(2.4, now);
      bp.frequency.setValueAtTime(350, now);
      bp.frequency.exponentialRampToValueAtTime(2400, now + duration * 0.55);
      bp.frequency.exponentialRampToValueAtTime(450, now + duration);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.28, now + 0.05);
      env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(bp);
      bp.connect(env);
      env.connect(bus);
      src.start(now);
      src.stop(now + duration + 0.02);
    }
  },

  /**
   * Ascending harmonic arpeggio chime.
   */
  bookingSuccess(ctx, bus) {
    const now = ctx.currentTime;
    const arpeggio = [523.25, 659.25, 783.99, 987.77, 1046.5];
    arpeggio.forEach((freq, idx) => {
      playTone(ctx, bus, {
        type: 'sine',
        freq,
        startTime: now + idx * 0.065,
        duration: 0.36,
        gain: 0.18,
        attack: 0.01,
      });
    });
  },

  /**
   * Soft low-frequency double error pulse.
   */
  bookingFailed(ctx, bus) {
    const now = ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      playTone(ctx, bus, {
        type: 'sawtooth',
        freq: 175,
        freqEnd: 120,
        startTime: now + offset,
        duration: 0.11,
        gain: 0.18,
        attack: 0.008,
        filterFreq: 480,
      });
    });
  },

  /**
   * Bright metallic/crystalline reward ping.
   */
  creditEarned(ctx, bus) {
    const now = ctx.currentTime;
    const partials = [
      { freq: 1046.5, gain: 0.18, dur: 0.42 },
      { freq: 1567.98, gain: 0.14, dur: 0.36 },
      { freq: 2093.0, gain: 0.1, dur: 0.3 },
      { freq: 2793.83, gain: 0.06, dur: 0.22 },
    ];
    partials.forEach((p, idx) => {
      playTone(ctx, bus, {
        type: 'sine',
        freq: p.freq,
        startTime: now + idx * 0.025,
        duration: p.dur,
        gain: p.gain,
        attack: 0.004,
      });
    });
  },

  /**
   * Clean descending digital transaction blip.
   */
  creditDeducted(ctx, bus) {
    const now = ctx.currentTime;
    playTone(ctx, bus, {
      type: 'triangle',
      freq: 880,
      freqEnd: 587.33,
      startTime: now,
      duration: 0.08,
      gain: 0.18,
      attack: 0.005,
    });
    playTone(ctx, bus, {
      type: 'triangle',
      freq: 587.33,
      freqEnd: 392,
      startTime: now + 0.075,
      duration: 0.12,
      gain: 0.16,
      attack: 0.005,
    });
  },

  /**
   * Reverse-envelope energy sweep.
   */
  refund(ctx, bus) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.28);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.24, now + 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    osc.connect(env);
    env.connect(bus);
    osc.start(now);
    osc.stop(now + 0.36);

    playTone(ctx, bus, {
      type: 'sine',
      freq: 1046.5,
      startTime: now + 0.24,
      duration: 0.25,
      gain: 0.14,
      attack: 0.008,
    });
  },

  /**
   * Multi-note achievement chord.
   */
  sessionCompleted(ctx, bus) {
    const now = ctx.currentTime;
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((freq, idx) => {
      playTone(ctx, bus, {
        type: 'triangle',
        freq,
        startTime: now + idx * 0.03,
        duration: 0.65,
        gain: 0.14,
        attack: 0.02,
        filterFreq: 2800,
      });
    });
    playTone(ctx, bus, {
      type: 'sine',
      freq: 1318.51,
      startTime: now + 0.18,
      duration: 0.5,
      gain: 0.12,
      attack: 0.015,
    });
  },

  /**
   * Subtle dual-tone digital alert.
   */
  notification(ctx, bus) {
    const now = ctx.currentTime;
    playTone(ctx, bus, {
      type: 'sine',
      freq: 783.99,
      startTime: now,
      duration: 0.11,
      gain: 0.14,
      attack: 0.006,
    });
    playTone(ctx, bus, {
      type: 'sine',
      freq: 1046.5,
      startTime: now + 0.09,
      duration: 0.18,
      gain: 0.14,
      attack: 0.006,
    });
  },

  /**
   * Rich futuristic victory fanfare.
   */
  levelUp(ctx, bus) {
    const now = ctx.currentTime;
    // Sub impact foundation
    playTone(ctx, bus, {
      type: 'sine',
      freq: 130.81,
      freqEnd: 65.41,
      startTime: now,
      duration: 0.55,
      gain: 0.28,
      attack: 0.01,
    });

    // Heroic ascending synth fanfare (C5 - E5 - G5 - C6 - E6)
    const fanfare = [
      { freq: 523.25, time: 0, dur: 0.22 },
      { freq: 659.25, time: 0.09, dur: 0.22 },
      { freq: 783.99, time: 0.18, dur: 0.24 },
      { freq: 1046.5, time: 0.28, dur: 0.55 },
      { freq: 1318.51, time: 0.36, dur: 0.65 },
    ];

    fanfare.forEach((step) => {
      playTone(ctx, bus, {
        type: 'sawtooth',
        freq: step.freq,
        startTime: now + step.time,
        duration: step.dur,
        gain: 0.11,
        attack: 0.015,
        filterFreq: 3400,
      });
      playTone(ctx, bus, {
        type: 'sine',
        freq: step.freq * 0.5,
        startTime: now + step.time,
        duration: step.dur,
        gain: 0.12,
        attack: 0.015,
      });
    });
  },
};
