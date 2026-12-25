import type { BgmMode } from '../types';

const N = {
  C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98.0, A2: 110.0, B2: 123.47,
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, Gs4: 415.3, A4: 440.0, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0,
};

class AmbientMusicEngineImpl {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stepTimer: number | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private currentPreset: BgmMode = 'off';
  private stepIndex = 0;
  private volumePct = 38;
  private audioEl: HTMLAudioElement | null = null;
  private customUrl = '';

  attachAudioElement(el: HTMLAudioElement | null) {
    this.audioEl = el;
  }

  setCustomUrl(url: string) {
    this.customUrl = url;
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = (this.volumePct / 100) * 0.42;

      const warmFilter = ctx.createBiquadFilter();
      warmFilter.type = 'lowpass';
      warmFilter.frequency.value = 1180;
      warmFilter.Q.value = 0.45;

      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.29;
      const fbGain = ctx.createGain();
      fbGain.gain.value = 0.24;
      const echoFilter = ctx.createBiquadFilter();
      echoFilter.type = 'lowpass';
      echoFilter.frequency.value = 740;

      masterGain.connect(warmFilter);
      warmFilter.connect(ctx.destination);
      warmFilter.connect(delay);
      delay.connect(echoFilter);
      echoFilter.connect(fbGain);
      fbGain.connect(delay);
      echoFilter.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(pct: number) {
    this.volumePct = pct;
    const norm = Math.max(0, Math.min(1, Number(pct) / 100));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(norm * 0.42, this.ctx.currentTime, 0.08);
    }
    if (this.audioEl) {
      this.audioEl.volume = norm;
    }
  }

