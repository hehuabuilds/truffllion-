import { hash2, mulberry32 } from "../rng";
import { bayer, C, fbm, SOIL, vnoise } from "./palette";
import { PixBuf } from "./pixbuf";

/**
 * The underground: one continuous, deterministic world, generated lazily in
 * 64px chunks. 1 world px = 1 metre down to 2000 m; the Legendary Hall below
 * compresses (see depthToY) so every possible score lands inside it.
 */
export const WORLD_W = 320;
export const CHUNK_H = 64;
export const SHAFT_X = 160;
/** world-y where layer index (i+1) begins: topsoil, burrows, mycelium, caverns, forest, legendary */
export const BOUNDS = [0, 150, 400, 750, 1250, 2000];
export const HALL_TOP = 2030;
export const HALL_FLOOR = 2600;
export const HALL_L = 22;
export const HALL_R = 298;
export const WORLD_BOTTOM = 2760;
export const PEDESTAL_X = 204;

export function depthToY(m: number): number {
  return m <= 2000 ? m : 2000 + (m - 2000) * 0.5;
}
export function yToDepth(y: number): number {
  return y <= 2000 ? y : 2000 + (y - 2000) * 2;
}

export function layerOfY(y: number): number {
  if (y < 0) return 0;
  let i = 1;
  for (let k = 1; k < BOUNDS.length; k++) if (y >= BOUNDS[k]) i = k + 1;
  return i;
}

/** Layer with an organic, ordered-dither transition band. */
function layerAt(x: number, y: number): number {
  let i = 1;
  for (let k = 1; k < BOUNDS.length; k++) {
    const b = BOUNDS[k] + (vnoise(x * 0.05, k * 7.3, 3) - 0.5) * 18;
    if (y >= b + 14) i = k + 1;
    else if (y >= b - 14) {
      if (bayer(x, y) < (y - (b - 14)) / 28) i = k + 1;
      break;
    } else break;
  }
  return i;
}

function hallCeiling(x: number): number {
  const local = (((x - HALL_L) % 92) + 92) % 92;
  return HALL_TOP + 30 - Math.round(26 * Math.sin((Math.PI * local) / 92));
}

export function isVoid(x: number, y: number): boolean {
  if (y < 36 || y >= WORLD_BOTTOM) return false;
  const L = layerOfY(y);
  // keep a little solid ground between layers so caves don't merge awkwardly
  for (let k = 1; k < 5; k++) if (Math.abs(y - BOUNDS[k]) < 6) return false;
  switch (L) {
    case 1:
      return y > 70 && vnoise(x * 0.06, y * 0.08, 9) > 0.9;
    case 2:
      return (Math.abs(vnoise(x * 0.02, y * 0.06, 11) - 0.5) < 0.04 && vnoise(x * 0.025, y * 0.03, 99) > 0.42) || vnoise(x * 0.045, y * 0.055, 12) > 0.85;
    case 3:
      return vnoise(x * 0.035, y * 0.045, 13) > 0.8 || (Math.abs(vnoise(x * 0.02, y * 0.05, 21) - 0.5) < 0.024 && vnoise(x * 0.03, y * 0.03, 98) > 0.45);
    case 4:
      return fbm(x * 0.016, y * 0.024, 14) > 0.58;
    case 5:
      return y < 1985 && fbm(x * 0.011, y * 0.017, 15) > 0.5;
    case 6:
      return x >= HALL_L && x < HALL_R && y >= hallCeiling(x) && y < HALL_FLOOR;
  }
  return false;
}

/* ------------------------------------------------------------------ */

export interface Spark {
  x: number;
  y: number;
  kind: "twinkle" | "glow" | "eyes" | "torch" | "drip" | "bubble";
  color: number;
  phase: number;
}

export interface Chunk {
  k: number;
  front: HTMLCanvasElement;
  sparks: Spark[];
  /** shaftSolid[row] → whether the shaft centre is in solid ground at that row */
  shaftSolid: Uint8Array;
}

type Mode = "solid" | "air" | "any";

interface Painter {
  put(x: number, y: number, c: number): void;
  rect(x: number, y: number, w: number, h: number, c: number): void;
  ellipse(cx: number, cy: number, rx: number, ry: number, c: number, shade?: number, light?: number): void;
  line(x0: number, y0: number, x1: number, y1: number, c: number): void;
  mode: Mode;
}

