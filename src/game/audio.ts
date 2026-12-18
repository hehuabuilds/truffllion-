/**
 * Tiny synthesised chiptune SFX (WebAudio, no assets). Nothing plays until
 * unlock() is called from a user gesture, and everything respects `enabled`.
 */
export type SoundName =
  | "click" | "snort" | "dig" | "crumble" | "thump" | "chime" | "rare" | "legend" | "wrong" | "buzz" | "doze" | "step" | "tick" | "type";

class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private ambience: { stop: () => void } | null = null;
  private ambientLayer = 0;
  enabled = true;

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.5 : 0;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(on ? 0.5 : 0, this.ctx.currentTime, 0.03);
    if (on) this.setAmbience(this.ambientLayer);
    else this.ambience?.stop();
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slide?: number) {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, filter: BiquadFilterType, freq: number, when = 0, q = 1, sweepTo?: number) {
    const { ctx, master, noiseBuf } = this;
    if (!ctx || !master || !noiseBuf) return;
    const t = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.playbackRate.value = 0.5 + Math.random();
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  play(name: SoundName, tier = 1) {
    if (!this.enabled || !this.ctx) return;
    switch (name) {
      case "click":
        this.tone(880, 0.05, "square", 0.08);
        this.tone(1320, 0.04, "square", 0.05, 0.03);
        break;
      case "type":
        this.tone(1200 + Math.random() * 300, 0.02, "square", 0.025);
        break;
      case "tick":
        this.tone(1600, 0.03, "square", 0.04);
        break;
      case "snort":
        // two nasal grunts: band-passed noise + low buzz
        for (const w of [0, 0.16]) {
          this.noise(0.12, 0.35, "bandpass", 700, w, 4, 380);
          this.tone(150, 0.1, "sawtooth", 0.06, w, 95);
        }
        break;
      case "dig":
        this.noise(0.07, 0.22, "lowpass", 900 + Math.random() * 500, 0, 1);
        break;
      case "crumble":
        for (let i = 0; i < 6; i++) this.noise(0.12, 0.2, "lowpass", 600 - i * 60, i * 0.05, 1);
        this.tone(90, 0.3, "triangle", 0.12, 0, 50);
        break;
      case "thump":
        this.tone(110, 0.18, "triangle", 0.25, 0, 45);
        this.noise(0.15, 0.25, "lowpass", 400, 0, 1);
        break;
      case "chime": {
        const scales: Record<number, number[]> = {
          1: [523, 659],
          2: [523, 659, 784],
          3: [587, 740, 880, 1175],
          4: [659, 831, 988, 1319, 1661],
          5: [784, 988, 1175, 1568, 1976, 2349],
        };
        (scales[tier] ?? scales[1]).forEach((f, i) => this.tone(f, 0.18 + i * 0.02, tier >= 3 ? "square" : "triangle", 0.09, i * 0.07));
        break;
      }
      case "rare": {
        const base = tier >= 5 ? 1046 : 880;
        for (let i = 0; i < 10; i++) this.tone(base * (1 + (i % 5) * 0.25), 0.08, "square", 0.05, 0.2 + i * 0.045);
        this.tone(base / 2, 0.6, "triangle", 0.12, 0.2);
        break;
      }
      case "legend":
        [523, 659, 784, 1046, 784, 1046, 1319, 1568].forEach((f, i) => this.tone(f, 0.22, "square", 0.07, i * 0.12));
        this.tone(262, 1.6, "triangle", 0.14, 0);
        for (let i = 0; i < 16; i++) this.tone(2000 + Math.random() * 1500, 0.05, "sine", 0.03, 0.9 + i * 0.06);
        break;
      case "wrong":
        this.tone(330, 0.14, "square", 0.07, 0, 262);
        this.tone(247, 0.24, "square", 0.07, 0.13, 196);
        break;
      case "buzz":
        this.tone(98, 0.3, "sawtooth", 0.09, 0);
        this.tone(104, 0.3, "square", 0.05, 0);
        break;
      case "doze":
        this.tone(392, 0.3, "triangle", 0.06, 0, 330);
        this.tone(330, 0.4, "triangle", 0.05, 0.28, 262);
        break;
      case "step":
        this.noise(0.03, 0.06, "highpass", 2000);
        break;
    }
  }

  /** Low drone + occasional drips; deeper layers get darker, more mysterious beds. */
  setAmbience(layer: number) {
    this.ambientLayer = layer;
    const { ctx, master, noiseBuf } = this;
    if (!ctx || !master || !noiseBuf || !this.enabled) return;
    this.ambience?.stop();
    if (layer <= 0) {
      this.ambience = null;
      return;
    }
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setTargetAtTime(0.05 + Math.min(layer, 6) * 0.008, ctx.currentTime, 1.5);
    g.connect(master);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 260 - layer * 25;
    src.connect(lp).connect(g);
    src.start();
    const drone = ctx.createOscillator();
    drone.type = "sine";
    drone.frequency.value = [0, 65, 58, 55, 49, 44, 41][layer] ?? 41;
    const dg = ctx.createGain();
    dg.gain.value = layer >= 4 ? 0.35 : 0.2;
    drone.connect(dg).connect(g);
    drone.start();
    const drips = window.setInterval(() => {
      if (Math.random() < 0.35 && this.enabled) this.tone(1400 + Math.random() * 900, 0.09, "sine", 0.025, 0, 700);
    }, 1400);
    this.ambience = {
      stop: () => {
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
        window.clearInterval(drips);
        setTimeout(() => {
          src.stop();
          drone.stop();
        }, 1500);
      },
    };
  }
}

export const sound = new Sound();
