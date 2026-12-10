/**
 * PHONK LEAGUE — audio engine.
 *
 * Everything is synthesized at runtime with the Web Audio API: no sample files,
 * no libraries. Two continuous beds (electric motor + crowd noise) are built once
 * in init(); every other sound is a short-lived graph that cleans itself up.
 */

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

type AudioContextCtor = new (options?: AudioContextOptions) => AudioContext;

function getAudioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private volume = 0.8;
  private muted = false;

  // Continuous motor bed.
  private engineBus: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineSub: OscillatorNode | null = null;
  private engineWobble: GainNode | null = null;

  // Continuous jet layer, muted until boosting.
  private boostGain: GainNode | null = null;
  private boostFilter: BiquadFilterNode | null = null;
  private boostSource: AudioBufferSourceNode | null = null;

  // Continuous tyre-screech and ball-roll beds.
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechSource: AudioBufferSourceNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private rollSource: AudioBufferSourceNode | null = null;

  // Continuous crowd bed.
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdTarget = 0;
  private crowdCurrent = 0;

  constructor() {
    // Intentionally empty: audio may only start from a user gesture.
  }

  /** Idempotent. Must be called from a user gesture (click / key press). */
  init(): void {
    if (this.ctx) {
      this.resume();
      return;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;

    try {
      this.ctx = new Ctor({ latencyHint: 'interactive' });
    } catch {
      this.ctx = null;
      return;
    }

    const ctx = this.ctx;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 22;
    compressor.ratio.value = 8;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.24;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.volume;
    master.connect(compressor);
    compressor.connect(ctx.destination);

    this.compressor = compressor;
    this.master = master;

    this.noiseBuffer = this.buildNoiseBuffer(2);
    this.buildEngine();
    this.buildBeds();
    this.buildCrowd();
    this.resume();
  }

  get ready(): boolean {
    return this.ctx !== null && this.ctx.state !== 'closed';
  }

  setVolume(v: number): void {
    this.volume = clamp01(Number.isFinite(v) ? v : 0);
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.08);
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(m ? 0 : this.volume, t, 0.06);
  }

  resume(): void {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  // ---------------------------------------------------------------- continuous

  /** speed01: 0..1 of top speed. Call every frame; allocates nothing. */
  engine(speed01: number, boosting: boolean, onGround: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = clamp01(speed01);
    const t = ctx.currentTime;

    const fundamental = 46 + s * 118;
    this.smooth(this.engineOscA?.frequency ?? null, fundamental, t, 0.06, 0.6);
    this.smooth(this.engineOscB?.frequency ?? null, fundamental * 2.008, t, 0.06, 0.6);
    this.smooth(this.engineSub?.frequency ?? null, fundamental * 0.5, t, 0.08, 0.4);

    this.smooth(
      this.engineFilter?.frequency ?? null,
      330 + s * 1750 + (boosting ? 1350 : 0),
      t,
      0.07,
      8
    );
    this.smooth(this.engineFilter?.Q ?? null, boosting ? 8.5 : 5.5, t, 0.12, 0.05);
    this.smooth(this.engineBus?.gain ?? null, this.ready ? 0.16 + s * 0.14 : 0, t, 0.1, 0.002);

    // Airborne: slight detune wobble so the motor sounds unloaded.
    this.smooth(this.engineWobble?.gain ?? null, onGround ? 0 : 7, t, 0.18, 0.1);

    this.smooth(this.boostGain?.gain ?? null, boosting ? 0.26 : 0, t, 0.08, 0.002);
    this.smooth(this.boostFilter?.frequency ?? null, boosting ? 1500 + s * 1500 : 500, t, 0.1, 10);
  }

  /** Tyre scrub bed. intensity: 0..1 powerslide slip. */
  screech(intensity: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = clamp01(intensity);
    const t = ctx.currentTime;
    this.smooth(this.screechGain?.gain ?? null, s > 0.02 ? 0.03 + s * 0.055 : 0, t, 0.06, 0.002);
    this.smooth(this.screechFilter?.frequency ?? null, 1300 + s * 1500, t, 0.09, 12);
  }

  /** Rolling ball bed. speed01: 0..1, grounded: touching a surface. */
  ballRoll(speed01: number, grounded: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const s = clamp01(speed01);
    const t = ctx.currentTime;
    this.smooth(this.rollGain?.gain ?? null, grounded ? s * 0.05 : 0, t, 0.09, 0.002);
    this.smooth(this.rollFilter?.frequency ?? null, 180 + s * 320, t, 0.1, 10);
  }

  /** Landing thud, power 0..1. */
  land(power: number): void {
    const p = clamp01(power);
    if (!this.ctx || p < 0.05) return;
    this.tone({ type: 'sine', freq: 92, toFreq: 38, dur: 0.16 + p * 0.12, gain: 0.12 + p * 0.22 });
    this.noise({ dur: 0.09 + p * 0.07, gain: 0.08 + p * 0.14, type: 'lowpass', freq: 700, toFreq: 220, q: 0.8 });
  }

  /** Metallic ping for the goal frame. */
  postHit(power: number): void {
    const p = clamp01(power);
    if (!this.ctx) return;
    this.tone({ type: 'square', freq: 640 + p * 120, dur: 0.5 + p * 0.4, gain: 0.1 + p * 0.12 });
    this.tone({ type: 'sine', freq: 1510 + p * 260, dur: 0.35 + p * 0.3, gain: 0.06 + p * 0.08 });
    this.tone({ type: 'triangle', freq: 980, dur: 0.25, gain: 0.05 + p * 0.06 });
    this.noise({ dur: 0.05, gain: 0.08 + p * 0.1, type: 'highpass', freq: 2600, q: 1.1 });
  }

  /** intensity: 0..1 crowd bed level. Call every frame; allocates nothing. */
  crowd(intensity: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const target = clamp01(intensity);
    if (Math.abs(target - this.crowdTarget) < 0.004) return;
    this.crowdTarget = target;
    this.smooth(this.crowdGain?.gain ?? null, 0.02 + target * 0.22, ctx.currentTime, 0.4, 0.002);
    this.smooth(
      this.crowdFilter?.frequency ?? null,
      620 + target * 620,
      ctx.currentTime,
      0.5,
      15
    );
  }

  // ------------------------------------------------------------------- one-shots

  ballHit(power: number): void {
    const p = clamp01(power);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dur = 0.16 + p * 0.12;
    this.tone({
      type: 'sine',
      freq: 150 + p * 90,
      toFreq: 42 + p * 18,
      dur,
      gain: 0.28 + p * 0.34,
      curve: 'exp',
    });
    this.tone({
      type: 'triangle',
      freq: 380 + p * 260,
      toFreq: 120,
      dur: dur * 0.55,
      gain: 0.1 + p * 0.12,
    });
    this.noise({
      dur: 0.07 + p * 0.05,
      gain: 0.16 + p * 0.24,
      type: 'bandpass',
      freq: 720 + p * 900,
      toFreq: 260,
      q: 1.1,
    });
    // contact click
    this.tone({ type: 'square', freq: 1500 + p * 900, dur: 0.02, gain: 0.05 });
    if (p > 0.72) {
      this.tone({ type: 'sine', freq: 62, toFreq: 34, dur: 0.45, gain: 0.22 });
    }
  }

  wallHit(power: number): void {
    const p = clamp01(power);
    if (!this.ctx) return;
    this.noise({ dur: 0.12 + p * 0.14, gain: 0.14 + p * 0.22, type: 'highpass', freq: 1100, q: 0.7 });
    this.tone({ type: 'triangle', freq: 232, toFreq: 210, dur: 0.28, gain: 0.1 + p * 0.1 });
    this.tone({ type: 'square', freq: 379, toFreq: 371, dur: 0.22, gain: 0.05 + p * 0.05 });
    this.tone({ type: 'sine', freq: 96, toFreq: 58, dur: 0.2, gain: 0.16 + p * 0.12 });
    this.noise({ dur: 0.05, gain: 0.1, type: 'bandpass', freq: 2600, q: 1.4 });
  }

  carHit(power: number): void {
    const p = clamp01(power);
    if (!this.ctx) return;
    this.noise({ dur: 0.13, gain: 0.16 + p * 0.26, type: 'bandpass', freq: 900, toFreq: 340, q: 0.9 });
    this.noise({ dur: 0.06, gain: 0.12 + p * 0.18, type: 'highpass', freq: 2400 });
    this.tone({ type: 'triangle', freq: 130, toFreq: 54, dur: 0.24, gain: 0.2 + p * 0.2 });
  }

  jump(): void {
    if (!this.ctx) return;
    this.noise({
      dur: 0.16,
      gain: 0.18,
      type: 'bandpass',
      freq: 480,
      toFreq: 1500,
      q: 1.6,
    });
    this.tone({ type: 'sine', freq: 200, toFreq: 420, dur: 0.14, gain: 0.09 });
  }

  doubleJump(): void {
    if (!this.ctx) return;
    this.tone({ type: 'triangle', freq: 520, toFreq: 1180, dur: 0.18, gain: 0.14 });
    this.tone({ type: 'sine', freq: 1040, toFreq: 1760, dur: 0.14, gain: 0.06 });
    this.noise({ dur: 0.12, gain: 0.12, type: 'highpass', freq: 1600 });
  }

  flip(): void {
    if (!this.ctx) return;
    this.noise({
      dur: 0.3,
      gain: 0.2,
      type: 'bandpass',
      freq: 300,
      toFreq: 2600,
      q: 2.2,
    });
    this.tone({ type: 'sawtooth', freq: 120, toFreq: 320, dur: 0.24, gain: 0.05 });
  }

  boostStart(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const osc = this.ctx.createOscillator();
    filter.type = 'bandpass';
    filter.Q.value = 4;
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(3200, t + 0.22);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(96, t);
    osc.frequency.exponentialRampToValueAtTime(230, t + 0.22);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.13, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.3);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(filter);
      this.safeDisconnect(gain);
    };
  }

  pickup(big: boolean): void {
    if (!this.ctx) return;
    if (big) {
      const notes = [660, 880, 1320, 1760];
      notes.forEach((f, i) => {
        this.blip(f, 0.09, 0.1 - i * 0.012, i * 0.055, 'sine');
        this.blip(f * 2, 0.06, 0.03, i * 0.055, 'triangle');
      });
    } else {
      this.blip(980, 0.07, 0.075);
      this.blip(1480, 0.05, 0.035, 0.03);
    }
  }

  goal(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;

    // Impact.
    this.tone({ type: 'sine', freq: 84, toFreq: 30, dur: 0.9, gain: 0.5 });
    this.noise({ dur: 0.55, gain: 0.32, type: 'lowpass', freq: 1500, toFreq: 200, q: 0.7 });
    this.noise({ dur: 0.18, gain: 0.24, type: 'highpass', freq: 2400 });

    // Rising synth fanfare (two detuned saws through an opening filter).
    const chord = [261.63, 329.63, 392.0, 523.25];
    chord.forEach((f, i) => {
      const start = t + 0.16 + i * 0.09;
      const dur = 1.5 - i * 0.12;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, start);
      osc2.frequency.setValueAtTime(f * 1.006, start);
      filter.type = 'lowpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(900, start);
      filter.frequency.exponentialRampToValueAtTime(5200, start + 0.5);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.075, start + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + dur + 0.05);
      osc2.stop(start + dur + 0.05);
      osc.onended = () => {
        this.safeDisconnect(osc);
        this.safeDisconnect(osc2);
        this.safeDisconnect(filter);
        this.safeDisconnect(gain);
      };
    });

    // Crowd swell.
    this.noise({
      dur: 1.9,
      gain: 0.3,
      type: 'bandpass',
      freq: 780,
      toFreq: 1250,
      q: 0.6,
      attack: 0.18,
    });
  }

  save(): void {
    if (!this.ctx) return;
    this.blip(1180, 0.09, 0.1);
    this.blip(1560, 0.2, 0.12, 0.1, 'triangle');
    this.noise({ dur: 0.16, gain: 0.1, type: 'bandpass', freq: 2400, q: 2 });
  }

  countdown(final: boolean): void {
    if (!this.ctx) return;
    const f = final ? 1046.5 : 523.25;
    this.blip(f, final ? 0.45 : 0.2, final ? 0.16 : 0.12, 0, 'square', 0.5);
    if (final) this.blip(f * 1.5, 0.45, 0.08, 0.01, 'sine');
  }

  kickoff(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(70, t);
    osc.frequency.exponentialRampToValueAtTime(300, t + 0.55);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.95);
    filter.type = 'lowpass';
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(260, t);
    filter.frequency.exponentialRampToValueAtTime(3400, t + 0.5);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 1.15);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(filter);
      this.safeDisconnect(gain);
    };
    this.noise({ dur: 0.5, gain: 0.1, type: 'bandpass', freq: 1200, toFreq: 600, q: 1.2 });
  }

  uiClick(): void {
    this.blip(1320, 0.05, 0.06, 0, 'sine');
    this.blip(1980, 0.03, 0.02, 0.012, 'square');
  }

  uiHover(): void {
    this.blip(880, 0.045, 0.022, 0, 'sine');
  }

  matchEnd(win: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const root = win ? 261.63 : 220.0;
    const intervals = win ? [0, 4, 7, 12] : [0, 3, 7, 10];
    intervals.forEach((semi, i) => {
      const f = root * Math.pow(2, semi / 12);
      const start = t + i * 0.05;
      const dur = 1.6 + (i === 3 ? 0.6 : 0);
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc2.type = 'sawtooth';
      osc.frequency.value = f;
      osc2.frequency.value = f * 1.004;
      filter.type = 'lowpass';
      filter.Q.value = 0.8;
      filter.frequency.setValueAtTime(1400, start);
      filter.frequency.exponentialRampToValueAtTime(win ? 4200 : 1800, start + 0.8);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.06, start + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + dur + 0.05);
      osc2.stop(start + dur + 0.05);
      osc.onended = () => {
        this.safeDisconnect(osc);
        this.safeDisconnect(osc2);
        this.safeDisconnect(filter);
        this.safeDisconnect(gain);
      };
    });
    if (win) {
      this.noise({ dur: 1.4, gain: 0.14, type: 'bandpass', freq: 900, toFreq: 1400, q: 0.5, attack: 0.2 });
    }
  }

  dispose(): void {
    const ctx = this.ctx;
    const closeables: Array<AudioScheduledSourceNode | null> = [
      this.engineOscA,
      this.engineOscB,
      this.engineSub,
      this.boostSource,
      this.crowdSource,
      this.screechSource,
      this.rollSource,
    ];
    for (const src of closeables) {
      if (!src) continue;
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
      this.safeDisconnect(src);
    }
    for (const node of [
      this.engineBus,
      this.engineFilter,
      this.engineWobble,
      this.boostGain,
      this.boostFilter,
      this.crowdGain,
      this.crowdFilter,
      this.screechGain,
      this.screechFilter,
      this.rollGain,
      this.rollFilter,
      this.master,
      this.compressor,
    ]) {
      this.safeDisconnect(node);
    }
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.engineBus = null;
    this.engineFilter = null;
    this.engineOscA = null;
    this.engineOscB = null;
    this.engineSub = null;
    this.engineWobble = null;
    this.boostGain = null;
    this.boostFilter = null;
    this.boostSource = null;
    this.crowdGain = null;
    this.crowdFilter = null;
    this.crowdSource = null;
    this.screechGain = null;
    this.screechFilter = null;
    this.screechSource = null;
    this.rollGain = null;
    this.rollFilter = null;
    this.rollSource = null;
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => undefined);
    }
  }

  // --------------------------------------------------------------------- internal

  private buildNoiseBuffer(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const rate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = this.ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // light low-pass so the noise bed is not harsh
      last = last * 0.24 + white * 0.76;
      data[i] = last;
    }
    return buffer;
  }

  private buildEngine(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const bus = ctx.createGain();
    bus.gain.value = 0.0001;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 330;
    filter.Q.value = 5.5;
    bus.connect(filter);
    filter.connect(this.master);

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 46;
    const oscB = ctx.createOscillator();
    oscB.type = 'square';
    oscB.frequency.value = 92.4;
    oscB.detune.value = 7;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = 23;

    // Slow detune wobble used while airborne (LFO gain is 0 on the ground).
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.2;
    const wobble = ctx.createGain();
    wobble.gain.value = 0;
    lfo.connect(wobble);
    wobble.connect(oscA.detune);
    wobble.connect(oscB.detune);

    oscA.connect(bus);
    oscB.connect(bus);
    sub.connect(bus);
    oscA.start(t);
    oscB.start(t);
    sub.start(t);
    lfo.start(t);

    // Jet / boost layer: looping noise through a moving band-pass.
    const boostGain = ctx.createGain();
    boostGain.gain.value = 0.0001;
    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = 'bandpass';
    boostFilter.frequency.value = 900;
    boostFilter.Q.value = 0.9;
    const boostSource = ctx.createBufferSource();
    boostSource.buffer = this.noiseBuffer;
    boostSource.loop = true;
    boostSource.connect(boostFilter);
    boostFilter.connect(boostGain);
    boostGain.connect(this.master);
    boostSource.start(t);

    this.engineBus = bus;
    this.engineFilter = filter;
    this.engineOscA = oscA;
    this.engineOscB = oscB;
    this.engineSub = sub;
    this.engineWobble = wobble;
    this.boostGain = boostGain;
    this.boostFilter = boostFilter;
    this.boostSource = boostSource;
  }

  /** Looping noise for tyre screech and ball roll. */
  private buildBeds(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const screechFilter = ctx.createBiquadFilter();
    screechFilter.type = 'bandpass';
    screechFilter.frequency.value = 1500;
    screechFilter.Q.value = 5.5;
    const screechGain = ctx.createGain();
    screechGain.gain.value = 0.0001;
    const screechSource = ctx.createBufferSource();
    screechSource.buffer = this.noiseBuffer;
    screechSource.loop = true;
    screechSource.playbackRate.value = 1.25;
    screechSource.connect(screechFilter);
    screechFilter.connect(screechGain);
    screechGain.connect(this.master);
    screechSource.start(t);

    const rollFilter = ctx.createBiquadFilter();
    rollFilter.type = 'lowpass';
    rollFilter.frequency.value = 260;
    rollFilter.Q.value = 0.7;
    const rollGain = ctx.createGain();
    rollGain.gain.value = 0.0001;
    const rollSource = ctx.createBufferSource();
    rollSource.buffer = this.noiseBuffer;
    rollSource.loop = true;
    rollSource.playbackRate.value = 0.7;
    rollSource.connect(rollFilter);
    rollFilter.connect(rollGain);
    rollGain.connect(this.master);
    rollSource.start(t);

    this.screechFilter = screechFilter;
    this.screechGain = screechGain;
    this.screechSource = screechSource;
    this.rollFilter = rollFilter;
    this.rollGain = rollGain;
    this.rollSource = rollSource;
  }

  private buildCrowd(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    source.playbackRate.value = 0.85;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    filter.Q.value = 0.4;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    // Two slow LFOs give the crowd a breathing, uneven texture.
    const lfoA = ctx.createOscillator();
    lfoA.frequency.value = 0.13;
    const lfoAGain = ctx.createGain();
    lfoAGain.gain.value = 0.06;
    lfoA.connect(lfoAGain);
    lfoAGain.connect(gain.gain);

    const lfoB = ctx.createOscillator();
    lfoB.frequency.value = 0.071;
    const lfoBGain = ctx.createGain();
    lfoBGain.gain.value = 0.045;
    lfoB.connect(lfoBGain);
    lfoBGain.connect(gain.gain);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start(t);
    lfoA.start(t);
    lfoB.start(t);

    this.crowdSource = source;
    this.crowdFilter = filter;
    this.crowdGain = gain;
  }

  private smooth(
    param: AudioParam | null,
    value: number,
    time: number,
    tau: number,
    epsilon: number
  ): void {
    if (!param || !Number.isFinite(value)) return;
    if (Math.abs(param.value - value) < epsilon) return;
    // Drop any pending ramp so the automation timeline stays small during
    // long matches (continuous engine/crowd updates run every frame).
    param.cancelScheduledValues(time);
    param.setTargetAtTime(value, time, tau);
  }

  private tone(opts: {
    type: OscillatorType;
    freq: number;
    toFreq?: number;
    dur: number;
    gain: number;
    curve?: 'exp' | 'lin';
    delay?: number;
  }): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(1, opts.freq), t);
    if (opts.toFreq !== undefined) {
      if (opts.curve === 'lin') {
        osc.frequency.linearRampToValueAtTime(Math.max(1, opts.toFreq), t + opts.dur);
      } else {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.toFreq), t + opts.dur);
      }
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t + Math.min(0.012, opts.dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + opts.dur + 0.02);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(gain);
    };
  }

  private noise(opts: {
    dur: number;
    gain: number;
    type: BiquadFilterType;
    freq: number;
    toFreq?: number;
    q?: number;
    delay?: number;
    attack?: number;
  }): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noiseBuffer) return;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type;
    filter.Q.value = opts.q ?? 1;
    filter.frequency.setValueAtTime(Math.max(20, opts.freq), t);
    if (opts.toFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, opts.toFreq), t + opts.dur);
    }
    const gain = ctx.createGain();
    const attack = opts.attack ?? 0.008;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, opts.gain), t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t, Math.random() * 1.5);
    src.stop(t + opts.dur + 0.02);
    src.onended = () => {
      this.safeDisconnect(src);
      this.safeDisconnect(filter);
      this.safeDisconnect(gain);
    };
  }

  private blip(
    freq: number,
    dur: number,
    gain: number,
    delay = 0,
    type: OscillatorType = 'sine',
    filterHz?: number
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (filterHz !== undefined) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterHz;
      osc.connect(filter);
      filter.connect(env);
      osc.onended = () => this.safeDisconnect(filter);
    } else {
      osc.connect(env);
    }
    env.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    osc.onended = () => {
      this.safeDisconnect(osc);
      this.safeDisconnect(env);
    };
  }

  private safeDisconnect(node: AudioNode | null): void {
    if (!node) return;
    try {
      node.disconnect();
    } catch {
      /* already disconnected */
    }
  }
}