function makePainter(buf: PixBuf, voidAt: (x: number, y: number) => boolean): Painter {
  const p: Painter = {
    mode: "any",
    put(x, y, c) {
      if (p.mode !== "any") {
        const v = voidAt(x | 0, y | 0);
        if (p.mode === "solid" ? v : !v) return;
      }
      buf.put(x, y, c);
    },
    rect(x, y, w, h, c) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.put(x + i, y + j, c);
    },
    ellipse(cx, cy, rx, ry, c, shade, light) {
      for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++)
        for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
          const dx = (x + 0.5 - cx) / rx;
          const dy = (y + 0.5 - cy) / ry;
          if (dx * dx + dy * dy > 1) continue;
          let col = c;
          if (shade !== undefined && dx * 0.6 + dy > 0.5) col = shade;
          else if (light !== undefined && dx * 0.5 + dy < -0.45) col = light;
          p.put(x, y, col);
        }
    },
    line(x0, y0, x1, y1, c) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= n; i++) p.put(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
    },
  };
  return p;
}

/* ---------------------------- props -------------------------------- */

interface Prop {
  kind: string;
  x: number;
  y: number;
  s: number; // seed
  a?: number;
  b?: number;
}

function scanFloors(y0: number, y1: number, step: number, rand: () => number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let x = 6 + Math.floor(rand() * step); x < WORLD_W - 6; x += step + Math.floor(rand() * step)) {
    for (let y = y0; y < y1; y++) if (!isVoid(x, y) && isVoid(x, y - 1) && isVoid(x, y - 3)) {
      out.push({ x, y });
      break;
    }
  }
  return out;
}

function scanCeilings(y0: number, y1: number, step: number, rand: () => number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let x = 4 + Math.floor(rand() * step); x < WORLD_W - 4; x += step + Math.floor(rand() * step)) {
    for (let y = y0; y < y1; y++) if (isVoid(x, y) && !isVoid(x, y - 1) && isVoid(x, y + 4)) {
      out.push({ x, y });
      break;
    }
  }
  return out;
}

const propCache = new Map<number, Prop[]>();

function propsForBand(k: number): Prop[] {
  const hit = propCache.get(k);
  if (hit) return hit;
  const rand = mulberry32(k * 9973 + 7);
  const props: Prop[] = [];
  const y0 = k * CHUNK_H;
  const y1 = y0 + CHUNK_H;
  const L = layerOfY(y0 + 32);
  const rx = () => 6 + Math.floor(rand() * (WORLD_W - 12));
  const ry = () => y0 + Math.floor(rand() * CHUNK_H);
  const add = (kind: string, x: number, y: number, a?: number, b?: number) =>
    props.push({ kind, x, y, s: Math.floor(rand() * 1e9), a, b });

  if (k === 0) {
    for (const tx of [36, 236, 288]) add("root", tx, 3, 70 + rand() * 60, 1);
    for (let i = 0; i < 10; i++) add("grassroot", rx(), 3);
  }
  if (L === 1) {
    for (let i = 0; i < 5; i++) add("stone", rx(), ry());
    for (let i = 0; i < 2; i++) add("potato", rx(), ry());
    if (y0 < 128) for (let i = 0; i < 2; i++) add("carrot", rx(), Math.max(14, ry()));
    for (let i = 0; i < 2; i++) add("worm", rx(), ry());
    for (let i = 0; i < 2; i++) add("root", rx(), y0 + rand() * 30, 25 + rand() * 40, 0);
  } else if (L === 2) {
    for (let i = 0; i < 3; i++) add("stone", rx(), ry());
    for (let i = 0; i < 2; i++) add("bone", rx(), ry());
    if (rand() < 0.55) add("ammonite", rx(), ry());
    if (rand() < 0.35) add("fish", rx(), ry());
    add(["spoon", "fork", "tin", "pot", "cup", "whisk"][Math.floor(rand() * 6)], rx(), ry());
    for (let i = 0; i < 2; i++) add("root", rx(), y0 + rand() * 20, 30 + rand() * 50, 0);
    if (rand() < 0.4) add("worm", rx(), ry());
  } else if (L === 3) {
    for (let i = 0; i < 4; i++) add("mycel", rx(), ry(), 18 + rand() * 30);
    for (let i = 0; i < 3; i++) add("truffle", rx(), ry());
    for (const f of scanFloors(y0, y1, 22, rand)) add("shroom", f.x, f.y);
    for (let i = 0; i < 6; i++) add("glowdot", rx(), ry());
    if (rand() < 0.4) add("bone", rx(), ry());
  } else if (L === 4) {
    for (const c of scanCeilings(y0, y1, 7, rand)) if (rand() < 0.6) add("stalactite", c.x, c.y, 4 + rand() * 12);
    for (const f of scanFloors(y0, y1, 9, rand)) {
      const r = rand();
      if (r < 0.35) add("stalagmite", f.x, f.y, 3 + rand() * 9);
      else if (r < 0.5) add("tallshroom", f.x, f.y);
      else if (r < 0.62) add("pool", f.x, f.y, 8 + rand() * 18);
      else if (r < 0.72) add("crystal", f.x, f.y);
    }
    for (let i = 0; i < 2; i++) add("stone", rx(), ry());
    if (rand() < 0.25) add("ribs", rx(), ry());
    for (let i = 0; i < 2; i++) add("truffle", rx(), ry());
  } else if (L === 5) {
    for (const f of scanFloors(y0, y1, 26, rand)) {
      if (rand() < 0.6) add("giantshroom", f.x, f.y, 22 + rand() * 40, rand() < 0.5 ? 0 : 1);
      else add("glowplant", f.x, f.y);
    }
    for (const f of scanFloors(y0, y1, 11, rand)) if (rand() < 0.5) add("glowplant", f.x, f.y);
    for (const c of scanCeilings(y0, y1, 19, rand)) if (rand() < 0.5) add("vine", c.x, c.y, 8 + rand() * 22);
    if (rand() < 0.45) add("goldtruffle", rx(), ry());
    for (let i = 0; i < 10; i++) add("glowdot", rx(), ry());
  } else if (L === 6) {
    if (y0 <= HALL_FLOOR && y1 > HALL_TOP) {
      for (let i = 0; i <= 3; i++) add("pillar", HALL_L + 92 * i, 0);
      if (y0 <= HALL_TOP + 40 && y1 > HALL_TOP) for (let i = 0; i <= 3; i++) add("torch", HALL_L + 92 * i + 5, HALL_TOP + 56);
    }
    if (y0 <= HALL_FLOOR && y1 > HALL_FLOOR - 1) {
      add("statue", 70, HALL_FLOOR);
      add("statue", 256, HALL_FLOOR);
      add("pedestal", PEDESTAL_X, HALL_FLOOR);
      for (let i = 0; i < 7; i++) add("coins", 30 + rand() * 260, HALL_FLOOR);
      for (let i = 0; i < 5; i++) add("rubble", 30 + rand() * 260, HALL_FLOOR);
    }
    for (let i = 0; i < 4; i++) {
      const gy = ry();
      if (gy < HALL_FLOOR + 30) add("glyph", HALL_L + 10 + rand() * 250, gy);
    }
  }
  propCache.set(k, props);
  return props;
}

