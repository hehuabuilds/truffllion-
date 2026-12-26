import { hash2 } from "../rng";
import { TIERS, type Tier } from "../tiers";
import { C, css, SOIL, bayer } from "./palette";
import { PixBuf } from "./pixbuf";
import { drawGlyph, pigFrame, PIG_AX, PIG_AY, PIG_H, PIG_W, type PigPose } from "./pig";
import { buildSurface, drawSky, type SurfaceArt } from "./surface";
import {
  BACK_FACTOR, CHUNK_H, depthToY, generateBackChunk, generateChunk, HALL_FLOOR, layerOfY,
  PEDESTAL_X, SHAFT_X, WORLD_BOTTOM, WORLD_W, type Chunk, type Spark,
} from "./world";

export type Sfx = "dig" | "crumble" | "thump" | "chime" | "rare" | "legend" | "wrong" | "snort" | "doze" | "step";
type Anim = "idle" | "sniff" | "walk" | "dig" | "fall" | "discover" | "celebrate" | "wrong" | "doze" | "sleep";
export type Mode = "home" | "play" | "end";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: number;
  kind: "dot" | "spark" | "glyph" | "puff" | "spore";
  g?: string;
  grav: number;
}

interface Butterfly {
  x: number;
  y: number;
  hx: number;
  color: number;
  ph: number;
}

const TIER_ITEM: Record<number, [number, number, number]> = {
  1: [C.truffle, C.truffleLight, C.truffleDark],
  2: [0x2f8a34, 0x8ff07a, 0x123a18],
  3: [0x2a62c0, 0x8fd0ff, 0x10264e],
  4: [0x6a32b0, 0xd8a8ff, 0x2a1050],
  5: [C.gold, C.goldLight, C.goldDark],
};

function truffleSprite(tier: number, big = false): HTMLCanvasElement {
  const s = big ? 2 : 1;
  const b = new PixBuf(12 * s, 10 * s);
  const [base, light, dark] = TIER_ITEM[tier] ?? TIER_ITEM[1];
  b.ellipse(6 * s, 5 * s, 5 * s, 4 * s, base, dark, light);
  for (let i = 0; i < 5 * s; i++) b.put(3 * s + ((i * 7) % (6 * s)), 3 * s + ((i * 3) % (4 * s)), light);
  if (tier === 2) {
    b.put(6 * s, 0, 0x6fa84a);
    b.put(7 * s, 0, 0x6fa84a);
  }
  b.outline(0x1a1014);
  return b.toCanvas();
}

export class Engine {
  private ctx: CanvasRenderingContext2D;
  W = 200;
  H = 200;
  private scale = 2;
  private dpr = 1;
  private chunks = new Map<number, Chunk>();
  private backs = new Map<number, HTMLCanvasElement>();
  private surf: SurfaceArt;
  private items: HTMLCanvasElement[] = [];
  private legendSprite: HTMLCanvasElement;
  private halo: HTMLCanvasElement;
  private vignettes: HTMLCanvasElement[] = [];
  private raf = 0;
  private lastTs = 0;
  t = 0;

  mode: Mode = "home";
  reduced = false;
  homeFrac = 0.56;
  pigFrac = 0.45;
  endFrac = 0.4;
  private cam = -120;

  private pig = { x: SHAFT_X, y: 0, anim: "idle" as Anim, animT: 0, face: 1, rot: false, hop: 0 };
  private depthM = 0;
  private shaftY = 0;
  private nooks: number[] = [];
  private motion: { target: number; v: number; accel: number; vmax: number; done: () => void } | null = null;
  private walk: { x: number; done: () => void } | null = null;
  private timers: { at: number; r: () => void }[] = [];
  private busy = false;
  private wanderAt = 2;
  private item: { tier: number; t: number } | null = null;
  private legendLit = false;
  private particles: Particle[] = [];
  private butterflies: Butterfly[] = [];
  private shake = 0;
  private flash = 0;
  private flashColor = "#fff0a8";
  private lastLayer = 0;
  private digTick = 0;

