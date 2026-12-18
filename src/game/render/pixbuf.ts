import { px } from "./palette";

/**
 * A 32-bit pixel buffer addressed in *world* coordinates (origin ox, oy).
 * Everything static in the world is drawn into these with hard pixels,
 * then blitted to a canvas once.
 */
export class PixBuf {
  readonly data: Uint32Array;
  readonly image: ImageData;
  constructor(
    readonly w: number,
    readonly h: number,
    public ox = 0,
    public oy = 0,
  ) {
    this.image = new ImageData(w, h);
    this.data = new Uint32Array(this.image.data.buffer);
  }

  inside(x: number, y: number) {
    const lx = x - this.ox;
    const ly = y - this.oy;
    return lx >= 0 && ly >= 0 && lx < this.w && ly < this.h;
  }

  put(x: number, y: number, rgb: number, a = 255) {
    const lx = (x | 0) - this.ox;
    const ly = (y | 0) - this.oy;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return;
    this.data[ly * this.w + lx] = px(rgb, a);
  }

  putRaw(x: number, y: number, v: number) {
    const lx = (x | 0) - this.ox;
    const ly = (y | 0) - this.oy;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return;
    this.data[ly * this.w + lx] = v;
  }

  get(x: number, y: number): number {
    const lx = (x | 0) - this.ox;
    const ly = (y | 0) - this.oy;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return 0;
    return this.data[ly * this.w + lx];
  }

  rect(x: number, y: number, w: number, h: number, rgb: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, rgb);
  }

  /** Filled ellipse; `shade` (optional) colours the lower-right rim, `light` the upper-left. */
  ellipse(cx: number, cy: number, rx: number, ry: number, rgb: number, shade?: number, light?: number, outline?: number) {
    const x0 = Math.floor(cx - rx - 1);
    const x1 = Math.ceil(cx + rx + 1);
    const y0 = Math.floor(cy - ry - 1);
    const y1 = Math.ceil(cy + ry + 1);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const d = dx * dx + dy * dy;
        if (d > 1) continue;
        let c = rgb;
        if (outline !== undefined && d > 0.72 && rx > 2) c = outline;
        else if (shade !== undefined && dx * 0.6 + dy > 0.55) c = shade;
        else if (light !== undefined && dx * 0.5 + dy < -0.5) c = light;
        this.put(x, y, c);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, rgb: number) {
    x0 |= 0;
    y0 |= 0;
    x1 |= 0;
    y1 |= 0;
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.put(x0, y0, rgb);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }

  /** Draws a 1px outline around every opaque pixel (into transparent neighbours). */
  outline(rgb: number) {
    const { w, h, data } = this;
    const v = px(rgb);
    const mark: number[] = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[y * w + x] >>> 24) continue;
        const n =
          (x > 0 && data[y * w + x - 1] >>> 24) ||
          (x < w - 1 && data[y * w + x + 1] >>> 24) ||
          (y > 0 && data[(y - 1) * w + x] >>> 24) ||
          (y < h - 1 && data[(y + 1) * w + x] >>> 24);
        if (n) mark.push(y * w + x);
      }
    }
    for (const i of mark) data[i] = v;
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = this.w;
    c.height = this.h;
    c.getContext("2d")!.putImageData(this.image, 0, 0);
    return c;
  }
}
