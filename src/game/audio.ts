import {
  ARP_PATTERN,
  BASS_PATTERN,
  DRUM_PATTERN,
  getBgmTempo,
  getStepDurationSec,
  LEAD_PATTERN,
  midiToFreq,
  STEPS_PER_LOOP,
  type DrumHit,
} from './chiptuneData';
import type { DifficultyLevel, GamePhase } from './types';

export class SoiAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmRunning = false;
  private bgmPaused = false;
  private bgmPhase: GamePhase = 'title';
  private bgmDifficulty: DifficultyLevel = 'medium';
  private bgmStep = 0;
  private nextNoteTime = 0;
  private schedulerId: number | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public isBgmActive(): boolean {
    return this.bgmRunning && !this.bgmPaused && !this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
    if (muted) {
      this.stopScheduler();
    } else if (this.bgmRunning && !this.bgmPaused) {
      this.startScheduler();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.muted ? 0.0001 : 0.92, now, 0.02);
  }

  private getTargetBgmVolume(): number {
    return this.bgmPhase === 'title' ? 0.2 : 0.28;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;

      this.ctx = new AudioCtor();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0.0001 : 0.92;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.getTargetBgmVolume();
      this.bgmGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.96;
      this.sfxGain.connect(this.masterGain);

      // Reusable 1-second white noise buffer for retro percussion, dash whoosh, and hit cracks
      const sampleRate = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, sampleRate, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < sampleRate; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    return this.ctx;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.bgmRunning && !this.bgmPaused && this.schedulerId === null) {
      this.startScheduler();
    }
  }

  private duckBgm(duckRatio = 0.58, holdSec = 0.16): void {
    if (!this.ctx || !this.bgmGain || !this.bgmRunning || this.muted) return;
    const now = this.ctx.currentTime;
    const baseVol = this.getTargetBgmVolume();
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(baseVol * duckRatio, now, 0.012);
    this.bgmGain.gain.setTargetAtTime(baseVol, now + holdSec, 0.09);
  }

  private jitter(base: number, pct = 0.06): number {
    return base * (1 + (Math.random() * 2 - 1) * pct);
  }

  // =========================================================================
  // Pixel Arcade Chiptune BGM Engine (4-Channel Lookahead Sequencer)
  // =========================================================================

  public startBgm(phase: GamePhase, difficulty: DifficultyLevel): void {
    this.bgmPhase = phase;
    this.bgmDifficulty = difficulty;
    this.bgmRunning = true;
    this.bgmPaused = false;

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.bgmGain) {
      const now = ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(this.getTargetBgmVolume(), now, 0.06);
    }

    if (this.schedulerId === null) {
      this.bgmStep = 0;
      this.startScheduler();
    }
  }

  public setBgmDifficulty(difficulty: DifficultyLevel): void {
    this.bgmDifficulty = difficulty;
  }

  public pauseBgm(): void {
    if (!this.bgmRunning) return;
    this.bgmPaused = true;
    this.stopScheduler();
    if (this.ctx && this.bgmGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(0.0001, now, 0.04);
    }
  }

  public resumeBgm(): void {
    if (!this.bgmRunning) return;
    this.bgmPaused = false;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.bgmGain) {
      const now = ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(this.getTargetBgmVolume(), now, 0.05);
    }
    this.startScheduler();
  }

  public stopBgm(): void {
    this.bgmRunning = false;
    this.bgmPaused = false;
    this.stopScheduler();
    if (this.ctx && this.bgmGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(0.0001, now, 0.04);
    }
  }

  private startScheduler(): void {
    if (this.muted || !this.ctx) return;
    this.stopScheduler();
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.schedulerId = window.setInterval(() => {
      this.scheduleAhead();
    }, 28);
  }

  private stopScheduler(): void {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private scheduleAhead(): void {
    if (!this.ctx || !this.bgmGain || this.muted || !this.bgmRunning || this.bgmPaused) return;
    if (this.ctx.state !== 'running') return;

    const bpm = getBgmTempo(this.bgmPhase, this.bgmDifficulty);
    const stepDur = getStepDurationSec(bpm);
    const lookaheadSec = 0.12;

    // Catch up cleanly if tab lagged
    if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
      this.nextNoteTime = this.ctx.currentTime + 0.03;
    }

    while (this.nextNoteTime < this.ctx.currentTime + lookaheadSec) {
      this.scheduleStep(this.bgmStep, this.nextNoteTime, stepDur);
      this.nextNoteTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % STEPS_PER_LOOP;
    }
  }

  private scheduleStep(step: number, time: number, stepDur: number): void {
    if (!this.ctx || !this.bgmGain) return;

    // 1. Lead Square-Wave Melody
    const leadMidi = LEAD_PATTERN[step];
    if (leadMidi > 0) {
      this.playChipTone(
        this.ctx,
        this.bgmGain,
        midiToFreq(leadMidi),
        'square',
        time,
        stepDur * 1.45,
        0.2,
        2800,
      );
    }

    // 2. Crisp 8-Bit Chord Arpeggio (softer on title screen)
    const arpMidi = ARP_PATTERN[step];
    if (arpMidi > 0) {
      const arpVol = this.bgmPhase === 'title' ? 0.065 : 0.095;
      this.playChipTone(
        this.ctx,
        this.bgmGain,
        midiToFreq(arpMidi),
        'square',
        time,
        stepDur * 0.72,
        arpVol,
        2100,
      );
    }

    // 3. Punchy Retro Triangle Bass
    const bassMidi = BASS_PATTERN[step];
    if (bassMidi > 0) {
      this.playChipTone(
        this.ctx,
        this.bgmGain,
        midiToFreq(bassMidi),
        'triangle',
        time,
        stepDur * 1.65,
        0.34,
        1200,
      );
    }

    // 4. 8-Bit Percussion (Kick / Snare / Hi-Hat)
    const drum: DrumHit = DRUM_PATTERN[step];
    if (drum !== 0) {
      this.playChipDrum(this.ctx, this.bgmGain, drum, time);
    }
  }

  private playChipTone(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    type: OscillatorType,
    time: number,
    dur: number,
    volume: number,
    cutoffHz: number,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, time);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(time);
    osc.stop(time + dur + 0.01);
  }

  private playChipDrum(ctx: AudioContext, dest: AudioNode, hit: DrumHit, time: number): void {
    if (hit === 1) {
      // Tight NES-style pitch-drop Kick
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.08);
      gain.gain.setValueAtTime(0.36, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.09);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 0.1);
      return;
    }

    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (hit === 2) {
      // Snappy 8-bit Noise Snare + short body pop
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1850, time);
      filter.Q.setValueAtTime(0.9, time);
      gain.gain.setValueAtTime(0.22, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.095);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(time);
      src.stop(time + 0.1);
    } else if (hit === 3) {
      // Crisp 8-bit Hi-hat tick
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(6400, time);
      gain.gain.setValueAtTime(0.085, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.032);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(dest);
      src.start(time);
      src.stop(time + 0.036);
    }
  }

  // =========================================================================
  // Pixel Arcade Skill & Gameplay Sound Effects
  // =========================================================================

  /**
   * Skill 1 — Sonic Bark (เห่าไล่): Punchy 8-bit Dog Woof + Expanding Sonic Pulse Wave
   */
  public playBark(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.duckBgm(0.62, 0.18);

    // Layer 1: Crisp 8-bit square-wave playful "ARF-WOOF!" bark
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const startFreq = this.jitter(325, 0.07);
    osc.type = 'square';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 1.55, now + 0.042);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.54, now + 0.17);

    sub.type = 'triangle';
    sub.frequency.setValueAtTime(startFreq * 0.5, now);
    sub.frequency.exponentialRampToValueAtTime(startFreq * 0.34, now + 0.16);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1050, now);
    filter.Q.setValueAtTime(1.8, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.21);
    sub.stop(now + 0.21);

    // Layer 2: Arcade Sonic Shockwave Ring sweep (gives unmistakable skill activation punch!)
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'square';
    ring.frequency.setValueAtTime(880, now + 0.02);
    ring.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    ringGain.gain.setValueAtTime(0.001, now + 0.02);
    ringGain.gain.linearRampToValueAtTime(0.11, now + 0.035);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    ring.connect(ringGain);
    ringGain.connect(this.sfxGain);
    ring.start(now + 0.02);
    ring.stop(now + 0.25);

    // Layer 3: Brief crisp air burst
    if (this.noiseBuffer) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(1600, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.14, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      nSrc.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.sfxGain);
      nSrc.start(now);
      nSrc.stop(now + 0.08);
    }
  }

  /**
   * Skill 2 — Soi Dash (พุ่งหลบ): Rapid 8-Bit Rising Arpeggio + Turbo Wind Whoosh + Sub Punch
   */
  public playDash(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.duckBgm(0.58, 0.22);

    // Layer 1: High-energy 3-note 8-bit square arcade dash arpeggio (C5 -> G5 -> C6)
    const arpNotes = [523.25, 783.99, 1046.5];
    arpNotes.forEach((freq, i) => {
      const t = now + i * 0.03;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(this.jitter(freq, 0.02), t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.06);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.1);
    });

    // Layer 2: Filtered white-noise turbo dash whoosh
    if (this.noiseBuffer) {
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(650, now);
      nFilter.frequency.exponentialRampToValueAtTime(2900, now + 0.09);
      nFilter.frequency.exponentialRampToValueAtTime(800, now + 0.27);
      nFilter.Q.setValueAtTime(1.6, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.28, now + 0.03);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      nSrc.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.sfxGain);
      nSrc.start(now);
      nSrc.stop(now + 0.29);
    }

    // Layer 3: Snappy sub-kick launch thump
    const kick = ctx.createOscillator();
    const kGain = ctx.createGain();
    kick.type = 'triangle';
    kick.frequency.setValueAtTime(195, now);
    kick.frequency.exponentialRampToValueAtTime(52, now + 0.11);
    kGain.gain.setValueAtTime(0.26, now);
    kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    kick.connect(kGain);
    kGain.connect(this.sfxGain);
    kick.start(now);
    kick.stop(now + 0.13);
  }

  /**
   * Hit / Damage SFX (เวลาโดนตี / โดนชน):
   * Sharp Whack Crack + Classic 8-Bit Stepped Damage Buzz + Dog Yelp (+ Heavy Sub Crunch on Hard 2-heart hit!)
   */
  public playHurt(heavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.duckBgm(0.35, heavy ? 0.34 : 0.24);

    // Layer 1: Sharp impact slap / broom-whack crack (white noise transient)
    if (this.noiseBuffer) {
      const slap = ctx.createBufferSource();
      slap.buffer = this.noiseBuffer;
      const sFilter = ctx.createBiquadFilter();
      sFilter.type = 'bandpass';
      sFilter.frequency.setValueAtTime(heavy ? 1200 : 1750, now);
      sFilter.Q.setValueAtTime(0.8, now);

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(heavy ? 0.42 : 0.32, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.11 : 0.075));

      slap.connect(sFilter);
      sFilter.connect(sGain);
      sGain.connect(this.sfxGain);
      slap.start(now);
      slap.stop(now + 0.12);
    }

    // Layer 2: Iconic 8-bit stepped descending damage buzz (square wave)
    const buzz = ctx.createOscillator();
    const buzzGain = ctx.createGain();
    buzz.type = 'square';
    const steps = heavy ? [340, 235, 150, 82, 58] : [380, 265, 175, 105];
    const stepMs = heavy ? 0.055 : 0.05;
    steps.forEach((f, idx) => {
      buzz.frequency.setValueAtTime(f, now + idx * stepMs);
    });
    const totalBuzzDur = steps.length * stepMs + 0.06;
    buzzGain.gain.setValueAtTime(heavy ? 0.24 : 0.2, now);
    buzzGain.gain.exponentialRampToValueAtTime(0.001, now + totalBuzzDur);
    buzz.connect(buzzGain);
    buzzGain.connect(this.sfxGain);
    buzz.start(now);
    buzz.stop(now + totalBuzzDur + 0.01);

    // Layer 3: Quick cute dog "yip!" pitch-drop right after impact
    const yip = ctx.createOscillator();
    const yipGain = ctx.createGain();
    yip.type = 'triangle';
    const yipStart = now + 0.035;
    yip.frequency.setValueAtTime(this.jitter(790, 0.06), yipStart);
    yip.frequency.exponentialRampToValueAtTime(420, yipStart + 0.13);
    yipGain.gain.setValueAtTime(0.001, yipStart);
    yipGain.gain.linearRampToValueAtTime(0.22, yipStart + 0.015);
    yipGain.gain.exponentialRampToValueAtTime(0.001, yipStart + 0.15);
    yip.connect(yipGain);
    yipGain.connect(this.sfxGain);
    yip.start(yipStart);
    yip.stop(yipStart + 0.16);

    // Layer 4: Extra heavy low sub-thud for Hard mode 2-heart impacts!
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(heavy ? 125 : 105, now);
    thud.frequency.exponentialRampToValueAtTime(heavy ? 36 : 48, now + (heavy ? 0.2 : 0.12));
    thudGain.gain.setValueAtTime(heavy ? 0.42 : 0.24, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.22 : 0.13));
    thud.connect(thudGain);
    thudGain.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.23);
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Retro 8-bit arcade hop
    osc.type = 'square';
    const base = this.jitter(235, 0.05);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 2.25, now + 0.11);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playLand(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.065);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playPickup(isSkewer: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = isSkewer ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 987.77];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(this.jitter(freq, 0.02), t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playTukTukHonk(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [0, 0.13].forEach((offset) => {
      const t = now + offset;
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const gain = ctx.createGain();
      o1.type = 'sawtooth';
      o2.type = 'square';
      o1.frequency.setValueAtTime(440, t);
      o2.frequency.setValueAtTime(554.37, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.setValueAtTime(0.1, t + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

      o1.connect(filter);
      o2.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);

      o1.start(t);
      o2.start(t);
      o1.stop(t + 0.12);
      o2.stop(t + 0.12);
    });
  }

  public playCatScared(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.23);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playAuntieWarn(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    // Retro arcade "HEY!" alert + broom swing swish
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(580, now);
    osc.frequency.setValueAtTime(790, now + 0.06);
    osc.frequency.linearRampToValueAtTime(490, now + 0.19);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playGuardWarn(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    // 7-Soi store chime + shooing whistle alert!
    [987.77, 783.99].forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playQuestComplete(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    this.duckBgm(0.45, 0.4);
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3000, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.29);
    });
  }

  public playVictory(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    fanfare.forEach((freq, i) => {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, t);

      const isFinal = i === fanfare.length - 1;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (isFinal ? 0.72 : 0.2));
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + (isFinal ? 0.75 : 0.22));
    });
  }

  public playDefeat(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    [392, 349.23, 311.13, 261.63, 196].forEach((freq, i) => {
      const t = now + i * 0.13;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public dispose(): void {
    this.stopBgm();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.bgmGain = null;
      this.sfxGain = null;
      this.noiseBuffer = null;
    }
  }
}