function drawProp(p: Painter, pr: Prop, sparks: Spark[], inChunk: (x: number, y: number) => boolean) {
  const r = mulberry32(pr.s);
  const { x, y } = pr;
  const spark = (sx: number, sy: number, kind: Spark["kind"], color: number) => {
    if (inChunk(sx, sy)) sparks.push({ x: sx, y: sy, kind, color, phase: r() * 10 });
  };
  switch (pr.kind) {
    case "stone": {
      p.mode = "solid";
      const w = 2 + r() * 3;
      p.ellipse(x, y, w, w * 0.7, C.stone, C.stoneDark, C.stoneLight);
      break;
    }
    case "potato": {
      p.mode = "solid";
      p.ellipse(x, y, 5, 3.4, C.potato, C.potatoDark, 0xe0bf86);
      p.put(x - 2, y - 1, C.potatoDark);
      p.put(x + 2, y + 1, C.potatoDark);
      p.put(x + 1, y - 2, C.potatoDark);
      break;
    }
    case "carrot": {
      p.mode = "solid";
      const dir = r() < 0.5 ? -1 : 1;
      for (let i = 0; i < 12; i++) {
        const w = Math.max(0, 2 - Math.floor(i / 5));
        for (let j = -w; j <= w; j++) p.put(x + dir * Math.floor(i / 4) + j, y + i, j === w ? C.carrotDark : C.carrot);
        if (i % 3 === 1) p.put(x + dir * Math.floor(i / 4) - w, y + i, C.carrotDark);
      }
      p.put(x - 1, y - 1, C.leaf);
      p.put(x, y - 2, C.leaf);
      p.put(x + 1, y - 1, C.leafDark);
      p.put(x, y - 3, C.leafDark);
      break;
    }
    case "worm": {
      p.mode = "solid";
      const ph = r() * 6;
      for (let i = 0; i < 9; i++) p.put(x + i, y + Math.round(Math.sin(ph + i * 0.9) * 1.2), i === 8 ? C.wormDark : C.worm);
      break;
    }
    case "grassroot": {
      p.mode = "solid";
      let cx = x;
      for (let i = 0; i < 6 + r() * 6; i++) {
        p.put(cx, y + i, C.rootDark);
        if (r() < 0.3) cx += r() < 0.5 ? -1 : 1;
      }
      break;
    }
    case "root": {
      p.mode = "solid";
      const len = pr.a ?? 40;
      const thick = pr.b ? 2 : 1;
      const walk = (sx: number, sy: number, n: number, th: number, depth: number) => {
        let cx = sx;
        let cy = sy;
        let dx = (r() - 0.5) * 0.6;
        for (let i = 0; i < n; i++) {
          const t = th > 1 && i < n * 0.5 ? 2 : 1;
          p.put(cx, cy, C.root);
          if (t > 1) {
            p.put(cx + 1, cy, C.rootDark);
            p.put(cx - 1, cy, C.rootLight);
          }
          dx += (r() - 0.5) * 0.35;
          dx = Math.max(-0.9, Math.min(0.9, dx));
          cx += dx;
          cy += 1;
          if (depth < 2 && r() < 0.06) walk(cx, cy, n * 0.45, 1, depth + 1);
        }
      };
      walk(x, y, len, thick, 0);
      break;
    }
    case "bone": {
      p.mode = "solid";
      const len = 6 + Math.floor(r() * 5);
      const diag = r() < 0.5;
      for (let i = 0; i < len; i++) p.put(x + i, y + (diag ? Math.floor(i / 3) : 0), C.bone);
      const ex = x + len - 1;
      const ey = y + (diag ? Math.floor((len - 1) / 3) : 0);
      for (const [bx, by] of [[x - 1, y - 1], [x - 1, y + 1], [ex + 1, ey - 1], [ex + 1, ey + 1]]) p.put(bx, by, C.bone);
      p.put(x, y + 1, C.boneDark);
      p.put(ex, ey + 1, C.boneDark);
      break;
    }
    case "ammonite": {
      p.mode = "solid";
      p.ellipse(x, y, 5, 5, C.boneDark);
      for (let t = 0; t < 14; t += 0.25) {
        const rr = 4.6 - t * 0.32;
        if (rr < 0.5) break;
        p.put(Math.round(x + Math.cos(t) * rr), Math.round(y + Math.sin(t) * rr), C.bone);
      }
      break;
    }
    case "fish": {
      p.mode = "solid";
      for (let i = 0; i < 12; i++) p.put(x + i, y, C.bone);
      for (let i = 2; i < 10; i += 2) {
        p.put(x + i, y - 1, C.bone);
        p.put(x + i, y - 2, C.boneDark);
        p.put(x + i, y + 1, C.bone);
        p.put(x + i, y + 2, C.boneDark);
      }
      p.ellipse(x + 13, y, 2, 2, C.bone);
      p.put(x + 13, y, C.truffleDark);
      p.put(x - 1, y - 1, C.bone);
      p.put(x - 2, y - 2, C.bone);
      p.put(x - 1, y + 1, C.bone);
      p.put(x - 2, y + 2, C.bone);
      break;
    }
    case "spoon": {
      p.mode = "solid";
      p.ellipse(x, y, 2.5, 3.5, C.metal, C.metalDark, C.metalLight);
      for (let i = 0; i < 8; i++) p.put(x + Math.floor(i / 3), y + 4 + i, i % 2 ? C.metalDark : C.metal);
      break;
    }
    case "fork": {
      p.mode = "solid";
      for (const dx of [-2, 0, 2]) for (let i = 0; i < 3; i++) p.put(x + dx, y + i, C.metal);
      p.rect(x - 2, y + 3, 5, 1, C.metalDark);
      for (let i = 0; i < 8; i++) p.put(x, y + 4 + i, i % 2 ? C.metalDark : C.metal);
      break;
    }
    case "tin": {
      p.mode = "solid";
      p.rect(x - 3, y - 4, 7, 9, C.rust);
      p.rect(x - 3, y - 4, 7, 1, C.metalLight);
      p.rect(x - 3, y - 1, 7, 3, C.cream);
      p.rect(x + 2, y - 4, 1, 9, 0x7a3f28);
      p.put(x - 1, y, C.red);
      break;
    }
    case "pot": {
      p.mode = "solid";
      p.ellipse(x, y, 6, 4, C.truffleDark, 0x161012, C.metalDark);
      p.rect(x - 7, y - 3, 14, 1, C.metalDark);
      p.put(x - 8, y - 2, C.metalDark);
      p.put(x + 7, y - 2, C.metalDark);
      break;
    }
    case "cup": {
      p.mode = "solid";
      p.rect(x - 3, y - 2, 6, 5, C.cream);
      p.rect(x - 3, y + 2, 6, 1, C.stemDark);
      p.put(x + 3, y - 1, C.cream);
      p.put(x + 4, y, C.cream);
      p.put(x + 3, y + 1, C.cream);
      p.rect(x - 2, y - 1, 1, 1, 0x5a8ac0);
      p.rect(x - 5, y + 3, 10, 1, C.cream);
      break;
    }
    case "whisk": {
      p.mode = "solid";
      for (let i = 0; i < 6; i++) p.put(x, y + i, C.metalDark);
      p.ellipse(x, y + 10, 3, 4.5, C.metal);
      p.ellipse(x, y + 10, 1.5, 3.5, SOIL[2].a);
      p.put(x, y + 10, C.metalLight);
      break;
    }
    case "mycel": {
      p.mode = "solid";
      const len = pr.a ?? 24;
      const walk = (sx: number, sy: number, ang: number, n: number, d: number) => {
        let cx = sx;
        let cy = sy;
        for (let i = 0; i < n; i++) {
          if (i % 2 === 0 || d === 0) p.put(cx, cy, d === 0 ? C.mycel : C.mycelDim);
          ang += (r() - 0.5) * 0.7;
          cx += Math.cos(ang);
          cy += Math.sin(ang) * 0.7;
          if (d < 3 && r() < 0.1) walk(cx, cy, ang + (r() < 0.5 ? 1 : -1) * (0.6 + r()), n * 0.5, d + 1);
        }
      };
      walk(x, y, r() * Math.PI * 2, len, 0);
      break;
    }
    case "truffle":
    case "goldtruffle": {
      p.mode = "solid";
      const g = pr.kind === "goldtruffle";
      const base = g ? C.gold : C.truffle;
      p.ellipse(x, y, 4, 3.3, base, g ? C.goldDark : C.truffleDark, g ? C.goldLight : C.truffleLight);
      for (let i = 0; i < 4; i++) p.put(x - 2 + Math.floor(r() * 5), y - 1 + Math.floor(r() * 3), g ? C.goldLight : C.truffleLight);
      p.put(x - 4, y - 1, g ? C.goldDark : C.truffleDark);
      p.put(x + 4, y, g ? C.goldDark : C.truffleDark);
      if (g) {
        spark(x + 2, y - 2, "twinkle", C.goldLight);
        spark(x - 3, y + 2, "twinkle", C.gold);
      }
      break;
    }
    case "shroom": {
      p.mode = "any";
      const h = 3 + Math.floor(r() * 4);
      const red = r() < 0.5;
      const cap = red ? C.red : 0xb0876a;
      const capD = red ? C.redDark : 0x7d5a44;
      for (let i = 1; i <= h; i++) p.put(x, y - i, C.stem);
      p.put(x + 1, y - 1, C.stemDark);
      const cw = 2 + Math.floor(r() * 2);
      for (let i = -cw; i <= cw; i++) p.put(x + i, y - h - 1, capD);
      for (let i = -cw + 1; i <= cw - 1; i++) p.put(x + i, y - h - 2, cap);
      p.put(x, y - h - 3, cap);
      if (red) p.put(x - 1, y - h - 2, C.cream);
      if (r() < 0.4) spark(x, y - h - 3, "glow", red ? 0xffb08a : C.glow);
      break;
    }
    case "glowdot": {
      spark(x, y, "glow", [C.glow, C.cyanLight, C.purpleLight][Math.floor(r() * 3)]);
      break;
    }
    case "stalactite": {
      p.mode = "any";
      const len = Math.floor(pr.a ?? 8);
      for (let i = 0; i < len; i++) {
        const w = Math.max(0, Math.round(((len - i) / len) * 2));
        for (let j = -w; j <= w; j++) p.put(x + j, y + i, j === w ? C.stal : j === -w ? C.stalLight : C.stal);
      }
      if (r() < 0.5) spark(x, y + len, "drip", C.waterShine);
      break;
    }
    case "stalagmite": {
      p.mode = "any";
      const len = Math.floor(pr.a ?? 6);
      for (let i = 1; i <= len; i++) {
        const w = Math.max(0, Math.round(((len - i) / len) * 2.4));
        for (let j = -w; j <= w; j++) p.put(x + j, y - i, j === -w ? C.stalLight : C.stal);
      }
      break;
    }
    case "pool": {
      p.mode = "air";
      const w = Math.floor(pr.a ?? 12);
      for (let j = 1; j <= 3; j++) for (let i = -w; i <= w; i++) {
        if (isVoid(x + i, y) && isVoid(x + i, y + 1)) continue;
        p.put(x + i, y - j, j === 3 ? C.waterLight : C.water);
      }
      for (let i = -w; i <= w; i += 4) p.put(x + i, y - 3, C.waterShine);
      spark(x - 2, y - 3, "bubble", C.waterShine);
      break;
    }
    case "crystal": {
      p.mode = "any";
      const n = 2 + Math.floor(r() * 3);
      for (let c = 0; c < n; c++) {
        const cx = x - 3 + Math.floor(r() * 7);
        const h = 3 + Math.floor(r() * 6);
        for (let i = 1; i <= h; i++) {
          p.put(cx, y - i, i === h ? C.crystalLight : C.crystal);
          if (i < h - 1) p.put(cx + 1, y - i, C.crystalDark);
        }
      }
      spark(x, y - 6, "glow", C.crystalLight);
      break;
    }
    case "tallshroom": {
      p.mode = "any";
      const h = 8 + Math.floor(r() * 10);
      const lean = r() < 0.5 ? -1 : 1;
      for (let i = 1; i <= h; i++) p.put(x + (i > h * 0.6 ? lean : 0), y - i, i % 4 ? 0xe8d9a0 : 0xc4b276);
      const cx = x + lean;
      for (let i = -3; i <= 3; i++) p.put(cx + i, y - h - 1, 0xb88f2e);
      for (let i = -2; i <= 2; i++) p.put(cx + i, y - h - 2, 0xe8b84a);
      p.put(cx, y - h - 3, 0xe8b84a);
      p.put(cx - 1, y - h - 2, 0xfff0a8);
      spark(cx, y - h - 1, "glow", 0xfff0a8);
      break;
    }
    case "ribs": {
      p.mode = "solid";
      for (let i = 0; i < 18; i++) p.put(x + i, y, C.bone);
      for (let i = 2; i < 18; i += 3) for (let j = 1; j < 7; j++) p.put(x + i + Math.floor(j / 3), y + j, j > 4 ? C.boneDark : C.bone);
      break;
    }
    case "giantshroom": {
      p.mode = "any";
      const h = Math.floor(pr.a ?? 30);
      const purple = pr.b === 1;
      const cap = purple ? C.purple : C.cyan;
      const capD = purple ? C.purpleDark : C.cyanDark;
      const capL = purple ? C.purpleLight : C.cyanLight;
      const sw = 2 + Math.floor(h / 18);
      for (let i = 1; i <= h; i++) {
        const bend = Math.round(Math.sin(i / h * 2.2) * 2);
        for (let j = -sw; j <= sw; j++) p.put(x + j + bend, y - i, j === sw ? C.pstemDark : j === -sw ? 0xe6defa : C.pstem);
      }
      const topX = x + Math.round(Math.sin(2.2) * 2);
      const rw = 8 + h * 0.35;
      const rh = 4 + h * 0.1;
      p.ellipse(topX, y - h - rh * 0.4, rw, rh, cap, capD, capL);
      for (let i = -Math.floor(rw); i <= rw; i += 2) p.put(topX + i, y - h + 1, capD);
      for (let i = 0; i < 5; i++) {
        const sx = topX - rw * 0.6 + r() * rw * 1.2;
        const sy = y - h - rh * 0.4 - r() * rh * 0.6;
        p.put(sx, sy, capL);
        spark(Math.round(sx), Math.round(sy), "glow", capL);
      }
      break;
    }
    case "glowplant": {
      p.mode = "any";
      const n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) {
        const h = 3 + Math.floor(r() * 5);
        const dx = i - Math.floor(n / 2);
        for (let j = 1; j <= h; j++) p.put(x + dx * Math.ceil(j / 3), y - j, 0x2f8a6a);
        spark(x + dx * Math.ceil(h / 3), y - h - 1, "glow", C.glow);
      }
      break;
    }
    case "vine": {
      p.mode = "any";
      const len = Math.floor(pr.a ?? 14);
      for (let i = 0; i < len; i++) p.put(x + Math.round(Math.sin(i * 0.4 + r()) * 0.8), y + i, i % 3 ? 0x3f6a5a : 0x2f5a4a);
      spark(x, y + len, "glow", r() < 0.5 ? C.purpleLight : C.cyanLight);
      break;
    }
    case "pillar": {
      p.mode = "any";
      for (let yy = HALL_TOP; yy < HALL_FLOOR; yy++) {
        for (let i = 0; i < 10; i++) {
          const edge = i === 0 ? C.brickLight : i === 9 ? C.brickDark : (yy + i) % 7 === 0 ? C.brickDark : C.brick;
          p.put(x + i, yy, (yy - HALL_TOP) % 24 === 0 ? C.brickDark : edge);
        }
      }
      for (let i = -2; i < 12; i++) {
        p.put(x + i, HALL_FLOOR - 1, C.brickLight);
        p.put(x + i, HALL_FLOOR - 2, C.brick);
      }
      break;
    }
    case "torch": {
      p.mode = "any";
      p.rect(x - 1, y, 3, 2, C.goldDark);
      p.put(x, y + 2, C.goldDark);
      spark(x, y - 1, "torch", 0xffb040);
      break;
    }
    case "statue": {
      p.mode = "any";
      // ancient stone pig on a plinth
      p.rect(x - 9, y - 6, 18, 6, C.brickDark);
      p.rect(x - 9, y - 6, 18, 1, C.brickLight);
      p.ellipse(x - 1, y - 13, 7, 5, 0x8f8496, 0x6a6070, 0xb4aab8);
      p.ellipse(x + 6, y - 15, 4, 4, 0x8f8496, 0x6a6070, 0xb4aab8);
      p.rect(x + 9, y - 15, 2, 3, 0xa59aab);
      p.put(x + 7, y - 16, 0x4a4252);
      p.put(x + 4, y - 19, 0x8f8496);
      p.put(x + 5, y - 20, 0x8f8496);
      for (const lx of [x - 5, x - 2, x + 2, x + 5]) p.rect(lx, y - 9, 2, 3, 0x7a7082);
      spark(x + 7, y - 16, "twinkle", C.gold);
      break;
    }
    case "pedestal": {
      p.mode = "any";
      p.rect(x - 8, y - 4, 16, 4, C.brickDark);
      p.rect(x - 6, y - 12, 12, 8, C.brick);
      p.rect(x - 6, y - 12, 1, 8, C.brickLight);
      p.rect(x - 8, y - 14, 16, 2, C.brickLight);
      for (let i = -5; i <= 5; i += 2) p.put(x + i, y - 8, C.goldDark);
      break;
    }
    case "coins": {
      p.mode = "any";
      const n = 3 + Math.floor(r() * 6);
      for (let i = 0; i < n; i++) {
        const cx = x + Math.floor((r() - 0.5) * 8);
        const cy = y - 1 - Math.floor(r() * 3 * (1 - Math.abs(cx - x) / 5));
        p.put(cx, cy, r() < 0.3 ? C.goldLight : C.gold);
        p.put(cx + 1, cy, C.goldDark);
      }
      spark(x, y - 3, "twinkle", C.goldLight);
      break;
    }
    case "rubble": {
      p.mode = "any";
      p.ellipse(x, y - 2, 3 + r() * 2, 2, C.brick, C.brickDark, C.brickLight);
      break;
    }
    case "glyph": {
      p.mode = "solid";
      const g = Math.floor(r() * 4);
      const pts = [
        [[0, 0], [1, 0], [2, 0], [1, 1], [1, 2]],
        [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1]],
        [[1, 0], [0, 1], [2, 1], [1, 2]],
        [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
      ][g];
      for (const [gx, gy] of pts) p.put(x + gx, y + gy, C.goldDark);
      break;
    }
  }
}

