import { PixBuf } from "./pixbuf";

/**
 * The pig. Frames are composed from simple parts (body, head, snout, ear, legs,
 * tail, face) into a 32×24 pixel buffer, auto-outlined, and cached by pose.
 * Anchor: feet at (15, 22). Faces right.
 */
export const PIG_W = 32;
export const PIG_H = 24;
export const PIG_AX = 15;
export const PIG_AY = 23;

const COL = {
  outline: 0x6e2e3e,
  body: 0xe7a3a0,
  light: 0xf5c8be,
  shade: 0xc77d86,
  ear: 0xd98892,
  earIn: 0xb8657a,
  snout: 0xec949f,
  nostril: 0x6e2e3e,
  cheek: 0xf28597,
  eye: 0x2a161c,
  white: 0xffffff,
  leg: 0xd48e96,
  hoof: 0x8a4a52,
};

export type Ear = "flop" | "up" | "down" | "back";
export type Eyes = "open" | "closed" | "happy" | "sad" | "wide";
export type Legs = "stand" | "walk0" | "walk1" | "walk2" | "walk3" | "tuck" | "splay" | "dig0" | "dig1";

export interface PigPose {
  body: number; // body y offset
  head: number; // head y offset
  snout: number; // snout wiggle
  ear: Ear;
  eyes: Eyes;
  legs: Legs;
  mouth: boolean;
  tail: 0 | 1;
}

const cache = new Map<string, HTMLCanvasElement>();