  onDepth?: (m: number) => void;
  onSfx?: (s: Sfx, tier?: number) => void;
  onLayer?: (layer: number) => void;
  /** Called every frame: camera top (world px), CSS px per world px, pig world y. */
  onView?: (cam: number, cssPerPx: number, pigY: number, mode: Mode) => void;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d", { alpha: false })!;
    this.surf = buildSurface();
    for (let t = 1; t <= 5; t++) this.items[t] = truffleSprite(t);
    this.legendSprite = truffleSprite(5, true);
    const hb = new PixBuf(56, 56);
    for (let y = 0; y < 56; y++)
      for (let x = 0; x < 56; x++) {
        const r = Math.hypot(x - 27.5, y - 27.5) / 28;
        if (r < 1 && bayer(x, y) < (1 - r) * 0.75) hb.put(x, y, r < 0.45 ? 0xfff0a8 : 0xf0c95a);
      }
    this.halo = hb.toCanvas();
    for (let i = 0; i < 3; i++)
      this.butterflies.push({ x: 60 + i * 90, y: -14 - i * 4, hx: 60 + i * 90, color: [0xf4efe0, 0xf0a040, 0x8fc8f0][i], ph: i * 2 });
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.timers.forEach((t) => t.r());
    this.timers = [];
  }

  resize() {
    const parent = this.canvas.parentElement!;
    const dpr = window.devicePixelRatio || 1;
    const devW = Math.max(1, Math.round(parent.clientWidth * dpr));
    const devH = Math.max(1, Math.round(parent.clientHeight * dpr));
    let scale = Math.max(2, Math.ceil(devW / WORLD_W));
    while (scale > 2 && devH / scale < 150) scale--;
    this.scale = scale;
    this.dpr = dpr;
    this.W = Math.ceil(devW / scale);
    this.H = Math.ceil(devH / scale);
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.canvas.style.width = `${(this.W * scale) / dpr}px`;
    this.canvas.style.height = `${(this.H * scale) / dpr}px`;
    this.ctx.imageSmoothingEnabled = false;
    this.buildVignettes();
  }

  private buildVignettes() {
    this.vignettes = [];
    const { W, H } = this;
    for (let lvl = 0; lvl < 4; lvl++) {
      const b = new PixBuf(W, H);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const dx = (x - W / 2) / (W / 2);
          const dy = (y - H / 2) / (H / 2);
          const d = Math.sqrt(dx * dx * 0.8 + dy * dy) - (1.02 - lvl * 0.1);
          if (d > 0 && bayer(x, y) < d * (0.7 + lvl * 0.2)) b.put(x, y, 0x07050c);
        }
      this.vignettes.push(b.toCanvas());
    }
  }

  /* ----------------------------- control ----------------------------- */

  setMode(m: Mode) {
    this.mode = m;
  }

  /** Jump straight to a depth (restoring a game in progress or a finished one). */
  setDepthInstant(m: number, nookDepths: number[], anim: Anim = "idle", legend = false) {
    this.depthM = m;
    this.pig.y = depthToY(m);
    this.pig.x = SHAFT_X;
    this.shaftY = this.pig.y;
    this.nooks = nookDepths.map(depthToY);
    this.legendLit = legend;
    if (legend) {
      this.pig.y = HALL_FLOOR;
      this.pig.x = PEDESTAL_X - 22;
      this.shaftY = Math.max(this.shaftY, depthToY(m));
    }
    this.pig.rot = false;
    this.setAnim(anim);
    this.lastLayer = layerOfY(this.pig.y);
    this.snapCamera();
    this.onDepth?.(m);
  }

  /** Drop whatever is going on and put the pig back on fresh grass, ready for another dig. */
  restart() {
    this.timers = [];
    this.motion = null;
    this.walk = null;
    this.item = null;
    this.busy = false;
    this.setMode("home");
    this.setDepthInstant(0, []);
    this.onLayer?.(0);
  }

  snapCamera() {
    this.cam = this.camTarget();
  }

  private camTarget(): number {
    if (this.mode === "home") return -this.H * this.homeFrac;
    const t = this.pig.y - this.H * (this.mode === "end" ? this.endFrac : this.pigFrac);
    return Math.min(t, WORLD_BOTTOM - this.H);
  }

  private setAnim(a: Anim) {
    this.pig.anim = a;
    this.pig.animT = 0;
  }

  private wait(sec: number): Promise<void> {
    const s = this.reduced ? sec * 0.6 : sec;
    return new Promise((r) => this.timers.push({ at: this.t + s, r }));
  }

  private moveTo(targetM: number, v: number, accel = 0, vmax = v): Promise<void> {
    return new Promise((done) => (this.motion = { target: targetM, v, accel, vmax, done }));
  }

  private walkTo(x: number): Promise<void> {
    if (Math.abs(this.pig.x - x) < 1) return Promise.resolve();
    this.pig.face = x > this.pig.x ? 1 : -1;
    this.setAnim("walk");
    return new Promise((done) => (this.walk = { x, done }));
  }

  /** Called when Play is pressed: trot to the dig spot and give the ground a sniff. */
  async begin() {
    this.busy = true;
    this.setMode("play");
    await this.walkTo(SHAFT_X);
    this.pig.face = 1;
    this.setAnim("sniff");
    this.onSfx?.("snort");
    await this.wait(0.6);
    this.setAnim("idle");
    this.busy = false;
  }

  async dig(tier: Tier, meters: number) {
    this.busy = true;
    const from = this.depthM;
    const to = from + meters;
    // 1. discovery
    this.pig.face = 1;
    this.item = { tier, t: 0 };
    this.setAnim("discover");
    this.onSfx?.("chime", tier);
    this.burstSparkles(this.pig.x + 6, this.pig.y - 30, tier);
    await this.wait(tier >= 4 ? 1.0 : 0.65);
    this.item = null;
    // 2. dig in
    this.pig.rot = true;
    this.setAnim("dig");
    const digM = tier <= 1 ? meters : Math.min(meters, 26);
    await this.moveTo(from + digM, 62);
    // 3. break through and fall
    if (to > from + digM) {
      this.onSfx?.("crumble");
      this.burstDirt(this.pig.x, this.pig.y, 22);
      this.setAnim("fall");
      await this.moveTo(to, 60, 820, 520);
    }
    // 4. land
    this.pig.rot = false;
    this.nooks.push(this.pig.y);
    this.burstDust(this.pig.x, this.pig.y, 6 + tier * 3);
    this.onSfx?.("thump");
    if (!this.reduced) this.shake = Math.min(5, 1 + tier);
    if (tier >= 3) {
      this.setAnim("celebrate");
      if (tier === 5) {
        this.onSfx?.("rare", 5);
        if (!this.reduced) {
          this.flash = 0.55;
          this.flashColor = "#fff0a8";
        }
        this.burstGold(this.pig.x, this.pig.y - 14, 46);
      } else if (tier === 4) {
        this.onSfx?.("rare", 4);
        this.burstGold(this.pig.x, this.pig.y - 14, 20);
      }
      await this.wait(tier === 5 ? 1.5 : tier === 4 ? 1.15 : 0.8);
    } else {
      this.setAnim("sniff");
      await this.wait(0.45);
    }
    this.setAnim("idle");
    this.busy = false;
  }

  async miss(kind: "wrong" | "timeout") {
    this.busy = true;
    this.pig.face = 1;
    this.setAnim(kind === "timeout" ? "doze" : "wrong");
    this.onSfx?.(kind === "timeout" ? "doze" : "wrong");
    await this.wait(1.2);
    this.setAnim("idle");
    this.busy = false;
  }

  /** End of game: either a nap where the pig stopped, or the legendary truffle. */
  async finale(legend: boolean) {
    this.busy = true;
    if (legend) {
      this.pig.rot = true;
      this.setAnim("fall");
      this.onSfx?.("crumble");
      await new Promise<void>((done) => {
        this.motion = { target: Number.NaN, v: 80, accel: 600, vmax: 360, done };
      });
      this.pig.rot = false;
      this.burstDust(this.pig.x, this.pig.y, 14);
      this.onSfx?.("thump");
      if (!this.reduced) this.shake = 4;
      await this.wait(0.4);
      await this.walkTo(PEDESTAL_X - 22);
      this.pig.face = 1;
      this.setAnim("discover");
      this.legendLit = true;
      this.onSfx?.("legend");
      if (!this.reduced) {
        this.flash = 0.8;
        this.flashColor = "#fff6c8";
      }
      this.burstGold(PEDESTAL_X, HALL_FLOOR - 22, 70);
      await this.wait(2.2);
      this.setAnim("celebrate");
      await this.wait(1.4);
    }
    this.setAnim("sleep");
    this.busy = false;
  }

  /* ------------------------------ loop ------------------------------- */

  private frame = (ts: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, this.lastTs ? (ts - this.lastTs) / 1000 : 0.016);
    this.lastTs = ts;
    this.update(dt);
    this.render();
    this.onView?.(this.cam, this.scale / this.dpr, this.pig.y, this.mode);
  };

  private update(dt: number) {
    this.t += dt;
    this.pig.animT += dt;
    if (this.item) this.item.t += dt;

    for (let i = this.timers.length - 1; i >= 0; i--)
      if (this.timers[i].at <= this.t) {
        const tm = this.timers[i];
        this.timers.splice(i, 1);
        tm.r();
      }

    // vertical motion (digging / falling)
    if (this.motion) {
      const m = this.motion;
      m.v = Math.min(m.vmax, m.v + m.accel * dt);
      if (Number.isNaN(m.target)) {
        // legendary drop: fall in world space to the hall floor
        this.pig.y = Math.min(HALL_FLOOR, this.pig.y + m.v * dt);
        this.shaftY = Math.max(this.shaftY, this.pig.y);
        this.trailDirt(dt);
        if (this.pig.y >= HALL_FLOOR) {
          this.motion = null;
          m.done();
        }
      } else {
        this.depthM = Math.min(m.target, this.depthM + m.v * dt);
        this.pig.y = depthToY(this.depthM);
        this.shaftY = Math.max(this.shaftY, this.pig.y);
        this.onDepth?.(this.depthM);
        this.trailDirt(dt);
        if (this.depthM >= m.target) {
          this.motion = null;
          m.done();
        }
      }
      const L = layerOfY(this.pig.y);
      if (L !== this.lastLayer) {
        this.lastLayer = L;
        this.onLayer?.(L);
      }
    }

    // walking
    if (this.walk) {
      const w = this.walk;
      const step = 28 * dt;
      if (Math.abs(w.x - this.pig.x) <= step) {
        this.pig.x = w.x;
        this.walk = null;
        this.setAnim("idle");
        w.done();
      } else this.pig.x += Math.sign(w.x - this.pig.x) * step;
    }

    // home wandering
    if (this.mode === "home" && !this.busy && !this.walk && this.t > this.wanderAt) {
      const r = hash2(Math.floor(this.t * 10), 1, 3);
      if (r < 0.45) {
        const x = 132 + Math.floor(hash2(Math.floor(this.t * 10), 2, 3) * 56);
        this.walkTo(x).then(() => this.setAnim("idle"));
      } else if (r < 0.8) {
        this.setAnim("sniff");
        if (r < 0.6) this.onSfx?.("snort");
      } else this.setAnim("idle");
      this.wanderAt = this.t + 2 + hash2(Math.floor(this.t * 10), 4, 3) * 3;
    }

    // celebrate hop
    this.pig.hop = this.pig.anim === "celebrate" && !this.reduced ? Math.abs(Math.sin(this.pig.animT * 9)) * 6 : 0;

    // camera
    const k = this.reduced ? 14 : this.motion ? 7 : 5;
    this.cam += (this.camTarget() - this.cam) * (1 - Math.exp(-dt * k));

    this.shake = Math.max(0, this.shake - dt * 14);
    this.flash = Math.max(0, this.flash - dt * 1.4);

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "spore") p.x += Math.sin(this.t * 2 + p.max * 7) * 4 * dt;
    }
    this.ambient(dt);

    // butterflies
    for (const b of this.butterflies) {
      b.ph += dt;
      b.x = b.hx + Math.sin(b.ph * 0.7) * 24 + Math.sin(b.ph * 2.3) * 4;
      b.y = -14 + Math.sin(b.ph * 1.3) * 6 + Math.sin(b.ph * 3.1) * 2;
      if (this.reduced) b.ph -= dt * 0.8;
    }

    // pig-specific particles
    if (this.pig.anim === "sniff" && Math.floor(this.pig.animT * 6) !== Math.floor((this.pig.animT - dt) * 6) && hash2(Math.floor(this.t * 60), 7) < 0.5)
      this.spawn({ x: this.pig.x + 14 * this.pig.face, y: this.pig.y - 10, vx: 8 * this.pig.face, vy: -6, max: 0.5, color: 0xe8e0d0, kind: "puff", grav: 0 });
    if ((this.pig.anim === "sleep" || this.pig.anim === "doze") && Math.floor(this.pig.animT / 1.1) !== Math.floor((this.pig.animT - dt) / 1.1))
      this.spawn({ x: this.pig.x + 6, y: this.pig.y - 18, vx: 5, vy: -9, max: 2.2, color: 0xf4e9d8, kind: "glyph", g: hash2(Math.floor(this.t), 8) < 0.5 ? "z" : "Z", grav: 0 });

    // precompute chunks ahead of the pig when idle
    if (!this.motion) {
      const kAhead = Math.floor((this.pig.y + this.H) / CHUNK_H);
      for (let k = Math.floor(this.pig.y / CHUNK_H); k <= kAhead + 3; k++) {
        if (k >= 0 && k * CHUNK_H < WORLD_BOTTOM && !this.chunks.has(k)) {
          this.chunk(k);
          break;
        }
      }
    }
  }

  private spawn(p: Omit<Particle, "life">) {
    if (this.particles.length > 600) return;
    this.particles.push({ ...p, life: 0 });
  }

  private layerColors(y: number) {
    const P = SOIL[Math.max(1, layerOfY(y))];
    return [P.a, P.b, P.c, P.s1];
  }

  private trailDirt(dt: number) {
    this.digTick += dt;
    const falling = this.pig.anim === "fall";
    const every = falling ? 0.03 : 0.045;
    if (this.digTick < every) return;
    this.digTick = 0;
    if (!falling && hash2(Math.floor(this.t * 40), 3) < 0.35) this.onSfx?.("dig");
    const cols = this.layerColors(this.pig.y);
    const n = this.reduced ? 1 : falling ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const r1 = hash2(Math.floor(this.t * 1000), i, 1);
      const r2 = hash2(Math.floor(this.t * 1000), i, 2);
      this.spawn({
        x: this.pig.x + (r1 - 0.5) * 16,
        y: this.pig.y - (falling ? 30 : 4),
        vx: (r1 - 0.5) * (falling ? 20 : 70),
        vy: falling ? -40 - r2 * 60 : -50 - r2 * 50,
        max: 0.6 + r2 * 0.4,
        color: cols[Math.floor(r2 * 4)],
        kind: "dot",
        grav: falling ? 0 : 260,
      });
    }
  }

  private burstDirt(x: number, y: number, n: number) {
    const cols = this.layerColors(y);
    for (let i = 0; i < (this.reduced ? n / 3 : n); i++) {
      const a = hash2(i, Math.floor(this.t * 100), 11) * Math.PI * 2;
      const s = 30 + hash2(i, Math.floor(this.t * 100), 12) * 70;
      this.spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, max: 0.9, color: cols[i % 4], kind: "dot", grav: 300 });
    }
  }

  private burstDust(x: number, y: number, n: number) {
    for (let i = 0; i < (this.reduced ? n / 3 : n); i++) {
      const dir = i % 2 ? 1 : -1;
      const r = hash2(i, Math.floor(this.t * 100), 13);
      this.spawn({ x: x + dir * (4 + r * 8), y: y - 1, vx: dir * (10 + r * 30), vy: -5 - r * 10, max: 0.5 + r * 0.4, color: 0xb8a48a, kind: "puff", grav: 0 });
    }
  }

  private burstSparkles(x: number, y: number, tier: number) {
    const col = parseInt((TIERS[tier as Tier]?.color ?? "#ffffff").slice(1), 16);
    const n = this.reduced ? 3 : 4 + tier * 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const s = 18 + tier * 6;
      this.spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, max: 0.7, color: col, kind: "spark", grav: 0 });
    }
  }

  private burstGold(x: number, y: number, n: number) {
    for (let i = 0; i < (this.reduced ? n / 4 : n); i++) {
      const r1 = hash2(i, Math.floor(this.t * 100), 14);
      const r2 = hash2(i, Math.floor(this.t * 100), 15);
      this.spawn({
        x, y,
        vx: (r1 - 0.5) * 140,
        vy: -60 - r2 * 120,
        max: 1.4 + r2,
        color: r1 > 0.6 ? C.goldLight : r1 > 0.3 ? C.gold : C.goldDark,
        kind: r2 > 0.7 ? "spark" : "dot",
        grav: 160,
      });
    }
  }

  private ambient(dt: number) {
    const L = layerOfY(this.cam + this.H / 2);
    const rate = [0, 1, 1.5, 4, 3, 10, 9][L] * (this.reduced ? 0.3 : 1);
    if (hash2(Math.floor(this.t * 120), 21) < rate * dt) {
      const cols = [
        [0xe8e0d0], [0xcbb08a], [0xcbb08a], [0xd8f0d0, 0x9af0c8], [0xb8d8f0], [0x8ff0f0, 0xc9a0ff, 0x6ff0c0], [0xfff0a8, 0xf0c95a],
      ][L];
      const r1 = hash2(Math.floor(this.t * 120), 22);
      const r2 = hash2(Math.floor(this.t * 120), 23);
      this.spawn({
        x: (WORLD_W - this.W) / 2 + r1 * this.W,
        y: this.cam + this.H * (0.3 + r2 * 0.8),
        vx: 0,
        vy: -4 - r2 * 6,
        max: 4 + r2 * 4,
        color: cols[Math.floor(r2 * cols.length)],
        kind: "spore",
        grav: 0,
      });
    }
    // chimney smoke on the surface
    if (this.cam < 40 && hash2(Math.floor(this.t * 30), 24) < 2.2 * dt * 30 * 0.05) {
      this.spawn({ x: this.surf.chimney.x + 1, y: this.surf.chimney.y, vx: 3, vy: -7, max: 3, color: 0xe6e6e0, kind: "puff", grav: 0 });
    }
  }

  /* ----------------------------- render ------------------------------ */

  private chunk(k: number): Chunk {
    let c = this.chunks.get(k);
    if (!c) {
      c = generateChunk(k);
      this.chunks.set(k, c);
    }
    return c;
  }

  private back(k: number): HTMLCanvasElement {
    let c = this.backs.get(k);
    if (!c) {
      c = generateBackChunk(k);
      this.backs.set(k, c);
    }
    return c;
  }

  private render() {
    const { ctx, W, H } = this;
    const sh = this.shake > 0 ? Math.round((hash2(Math.floor(this.t * 60), 1) - 0.5) * this.shake) : 0;
    const sv = this.shake > 0 ? Math.round((hash2(Math.floor(this.t * 60), 2) - 0.5) * this.shake) : 0;
    const cam = Math.round(this.cam) + sv;
    const ox = Math.floor((W - WORLD_W) / 2) + sh;
    const groundS = -cam;
    const L = layerOfY(cam + H / 2);

    ctx.fillStyle = css(SOIL[Math.max(1, L)].v);
    ctx.fillRect(0, 0, W, H);

    // --- back (parallax) layer, seen through caves ---
    if (groundS < H) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, Math.max(0, groundS), W, H);
      ctx.clip();
      const bc = Math.round(this.cam * BACK_FACTOR);
      const k0 = Math.max(0, Math.floor(bc / CHUNK_H));
      const k1 = Math.floor((bc + H) / CHUNK_H);
      for (let k = k0; k <= k1; k++) ctx.drawImage(this.back(k), ox, k * CHUNK_H - bc);
      ctx.restore();
    }

    // --- sky & surface ---
    if (groundS > 0) this.renderSurface(ox, cam, groundS);

    // --- front terrain ---
    const k0 = Math.max(0, Math.floor(cam / CHUNK_H));
    const k1 = Math.min(Math.floor((cam + H) / CHUNK_H), Math.floor(WORLD_BOTTOM / CHUNK_H));
    for (let k = k0; k <= k1; k++) ctx.drawImage(this.chunk(k).front, ox, k * CHUNK_H - cam);

    this.renderShaft(ox, cam);
    for (let k = k0; k <= k1; k++) this.renderSparks(this.chunk(k).sparks, ox, cam);
    this.renderLegend(ox, cam);
    this.renderPig(ox, cam);
    this.renderParticles(ox, cam);
    if (groundS > -20) this.renderButterflies(ox, cam);

    // depth darkness
    const v = L <= 2 ? -1 : L === 3 ? 0 : L === 4 ? 1 : 2;
    if (v >= 0 && this.vignettes[v]) ctx.drawImage(this.vignettes[v], 0, 0);

    if (this.flash > 0) {
      ctx.globalAlpha = Math.min(1, this.flash);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  private renderSurface(ox: number, cam: number, groundS: number) {
    const { ctx, W } = this;
    const gy = Math.min(groundS, this.H);
    drawSky(ctx, W, gy);
    const home = -this.H * this.homeFrac;
    const par = (f: number) => Math.round(-(home + (cam - home) * f));
    // clouds drift
    const cy = par(0.3);
    this.surf.clouds.forEach((c, i) => {
      const span = WORLD_W + 120;
      const drift = this.reduced ? 0 : this.t * (2 + i * 0.7);
      const x = ((i * 97 + drift) % span) - 60;
      ctx.drawImage(c, Math.round(ox + x), cy - 70 - i * 17 - (i % 2) * 12 + Math.round(home * 0.15));
    });
    ctx.drawImage(this.surf.far, ox, par(0.5) - this.surf.far.height - 6);
    ctx.drawImage(this.surf.hills, ox, par(0.75) - this.surf.hills.height + 2);
    // ground strip (meadow scenery sits on world y = 0)
    ctx.fillStyle = "#4f9a3a";
    ctx.fillRect(0, groundS - 1, W, 1);
    ctx.drawImage(this.surf.meadow, ox, groundS - this.surf.meadow.height);
    // dirt mounds around the hole once dug
    if (this.shaftY > 2) {
      ctx.fillStyle = css(0x8a6040);
      ctx.fillRect(ox + SHAFT_X - 16, groundS - 2, 5, 2);
      ctx.fillRect(ox + SHAFT_X - 15, groundS - 3, 3, 1);
      ctx.fillRect(ox + SHAFT_X + 11, groundS - 2, 5, 2);
      ctx.fillRect(ox + SHAFT_X + 12, groundS - 3, 3, 1);
    }
  }

  private renderShaft(ox: number, cam: number) {
    const { ctx, H } = this;
    if (this.shaftY <= 0) return;
    const y0 = Math.max(0, cam);
    const y1 = Math.min(this.shaftY + 3, cam + H);
    const nookSet = this.nooks;
    for (let y = y0; y < y1; y++) {
      const ch = this.chunks.get(Math.floor(y / CHUNK_H));
      if (ch && !ch.shaftSolid[y - ch.k * CHUNK_H]) continue;
      const P = SOIL[Math.max(1, layerOfY(y))];
      let half = 9;
      for (const n of nookSet) if (y > n - 20 && y <= n + 1) half = Math.max(half, 18 - Math.max(0, n - 16 - y));
      const jl = hash2(y, 1, 44) > 0.7 ? 1 : 0;
      const jr = hash2(y, 2, 44) > 0.7 ? 1 : 0;
      const sx = ox + SHAFT_X - half - jl;
      const w = half * 2 + jl + jr;
      const sy = y - cam;
      ctx.fillStyle = css(P.rim);
      ctx.fillRect(sx - 1, sy, w + 2, 1);
      ctx.fillStyle = css(P.v);
      ctx.fillRect(sx, sy, w, 1);
      ctx.fillStyle = css(P.back2);
      ctx.fillRect(sx, sy, 2, 1);
      if (hash2(y, 3, 44) > 0.93) ctx.fillRect(sx + 3 + Math.floor(hash2(y, 4, 44) * (w - 6)), sy, 1, 1);
    }
    // floors under each nook and the shaft bottom
    for (const n of [...nookSet, this.shaftY]) {
      const sy = Math.round(n) - cam;
      if (sy < -2 || sy > H) continue;
      const P = SOIL[Math.max(1, layerOfY(n))];
      const half = nookSet.includes(n) ? 18 : 9;
      ctx.fillStyle = css(P.floor);
      ctx.fillRect(ox + SHAFT_X - half, sy, half * 2, 1);
      ctx.fillStyle = css(P.a);
      ctx.fillRect(ox + SHAFT_X - half, sy + 1, half * 2, 2);
    }
  }

  private renderSparks(sparks: Spark[], ox: number, cam: number) {
    const { ctx, t } = this;
    for (const s of sparks) {
      const x = s.x + ox;
      const y = s.y - cam;
      if (y < -4 || y > this.H + 4) continue;
      const col = css(s.color);
      const ph = this.reduced ? s.phase : t + s.phase;
      switch (s.kind) {
        case "twinkle": {
          const v = Math.sin(ph * 3);
          if (v > 0.75) drawGlyph(ctx, "+", x - 1, y - 1, col);
          else if (v > -0.2) {
            ctx.fillStyle = col;
            ctx.fillRect(x, y, 1, 1);
          }
          break;
        }
        case "glow": {
          const v = 0.5 + 0.5 * Math.sin(ph * 1.7);
          ctx.globalAlpha = 0.25 * v;
          ctx.fillStyle = col;
          ctx.fillRect(x - 1, y, 3, 1);
          ctx.fillRect(x, y - 1, 1, 3);
          ctx.globalAlpha = 0.55 + 0.45 * v;
          ctx.fillRect(x, y, 1, 1);
          ctx.globalAlpha = 1;
          break;
        }
        case "eyes": {
          if ((ph % 4.3) > 0.18) {
            ctx.fillStyle = col;
            ctx.fillRect(x, y, 1, 1);
            ctx.fillRect(x + 3, y, 1, 1);
          }
          break;
        }
        case "torch": {
          const f = Math.floor(ph * 10);
          ctx.fillStyle = "#ffd060";
          ctx.fillRect(x, y - 1 - (f % 2), 1, 2);
          ctx.fillStyle = "#ff8a30";
          ctx.fillRect(x - (f % 3 === 0 ? 1 : 0), y, 2, 1);
          ctx.globalAlpha = 0.12;
          ctx.fillStyle = "#ffb040";
          ctx.fillRect(x - 4, y - 5, 9, 9);
          ctx.globalAlpha = 1;
          break;
        }
        case "drip": {
          const cyc = ph % 2.6;
          if (cyc < 1) {
            ctx.fillStyle = col;
            ctx.fillRect(x, y + Math.floor(cyc * cyc * 24), 1, cyc > 0.15 ? 2 : 1);
          }
          break;
        }
        case "bubble": {
          const cyc = ph % 1.9;
          if (cyc < 0.6) {
            ctx.fillStyle = col;
            ctx.fillRect(x + Math.floor(s.phase) % 6, y - Math.floor(cyc * 4), 1, 1);
          }
          break;
        }
      }
    }
  }

  private renderLegend(ox: number, cam: number) {
    const y = HALL_FLOOR - 14 - cam;
    if (y < -60 || y > this.H + 40) return;
    const { ctx } = this;
    const bob = this.reduced ? 0 : Math.round(Math.sin(this.t * 2) * 1.5);
    const x = ox + PEDESTAL_X;
    const cy = y - 11 + bob;
    const lit = this.legendLit;
    // halo + rays
    const rays = lit ? 10 : 6;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + (this.reduced ? 0 : this.t * 0.4);
      const len = (lit ? 18 : 9) + Math.sin(this.t * 3 + i) * 2;
      ctx.globalAlpha = lit ? 0.5 : 0.25;
      ctx.fillStyle = "#f0c95a";
      for (let r = 9; r < len; r += 2) ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
    }
    ctx.globalAlpha = (lit ? 0.45 : 0.2) + (this.reduced ? 0 : Math.sin(this.t * 2.4) * 0.08);
    ctx.drawImage(this.halo, x - 28, cy - 28);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.legendSprite, x - 12, cy - 10);
    if (hash2(Math.floor(this.t * 8), 3, 9) > 0.6) drawGlyph(ctx, "+", x - 10 + Math.floor(hash2(Math.floor(this.t * 8), 4) * 20), cy - 12 + Math.floor(hash2(Math.floor(this.t * 8), 5) * 22), "#fff6c8");
  }

  private pose(): PigPose {
    const { anim, animT: t } = this.pig;
    const blink = (this.t % 3.7) < 0.13;
    const base: PigPose = { body: 0, head: 0, snout: 0, ear: "flop", eyes: blink ? "closed" : "open", legs: "stand", mouth: false, tail: (Math.floor(this.t * 1.5) % 3 === 0 ? 1 : 0) as 0 | 1 };
    const breathe = this.reduced ? 0 : Math.floor(this.t / 0.9) % 2;
    switch (anim) {
      case "idle":
        return { ...base, body: breathe, ear: Math.floor(this.t / 2.9) % 5 === 0 ? "up" : "flop" };
      case "sniff": {
        const f = Math.floor(t * 8) % 2;
        return { ...base, head: f, snout: f ? 0 : -1, eyes: "closed" };
      }
      case "walk": {
        const f = Math.floor(t * 10) % 4;
        return { ...base, legs: `walk${f}` as PigPose["legs"], body: f % 2, ear: f < 2 ? "flop" : "back" };
      }
      case "dig":
        return { ...base, legs: (Math.floor(t * 14) % 2 ? "dig1" : "dig0"), eyes: "closed", ear: "back", body: Math.floor(t * 14) % 2 };
      case "fall":
        return { ...base, legs: "splay", eyes: "wide", ear: Math.floor(t * 10) % 2 ? "back" : "up", mouth: true };
      case "discover":
        return { ...base, head: -1, ear: "up", eyes: "happy", mouth: true };
      case "celebrate":
        return { ...base, ear: "up", eyes: "happy", mouth: true, legs: this.pig.hop > 2 ? "splay" : "stand" };
      case "wrong":
        return { ...base, head: 1, ear: "down", eyes: "sad" };
      case "doze":
        return { ...base, head: 1, ear: "down", eyes: "closed", body: breathe };
      case "sleep":
        return { ...base, legs: "tuck", body: 2 + (this.reduced ? 0 : Math.floor(this.t / 1.4) % 2 ? 0 : 0), head: 3, ear: "down", eyes: "closed", tail: 0 };
    }
  }

  private renderPig(ox: number, cam: number) {
    const { ctx } = this;
    const frame = pigFrame(this.pose());
    let x = Math.round(this.pig.x) + ox;
    let y = Math.round(this.pig.y) - cam - Math.round(this.pig.hop);
    if (y < -PIG_H || y > this.H + PIG_H) return;
    if (this.pig.anim === "wrong" && this.pig.animT < 0.35 && !this.reduced) x += Math.round(Math.sin(this.pig.animT * 60));
    if (this.pig.anim === "sleep") y += 0;
    ctx.save();
    if (this.pig.rot) {
      // head-down: rotate 90° so the snout leads the dig
      ctx.translate(x, y - 14);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(frame, -PIG_W / 2 - 1, -PIG_H / 2);
    } else {
      ctx.translate(x, y);
      if (this.pig.face < 0) ctx.scale(-1, 1);
      ctx.drawImage(frame, -PIG_AX, -PIG_AY);
    }
    ctx.restore();

    if (this.item) {
      const it = this.items[this.item.tier];
      const rise = Math.min(1, this.item.t * 4);
      ctx.drawImage(it, x + 2, Math.round(y - 26 - rise * 8));
    }
    if (this.pig.anim === "wrong") {
      drawGlyph(ctx, "?", x + 8, y - 30 - (Math.floor(this.pig.animT * 3) % 2), "#f4e9d8");
      if (this.pig.animT > 0.3) drawGlyph(ctx, "drop", x + 14, y - 22 + Math.min(4, Math.floor((this.pig.animT - 0.3) * 6)), "#8fd0ff");
    }
  }

  private renderParticles(ox: number, cam: number) {
    const { ctx } = this;
    for (const p of this.particles) {
      const x = Math.round(p.x) + ox;
      const y = Math.round(p.y) - cam;
      if (y < -8 || y > this.H + 8) continue;
      const fade = 1 - p.life / p.max;
      const col = css(p.color);
      switch (p.kind) {
        case "dot":
          ctx.fillStyle = col;
          ctx.fillRect(x, y, 1, 1);
          break;
        case "spark":
          if (fade > 0.5) drawGlyph(ctx, "+", x - 1, y - 1, col);
          else {
            ctx.fillStyle = col;
            ctx.fillRect(x, y, 1, 1);
          }
          break;
        case "puff": {
          const s = 1 + Math.floor((1 - fade) * 3);
          ctx.globalAlpha = fade * 0.8;
          ctx.fillStyle = col;
          ctx.fillRect(x, y, s, s);
          ctx.globalAlpha = 1;
          break;
        }
        case "glyph":
          ctx.globalAlpha = Math.min(1, fade * 2);
          drawGlyph(ctx, p.g ?? "z", x, y, col);
          ctx.globalAlpha = 1;
          break;
        case "spore":
          ctx.globalAlpha = Math.min(1, fade * 2, p.life * 2) * 0.85;
          ctx.fillStyle = col;
          ctx.fillRect(x, y, 1, 1);
          ctx.globalAlpha = 1;
          break;
      }
    }
  }

  private renderButterflies(ox: number, cam: number) {
    const { ctx } = this;
    for (const b of this.butterflies) {
      const x = Math.round(b.x) + ox;
      const y = Math.round(b.y) - cam;
      const open = Math.floor((b.ph + b.hx) * 9) % 2 === 0;
      ctx.fillStyle = css(b.color);
      if (open) {
        ctx.fillRect(x - 2, y - 1, 2, 2);
        ctx.fillRect(x + 1, y - 1, 2, 2);
      } else {
        ctx.fillRect(x - 1, y - 2, 1, 2);
        ctx.fillRect(x + 1, y - 2, 1, 2);
      }
      ctx.fillStyle = "#3a2418";
      ctx.fillRect(x, y - 1, 1, 2);
    }
  }
}