/* --------------------------- chunk gen ----------------------------- */

function soilColor(x: number, y: number, L: number): number {
  const P = SOIL[L];
  if (L === 6) {
    // stone bricks
    const row = Math.floor((y - 2000) / 6);
    const off = row % 2 ? 6 : 0;
    const bx = (x + off) % 12;
    const by = (((y - 2000) % 6) + 6) % 6;
    if (by === 0 || bx === 0) return P.c;
    const h = hash2(Math.floor((x + off) / 12), row, 61);
    if (by === 1 && bx < 11) return h > 0.5 ? P.b : P.a;
    if (hash2(x, y, 62) > 0.985) return P.s2;
    return h > 0.7 ? P.b : h < 0.15 ? 0x433850 : P.a;
  }
  const n = fbm(x * 0.07, y * 0.07, L * 31);
  const d = (bayer(x, y) - 0.5) * 0.08;
  let col = P.a;
  if (n + d > 0.64) col = P.b;
  else if (n + d < 0.3) col = P.c;
  if (L >= 4) {
    const band = (y + Math.floor(vnoise(x * 0.03, y * 0.01, 5) * 14)) % 19;
    if (band === 0 || (band === 1 && (x & 1))) col = P.c;
  }
  const h = hash2(x, y, 77);
  if (h > 0.986) col = P.s1;
  else if (h < 0.012) col = P.s2;
  else if (L <= 2 && h > 0.975 && hash2(x + 1, y, 77) > 0.5) col = P.s1;
  return col;
}