export function pigFrame(p: PigPose): HTMLCanvasElement {
  const key = `${p.body}|${p.head}|${p.snout}|${p.ear}|${p.eyes}|${p.legs}|${p.mouth}|${p.tail}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const b = new PixBuf(PIG_W, PIG_H);
  const H = p.head;
  const B = p.body;

  // legs (behind body)
  const legX = [7, 10, 17, 20];
  if (p.legs !== "tuck") {
    legX.forEach((lx, i) => {
      let dx = 0;
      let lift = 0;
      if (p.legs.startsWith("walk")) {
        const ph = Number(p.legs.slice(4));
        const up = (i + ph) % 2 === 0;
        lift = up ? 1 : 0;
        dx = up ? (i < 2 ? -1 : 1) * (ph % 2 ? 1 : 0) : 0;
      } else if (p.legs === "splay") {
        dx = i < 2 ? -2 : 2;
        lift = 1;
      } else if (p.legs.startsWith("dig") && i >= 2) {
        const ph = Number(p.legs.slice(3));
        const fwd = (i + ph) % 2 === 0;
        dx = fwd ? 2 : 0;
        lift = fwd ? 2 : 0;
      }
      const back = i === 0 || i === 2;
      for (let y = 17 + B; y <= 22 - lift; y++) {
        const yy = y;
        const slant = p.legs === "splay" ? Math.round(((y - 17) / 5) * dx) : dx;
        const c = y >= 21 - lift ? COL.hoof : back ? COL.shade : COL.leg;
        b.put(lx + slant, yy, c);
        b.put(lx + slant + 1, yy, c);
      }
    });
  }

  // tail
  const tail = p.tail
    ? [[3, 11], [2, 10], [2, 9], [3, 8], [4, 8]]
    : [[3, 12], [2, 11], [2, 10], [3, 9], [4, 10]];
  for (const [x, y] of tail) b.put(x, y + B, COL.shade);

  // body
  const bcx = 13;
  const bcy = 14 + B;
  for (let y = 6; y < 22; y++)
    for (let x = 2; x < 25; x++) {
      const dx = (x + 0.5 - bcx) / 9.6;
      const dy = (y + 0.5 - bcy) / 6.3;
      if (dx * dx + dy * dy > 1) continue;
      let c = COL.body;
      if (dy > 0.5 || (dy > 0.3 && dx < -0.5)) c = COL.shade;
      else if (dy < -0.55 && dx > -0.6 && dx < 0.3) c = COL.light;
      b.put(x, y, c);
    }

  // head
  const hcx = 22;
  const hcy = 12 + H;
  for (let y = 5; y < 20; y++)
    for (let x = 15; x < 29; x++) {
      const dx = (x + 0.5 - hcx) / 5.6;
      const dy = (y + 0.5 - hcy) / 5.1;
      if (dx * dx + dy * dy > 1) continue;
      let c = COL.body;
      if (dy > 0.6) c = COL.shade;
      else if (dy < -0.45 && dx < 0.25) c = COL.light;
      b.put(x, y, c);
    }

  // snout
  const sy = 11 + H + p.snout;
  for (let y = sy; y < sy + 4; y++)
    for (let x = 26; x < 29; x++) {
      if ((x === 28 && (y === sy || y === sy + 3))) continue;
      b.put(x, y, y === sy + 3 ? COL.shade : COL.snout);
    }

  // ear
  const ears: Record<Ear, number[][]> = {
    flop: [[19, 7], [20, 7], [21, 7], [20, 6], [21, 6], [22, 6], [22, 7], [23, 8]],
    up: [[18, 7], [19, 7], [20, 7], [19, 6], [20, 6], [19, 5], [20, 5], [20, 4]],
    down: [[17, 9], [18, 9], [16, 10], [17, 10], [18, 10], [16, 11], [17, 11]],
    back: [[16, 7], [17, 7], [18, 7], [15, 6], [16, 6], [17, 6], [14, 6]],
  };
  for (const [x, y] of ears[p.ear]) b.put(x, y + H, COL.ear);

  b.outline(COL.outline);

  // inner details drawn after outline
  const innerEar: Record<Ear, number[]> = { flop: [21, 7], up: [19, 6], down: [17, 10], back: [16, 6] };
  b.put(innerEar[p.ear][0], innerEar[p.ear][1] + H, COL.earIn);
  b.put(28, sy + 1, COL.nostril);
  b.put(27, sy + 2, COL.light);
  const ey = 11 + H;
  switch (p.eyes) {
    case "open":
      b.put(23, ey, COL.eye);
      b.put(23, ey + 1, COL.eye);
      break;
    case "wide":
      b.put(23, ey - 1, COL.eye);
      b.put(24, ey - 1, COL.eye);
      b.put(23, ey, COL.white);
      b.put(24, ey, COL.eye);
      b.put(23, ey + 1, COL.eye);
      b.put(24, ey + 1, COL.eye);
      break;
    case "closed":
      b.put(22, ey + 1, COL.eye);
      b.put(23, ey + 1, COL.eye);
      break;
    case "happy":
      b.put(22, ey + 1, COL.eye);
      b.put(23, ey, COL.eye);
      b.put(24, ey + 1, COL.eye);
      break;
    case "sad":
      b.put(22, ey - 1, COL.shade);
      b.put(23, ey, COL.shade);
      b.put(23, ey + 1, COL.eye);
      b.put(24, ey + 1, COL.eye);
      break;
  }
  b.put(24, ey + 3, COL.cheek);
  b.put(25, ey + 3, COL.cheek);
  if (p.mouth) {
    b.put(25, ey + 5, COL.outline);
    b.put(26, ey + 5, COL.outline);
  }

  const c = b.toCanvas();
  cache.set(key, c);
  return c;
}

/* --------------------------- tiny glyphs --------------------------- */

const GLYPHS: Record<string, string[]> = {
  z: ["111", "001", "010", "100", "111"],
  Z: ["11111", "00010", "00100", "01000", "11111"],
  "?": ["111", "001", "011", "000", "010"],
  "!": ["1", "1", "1", "0", "1"],
  "+": ["010", "111", "010"],
  x: ["101", "010", "101"],
  "*": ["00100", "01110", "11111", "01110", "00100"],
  heart: ["01010", "11111", "11111", "01110", "00100"],
  drop: ["010", "111", "111", "010"],
};

export function drawGlyph(ctx: CanvasRenderingContext2D, g: string, x: number, y: number, color: string) {
  const rows = GLYPHS[g];
  if (!rows) return;
  ctx.fillStyle = color;
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i < rows[j].length; i++) if (rows[j][i] === "1") ctx.fillRect(Math.round(x) + i, Math.round(y) + j, 1, 1);
}