  private playWarmKey(freq: number, offset: number, dur: number, vol = 0.14) {
    if (!this.ctx || !this.masterGain || !freq) return;
    const t = this.ctx.currentTime + offset;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, t);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, t);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.11, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + Math.min(dur * 0.45, 0.8));

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.032);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(this.masterGain);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.06);
    osc2.stop(t + dur + 0.06);
  }

  private playSoftPad(freq: number, offset: number, dur: number, vol = 0.08) {
    if (!this.ctx || !this.masterGain || !freq) return;
    const t = this.ctx.currentTime + offset;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + dur + 0.08);
  }

  private startRainWhisper() {
    this.stopRainWhisper();
    if (!this.ctx || !this.masterGain) return;
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.18;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 640;
    const g = this.ctx.createGain();
    g.gain.value = 0.045;
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start();
    this.rainNode = src;
  }

  private stopRainWhisper() {
    if (this.rainNode) {
      try {
        this.rainNode.stop();
      } catch {
        // ignore
      }
      this.rainNode = null;
    }
  }

  private runTick() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (this.currentPreset === 'chess') {
      const bars = [
        { bass: N.A2, arp: [N.E3, N.A3, N.B3, N.C4, N.E4, N.C4] },
        { bass: N.F2, arp: [N.C3, N.F3, N.A3, N.C4, N.E4, N.A3] },
        { bass: N.D3, arp: [N.A3, N.D4, N.E4, N.F4, N.A4, N.F4] },
        { bass: N.E2, arp: [N.B2, N.E3, N.G3, N.B3, N.D4, N.B3] },
      ];
      const bar = bars[Math.floor(this.stepIndex / 6) % bars.length];
      const beat = this.stepIndex % 6;
      if (beat === 0) this.playSoftPad(bar.bass, 0, 2.7, 0.13);
      this.playWarmKey(bar.arp[beat], 0, 1.35, beat === 0 ? 0.13 : 0.095);
      if (beat === 3 && Math.random() > 0.35) this.playWarmKey(bar.arp[4] * 2, 0.02, 1.6, 0.045);
    } else if (this.currentPreset === 'bistro') {
      const chords = [
        { bass: N.C2, keys: [N.E3, N.G3, N.B3, N.D4], mel: [N.G4, N.E4, N.B4, N.D5] },
        { bass: N.A2, keys: [N.G3, N.C4, N.E4, N.G4], mel: [N.E4, N.C4, N.A4, N.G4] },
        { bass: N.D2, keys: [N.F3, N.A3, N.C4, N.E4], mel: [N.F4, N.A4, N.C5, N.E4] },
        { bass: N.G2, keys: [N.F3, N.A3, N.B3, N.E4], mel: [N.D4, N.E4, N.G4, N.B4] },
      ];
      const ch = chords[Math.floor(this.stepIndex / 4) % chords.length];
      const beat = this.stepIndex % 4;
      if (beat === 0) {
        this.playSoftPad(ch.bass, 0, 2.5, 0.14);
        ch.keys.forEach((f, idx) => this.playWarmKey(f, idx * 0.045, 2.1, 0.078));
      } else if (beat === 2) {
        this.playWarmKey(ch.keys[1], 0, 1.1, 0.06);
        this.playWarmKey(ch.keys[3], 0.03, 1.1, 0.06);
      }
      if (beat === 1 || beat === 3) {
        const mNote = ch.mel[(this.stepIndex + beat) % ch.mel.length];
        if (Math.random() > 0.25) this.playWarmKey(mNote, 0.06, 1.15, 0.07);
      }
    } else if (this.currentPreset === 'lounge') {
      const pads = [
        [N.F2, N.C3, N.A3, N.E4, N.G4],
        [N.E2, N.B2, N.G3, N.D4, N.B4],
        [N.D2, N.A2, N.F3, N.C4, N.E4],
        [N.C2, N.G2, N.E3, N.B3, N.D4],
      ];
      const chord = pads[this.stepIndex % pads.length];
      chord.forEach((f, idx) => {
        if (idx < 3) this.playSoftPad(f, idx * 0.14, 3.6, 0.085);
        else this.playWarmKey(f, 0.35 + idx * 0.28, 2.8, 0.06);
      });
    } else if (this.currentPreset === 'rain_piano') {
      const bars = [
        { bass: N.E2, keys: [N.G3, N.B3, N.Fs4, N.D4] },
        { bass: N.C2, keys: [N.G3, N.B3, N.E4, N.G4] },
        { bass: N.G2, keys: [N.B3, N.D4, N.E4, N.B4] },
        { bass: N.D2, keys: [N.A3, N.Fs4, N.E4, N.A4] },
      ];
      const bar = bars[Math.floor(this.stepIndex / 4) % bars.length];
      const beat = this.stepIndex % 4;
      if (beat === 0) this.playSoftPad(bar.bass, 0, 2.9, 0.11);
      if (beat === 0 || beat === 2) this.playWarmKey(bar.keys[beat], 0, 1.9, 0.1);
      if ((beat === 1 || beat === 3) && Math.random() > 0.3) {
        this.playWarmKey(bar.keys[beat], 0.08, 1.7, 0.075);
      }
    }
    this.stepIndex++;
  }

  stop() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    this.stopRainWhisper();
    this.currentPreset = 'off';
    if (this.audioEl) {
      try {
        this.audioEl.pause();
      } catch {
        // ignore
      }
    }
  }

  start(mode: BgmMode, blocked: boolean, volumePct: number) {
    this.volumePct = volumePct;
    this.stop();
    if (!mode || mode === 'off' || blocked) return;

    if (mode === 'custom') {
      if (!this.customUrl || !this.audioEl) return;
      if (this.audioEl.src !== this.customUrl) this.audioEl.src = this.customUrl;
      this.audioEl.volume = Math.max(0, Math.min(1, volumePct / 100));
      this.audioEl.play().catch(() => {});
      this.currentPreset = 'custom';
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    this.currentPreset = mode;
    this.stepIndex = 0;
    this.setVolume(volumePct);
    if (mode === 'rain_piano') this.startRainWhisper();

    const intervalMs =
      mode === 'chess' ? 460 : mode === 'bistro' ? 620 : mode === 'lounge' ? 2800 : 720;
    this.runTick();
    this.stepTimer = window.setInterval(() => this.runTick(), intervalMs);
  }

  resumeIfNeeded(mode: BgmMode, blocked: boolean, volumePct: number) {
    if (!mode || mode === 'off' || blocked) return;
    if (mode === 'custom') {
      if (this.audioEl && this.customUrl && this.audioEl.paused) {
        this.audioEl.play().catch(() => {});
      }
    } else {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.stepTimer === null) {
        this.start(mode, blocked, volumePct);
      }
    }
  }
}

export const AmbientMusicEngine = new AmbientMusicEngineImpl();