export function generateChunk(k: number): Chunk {
  const y0 = k * CHUNK_H;
  const W = WORLD_W;
  const buf = new PixBuf(W, CHUNK_H, 0, y0);
  // void mask with 1px padding
  const MW = W + 2;
  const MH = CHUNK_H + 2;
  const mask = new Uint8Array(MW * MH);
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) mask[j * MW + i] = isVoid(i - 1, y0 + j - 1) ? 1 : 0;
  const voidAt = (x: number, y: number) => {
    const i = x + 1;
    const j = y - y0 + 1;
    if (i < 0 || j < 0 || i >= MW || j >= MH) return isVoid(x, y);
    return mask[j * MW + i] === 1;
  };

  for (let j = 0; j < CHUNK_H; j++) {
    const y = y0 + j;
    for (let x = 0; x < W; x++) {
      if (voidAt(x, y)) continue; // transparent → back layer shows
      const L = layerAt(x, y);
      const P = SOIL[L];
      let col: number;
      if (y < 4) {
        // grass fringe blending into topsoil
        const edge = y + (hash2(x, 0, 5) > 0.5 ? 1 : 0);
        col = edge < 2 ? 0x3f7a35 : edge < 3 ? 0x2f5f2a : 0x4a3a22;
      } else if (y >= WORLD_BOTTOM - 120 && L === 6 && y > HALL_FLOOR + 40) {
        col = hash2(x, y, 9) > 0.9 ? 0x1c1724 : 0x120e18;
      } else {
        const above = voidAt(x, y - 1);
        const below = voidAt(x, y + 1);
        const side = voidAt(x - 1, y) || voidAt(x + 1, y);
        if (above) col = P.floor;
        else if (below || side) col = P.rim;
        else if (voidAt(x, y - 2) && (x & 1)) col = P.floor;
        else col = soilColor(x, y, L);
      }
      buf.data[j * W + x] = 0xff000000 | ((col & 255) << 16) | (col & 0xff00) | ((col >> 16) & 255);
    }
  }

  const sparks: Spark[] = [];
  const p = makePainter(buf, voidAt);
  const inChunk = (x: number, y: number) => y >= y0 && y < y0 + CHUNK_H;
  for (let kk = k - 2; kk <= k + 1; kk++) {
    if (kk < 0) continue;
    for (const pr of propsForBand(kk)) drawProp(p, pr, sparks, inChunk);
  }
  // eyes peeking from burrow tunnels
  if (layerOfY(y0 + 32) === 2) {
    const rand = mulberry32(k * 31 + 3);
    for (let n = 0; n < 6; n++) {
      const x = 8 + Math.floor(rand() * (W - 16));
      const y = y0 + Math.floor(rand() * CHUNK_H);
      if (voidAt(x, y) && voidAt(x + 3, y) && voidAt(x, y - 2) && voidAt(x, y + 2)) {
        sparks.push({ x, y, kind: "eyes", color: 0xf0e08a, phase: rand() * 10 });
        break;
      }
    }
  }

  const shaftSolid = new Uint8Array(CHUNK_H);
  for (let j = 0; j < CHUNK_H; j++) shaftSolid[j] = voidAt(SHAFT_X, y0 + j) ? 0 : 1;

  return { k, front: buf.toCanvas(), sparks, shaftSolid };
}

