import { mulberry32, hash2 } from "../rng";
import { bayer, vnoise } from "./palette";
import { PixBuf } from "./pixbuf";
import { WORLD_W } from "./world";

/** Sky, parallax hills and the meadow scenery above ground (world y < 0). */

export const SKY = [0x4f9fd6, 0x67aedd, 0x86c0e4, 0xaad4ea];

export interface SurfaceArt {
  far: HTMLCanvasElement; // mountains, bottom at canvas bottom
  hills: HTMLCanvasElement; // forest line
  meadow: HTMLCanvasElement; // cabin, trees, fence, flowers; bottom row = world y -1
  clouds: HTMLCanvasElement[];
  chimney: { x: number; y: number };
  flowers: { x: number; y: number }[];
}

function mountains(): HTMLCanvasElement {
  const H = 64;
  const b = new PixBuf(WORLD_W, H);
  const peaks = [
    [10, 26], [58, 12], [104, 30], [150, 8], [204, 24], [250, 14], [300, 28], [340, 20],
  ];
  for (let x = 0; x < WORLD_W; x++) {
    let top = H;
    for (const [px, py] of peaks) top = Math.min(top, py + Math.abs(x - px) * 0.78);
    top += Math.floor(vnoise(x * 0.2, 1, 4) * 3);
    for (let y = Math.floor(top); y < H; y++) {
      const snow = y < top + 3 && top < 22;
      const shade = (x * 7 + y * 3) % 11 === 0;
      b.put(x, y, snow ? 0xdfe6f0 : y > H - 14 ? 0x6276a6 : shade ? 0x6b7fb0 : 0x7488b8);
    }
  }
  return b.toCanvas();
}

function hills(): HTMLCanvasElement {
  const H = 34;
  const b = new PixBuf(WORLD_W, H);
  const rand = mulberry32(42);
  for (let x = 0; x < WORLD_W; x++) {
    const top = 16 + Math.round(Math.sin(x * 0.03) * 4 + Math.sin(x * 0.011 + 1) * 3);
    for (let y = top; y < H; y++) b.put(x, y, y < top + 2 ? 0x4c6f8e : 0x3f5f80);
  }
  // pine silhouettes along the ridge
  for (let x = 4; x < WORLD_W; x += 5 + Math.floor(rand() * 6)) {
    const base = 16 + Math.round(Math.sin(x * 0.03) * 4 + Math.sin(x * 0.011 + 1) * 3) + 2;
    const h = 6 + Math.floor(rand() * 7);
    for (let j = 0; j < h; j++) {
      const w = Math.floor((j / h) * 3);
      for (let i = -w; i <= w; i++) b.put(x + i, base - h + j, j % 3 === 0 && i === w ? 0x3a5876 : 0x35536f);
    }
  }
  return b.toCanvas();
}

function cloud(seed: number): HTMLCanvasElement {
  const rand = mulberry32(seed);
  const w = 40 + Math.floor(rand() * 30);
  const b = new PixBuf(w + 4, 22);
  const n = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const cx = 6 + ((w - 12) * i) / (n - 1);
    const r = 4 + rand() * 6;
    b.ellipse(cx, 15 - r * 0.6, r, r * 0.85, 0xf6f8f4);
  }
  b.rect(4, 14, w - 6, 4, 0xf6f8f4);
  // shade bottom rows
  for (let y = 15; y < 18; y++) for (let x = 0; x < w + 4; x++) if (b.get(x, y) >>> 24) b.put(x, y, y > 16 ? 0xc6dbe6 : 0xdbe8ee);
  return b.toCanvas();
}

