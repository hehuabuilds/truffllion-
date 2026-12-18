import { hash2 } from "../rng";

/** 0xRRGGBB → little-endian ABGR uint32 for ImageData buffers. */
export function px(rgb: number, a = 255): number {
  const r = (rgb >> 16) & 255;
  const g = (rgb >> 8) & 255;
  const b = rgb & 255;
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

export function css(rgb: number): string {
  return "#" + rgb.toString(16).padStart(6, "0");
}

export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export function bayer(x: number, y: number): number {
  return BAYER4[(y & 3) * 4 + (x & 3)];
}

export interface SoilPalette {
  a: number;
  b: number;
  c: number;
  s1: number;
  s2: number;
  rim: number;
  v: number;
  back: number;
  back2: number;
  floor: number;
}

/** Index matches LAYERS (1 = topsoil … 6 = legendary). Index 0 reuses topsoil. */
export const SOIL: SoilPalette[] = [
  { a: 0x7a5236, b: 0x8a6040, c: 0x63412b, s1: 0xa67c52, s2: 0x4a2f1f, rim: 0x3a2418, v: 0x2e1d14, back: 0x3a2619, back2: 0x45301f, floor: 0x9a7048 },
  { a: 0x7a5236, b: 0x8a6040, c: 0x63412b, s1: 0xa67c52, s2: 0x4a2f1f, rim: 0x3a2418, v: 0x2e1d14, back: 0x3a2619, back2: 0x45301f, floor: 0x9a7048 },
  { a: 0x67432f, b: 0x754e37, c: 0x553625, s1: 0x94694a, s2: 0x3c271b, rim: 0x2c1b13, v: 0x24170f, back: 0x2e1d14, back2: 0x3a2619, floor: 0x8a6043 },
  { a: 0x4c3433, b: 0x573c3c, c: 0x3e2a2b, s1: 0x7a5a66, s2: 0x2c1d20, rim: 0x1f1418, v: 0x1a1117, back: 0x21161d, back2: 0x2c1e28, floor: 0x6e5060 },
  { a: 0x4a4048, b: 0x554a53, c: 0x3b333b, s1: 0x6e6370, s2: 0x2a242b, rim: 0x1a161c, v: 0x141119, back: 0x1b1720, back2: 0x262130, floor: 0x786a78 },
  { a: 0x2f2648, b: 0x3a2f58, c: 0x251e3a, s1: 0x54479a, s2: 0x1b1530, rim: 0x120e22, v: 0x0e0b1c, back: 0x140f28, back2: 0x1d1738, floor: 0x5a4ca8 },
  { a: 0x4b3f54, b: 0x574a61, c: 0x3a3044, s1: 0x8a7a5a, s2: 0x2a2232, rim: 0x1a1520, v: 0x0f0c16, back: 0x18121f, back2: 0x231a2c, floor: 0xb0924a },
];

export const C = {
  outline: 0x5e2a36,
  root: 0x8b5a3c,
  rootDark: 0x6b4128,
  rootLight: 0xa8744d,
  bone: 0xe6dcc3,
  boneDark: 0xb9ab8c,
  carrot: 0xe07b39,
  carrotDark: 0xb85a24,
  leaf: 0x6fa84a,
  leafDark: 0x3f7a35,
  potato: 0xc9a066,
  potatoDark: 0x9c7a48,
  worm: 0xe79a9a,
  wormDark: 0xc06e78,
  stone: 0x8c8088,
  stoneDark: 0x6a5f66,
  stoneLight: 0xa99da3,
  mycel: 0xd8cbd8,
  mycelDim: 0x9a8aa0,
  truffle: 0x3a2a26,
  truffleLight: 0x5c463c,
  truffleDark: 0x22171a,
  gold: 0xf0c95a,
  goldDark: 0xc99a2e,
  goldLight: 0xfff0a8,
  red: 0xd0503f,
  redDark: 0x9e3328,
  cream: 0xf4e9d8,
  stem: 0xe8dcc8,
  stemDark: 0xbfae98,
  water: 0x2f5f8f,
  waterLight: 0x4a86b8,
  waterShine: 0x9fd0f0,
  stal: 0x6e6370,
  stalLight: 0x8a7f8c,
  crystal: 0x7fd1e0,
  crystalDark: 0x4aa0c0,
  crystalLight: 0xd6f6ff,
  cyan: 0x3fb8c8,
  cyanDark: 0x2a8a9e,
  cyanLight: 0x8ff0f0,
  purple: 0x8a5cd0,
  purpleDark: 0x5e3aa0,
  purpleLight: 0xc9a0ff,
  pstem: 0xcfc3e8,
  pstemDark: 0x9a8cc0,
  glow: 0x6ff0c0,
  metal: 0x9aa3ab,
  metalDark: 0x6b737b,
  metalLight: 0xd0d6dc,
  rust: 0xa0583a,
  brick: 0x5e4f6a,
  brickDark: 0x3e3348,
  brickLight: 0x7a6a86,
};

/* ---------- value noise ---------- */

function smooth(t: number) {
  return t * t * (3 - 2 * t);
}

export function vnoise(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = smooth(x - xi);
  const fy = smooth(y - yi);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function fbm(x: number, y: number, seed = 0): number {
  return vnoise(x, y, seed) * 0.65 + vnoise(x * 2.03, y * 2.03, seed + 17) * 0.35;
}