/* -------- back (parallax) layer: what you see through caves -------- */

export const BACK_FACTOR = 0.8;

export function generateBackChunk(k: number): HTMLCanvasElement {
  const y0 = k * CHUNK_H;
  const buf = new PixBuf(WORLD_W, CHUNK_H, 0, y0);
  for (let j = 0; j < CHUNK_H; j++) {
    const y = y0 + j;
    const depth = y / BACK_FACTOR;
    for (let x = 0; x < WORLD_W; x++) {
      const L = Math.max(1, layerAt(x, Math.floor(depth)));
      const P = SOIL[L];
      let col = P.back;
      if (L === 6) {
        const row = Math.floor(y / 8);
        const bx = (x + (row % 2 ? 8 : 0)) % 16;
        col = y % 8 === 0 || bx === 0 ? P.v : hash2(Math.floor(x / 16), row, 8) > 0.6 ? P.back2 : P.back;
        if ((x % 64) < 6) col = P.back2;
      } else {
        const n = fbm(x * 0.03, y * 0.04, 90 + L);
        if (n + (bayer(x, y) - 0.5) * 0.12 > 0.6) col = P.back2;
        else if (n < 0.28) col = P.v;
        if (L === 5) {
          // distant giant fungi silhouettes
          const cell = Math.floor(x / 48);
          const cx = cell * 48 + 24 + Math.floor((hash2(cell, Math.floor(y / 96), 4) - 0.5) * 20);
          const top = Math.floor(y / 96) * 96 + 30;
          const dy = y - top;
          if (dy > 0 && dy < 8 && Math.abs(x - cx) < 14 - dy) col = 0x261d4a;
          else if (dy >= 8 && dy < 66 && Math.abs(x - cx) < 3) col = 0x221a40;
        }
        if (L >= 3 && hash2(x, y, 91) > 0.996) col = L >= 5 ? 0x6a58c0 : 0x4a3a55;
      }
      buf.data[j * WORLD_W + x] = 0xff000000 | ((col & 255) << 16) | (col & 0xff00) | ((col >> 16) & 255);
    }
  }
  return buf.toCanvas();
}