function meadow(): { canvas: HTMLCanvasElement; chimney: { x: number; y: number }; flowers: { x: number; y: number }[] } {
  const H = 60;
  const b = new PixBuf(WORLD_W, H);
  const G = H; // ground line (world y 0) is just below the canvas
  const rand = mulberry32(7);

  // --- round tree ---
  const tree = (tx: number, h: number, r: number) => {
    for (let y = G - h; y < G; y++) for (let i = -2; i <= 1; i++) b.put(tx + i, y, i === -2 ? 0x9a6a44 : i === 1 ? 0x5a3420 : 0x7a4a2e);
    const cy = G - h - r * 0.6;
    b.ellipse(tx, cy, r, r * 0.95, 0x4f8f3a, 0x3a6f2e, 0x6fae4a, 0x2f5a28);
    b.ellipse(tx - r * 0.45, cy + r * 0.25, r * 0.55, r * 0.5, 0x4f8f3a, 0x3a6f2e, 0x6fae4a, 0x2f5a28);
    b.ellipse(tx + r * 0.5, cy + r * 0.2, r * 0.55, r * 0.5, 0x4f8f3a, 0x3a6f2e, 0x6fae4a, 0x2f5a28);
    for (let i = 0; i < 8; i++) b.put(tx - r * 0.6 + rand() * r * 1.2, cy - r * 0.6 + rand() * r, 0x7fbe55);
  };
  // --- pine ---
  const pine = (tx: number, h: number) => {
    for (let y = G - 5; y < G; y++) b.put(tx, y, 0x6a3a24);
    for (let j = 0; j < h; j++) {
      const w = Math.floor(1 + (j % 7) * 0.9 + j * 0.18);
      for (let i = -w; i <= w; i++) b.put(tx + i, G - 5 - h + j, i === -w || i === w ? 0x24502a : i < 0 ? 0x3a7a3a : 0x2f6a32);
    }
  };

  // --- log cabin ---
  const cab = (cx: number) => {
    const w = 40;
    const x0 = cx - w / 2;
    const wallTop = G - 22;
    for (let y = wallTop; y < G; y++)
      for (let x = x0; x < x0 + w; x++) {
        const log = (y - wallTop) % 4;
        b.put(x, y, log === 0 ? 0x5a2e1a : log === 3 ? 0x6e3a22 : 0x8a4a2a);
      }
    // log ends
    for (let y = wallTop + 1; y < G; y += 4) {
      for (const ex of [x0 - 2, x0 + w]) {
        b.ellipse(ex + 1, y + 1.5, 2, 2, 0xc98a4a, 0x8a5a2a, 0xe0a860);
        b.put(ex + 1, y + 1, 0x8a5a2a);
      }
    }
    // door
    b.rect(cx - 4, G - 14, 9, 14, 0x3a1c10);
    b.rect(cx - 5, G - 15, 11, 1, 0xc98a4a);
    b.rect(cx - 5, G - 15, 1, 15, 0xc98a4a);
    b.rect(cx + 5, G - 15, 1, 15, 0xc98a4a);
    b.put(cx + 3, G - 7, 0xf0c95a);
    // window with warm light
    b.rect(x0 + 5, G - 16, 7, 6, 0x3a1c10);
    b.rect(x0 + 6, G - 15, 5, 4, 0xf0d080);
    b.put(x0 + 8, G - 15, 0x3a1c10);
    b.put(x0 + 8, G - 14, 0x3a1c10);
    b.put(x0 + 8, G - 13, 0x3a1c10);
    b.rect(x0 + 6, G - 13, 5, 1, 0x3a1c10);
    // roof
    const rh = 15;
    for (let j = 0; j < rh; j++) {
      const half = Math.floor((j / rh) * (w / 2 + 5)) + 2;
      for (let i = -half; i <= half; i++) {
        const sh = (j + (i + 50) % 6 < 3 ? 0 : 1) % 2;
        const shingle = j % 3 === 2 ? 0xa0521c : sh ? 0xd9822b : 0xe8963a;
        b.put(cx + i, wallTop - rh + j, i === -half || i === half ? 0x7a3a16 : shingle);
      }
    }
    for (let i = -(w / 2 + 6); i <= w / 2 + 6; i++) b.put(cx + i, wallTop, 0x7a3a16);
    // chimney
    b.rect(cx + 10, wallTop - rh - 2, 5, 9, 0x8c8088);
    b.rect(cx + 9, wallTop - rh - 3, 7, 2, 0x6a5f66);
    // leafy sprig on the roof
    b.line(cx - 2, wallTop - rh, cx - 6, wallTop - rh - 8, 0x8a5a2a);
    b.ellipse(cx - 9, wallTop - rh - 9, 3, 2, 0x4f8f3a, 0x3a6f2e, 0x6fae4a);
    return { x: cx + 12, y: wallTop - rh - 4 };
  };

  pine(14, 34);
  tree(36, 14, 12);
  const chimney = cab(96);
  // fence
  for (let x = 120; x < 142; x++) {
    b.put(x, G - 8, 0xc9a070);
    b.put(x, G - 4, 0xc9a070);
  }
  for (let x = 120; x < 143; x += 5) for (let y = G - 10; y < G; y++) b.put(x, y, y === G - 10 ? 0xe0bf86 : 0xa07a4a);
  tree(236, 16, 14);
  pine(288, 40);
  pine(306, 28);

  // grass tufts and flowers along the ground line
  const flowers: { x: number; y: number }[] = [];
  for (let x = 0; x < WORLD_W; x++) {
    const h = hash2(x, 3, 1);
    if (h > 0.55) b.put(x, G - 1, 0x4f9a3a);
    if (h > 0.8) b.put(x, G - 2, 0x5fae45);
    if (h > 0.93) b.put(x, G - 3, 0x6fbe50);
    if (h < 0.06 && Math.abs(x - 160) > 18) {
      const col = [0xe04a3a, 0xf4efe0, 0xf0c95a, 0xc080e0][Math.floor(hash2(x, 9, 1) * 4)];
      b.put(x, G - 2, 0x3f7a35);
      b.put(x, G - 3, col);
      b.put(x - 1, G - 4, col);
      b.put(x + 1, G - 4, col);
      b.put(x, G - 5, col);
      b.put(x, G - 4, 0xf8e070);
      flowers.push({ x, y: -5 });
    }
  }
  return { canvas: b.toCanvas(), chimney: { x: chimney.x, y: chimney.y - H }, flowers };
}

export function buildSurface(): SurfaceArt {
  const m = meadow();
  return {
    far: mountains(),
    hills: hills(),
    meadow: m.canvas,
    clouds: [cloud(1), cloud(2), cloud(3), cloud(4)],
    chimney: m.chimney,
    flowers: m.flowers,
  };
}

/** Banded, dithered sky between screen rows 0 and groundY. */
export function drawSky(ctx: CanvasRenderingContext2D, W: number, groundY: number) {
  const bands = [26, 64, 120];
  for (let y = 0; y < groundY; y++) {
    const d = groundY - y;
    let i = 0;
    while (i < bands.length && d > bands[i]) i++;
    const ci = SKY.length - 1 - i;
    const next = bands[i - 1];
    // two-row dither at band edges
    if (i > 0 && d - next <= 2) {
      for (let x = 0; x < W; x += 1) {
        ctx.fillStyle = "#" + (bayer(x, y) < 0.5 ? SKY[ci] : SKY[ci + 1]).toString(16).padStart(6, "0");
        ctx.fillRect(x, y, 1, 1);
      }
      continue;
    }
    ctx.fillStyle = "#" + SKY[ci].toString(16).padStart(6, "0");
    ctx.fillRect(0, y, W, 1);
  }
}
