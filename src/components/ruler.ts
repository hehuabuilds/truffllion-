import { depthToY, yToDepth } from "@/game/render/world";
import type { Mode } from "@/game/render/engine";

const LINE = "rgba(214,220,240,0.7)";
const LABEL = "#e6e9f5";
const YOU = "#ff6f90";
const SHADOW = "rgba(10,8,16,0.85)";
const TOP_CLEAR = 64; // keep clear of the HUD row

/** Depth gauge drawn down the right edge, scrolling with the engine camera. */
export class DepthRuler {
  private ctx: CanvasRenderingContext2D;
  private font = "monospace";
  private alpha = 0;
  private last = "";

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
    const fam = getComputedStyle(canvas).getPropertyValue("--font-body").trim();
    if (fam) this.font = fam;
    document.fonts?.ready.then(() => (this.last = ""));
  }

  draw(cam: number, k: number, pigY: number, mode: Mode) {
    const { canvas, ctx } = this;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const target = mode === "play" ? 1 : 0;
    this.alpha += (target - this.alpha) * 0.12;
    if (Math.abs(target - this.alpha) < 0.01) this.alpha = target;

    const key = `${Math.round(cam * k)}|${Math.round(pigY * k)}|${this.alpha.toFixed(2)}|${w}|${h}|${dpr}`;
    if (key === this.last) return;
    this.last = key;

    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (this.alpha <= 0) return;
    ctx.globalAlpha = this.alpha;

    const narrow = w < 90;
    const axis = w - (narrow ? 6 : 10);
    const sy = (worldY: number) => Math.round((worldY - cam) * k) + 0.5;

    // dark backing strip so the gauge reads on bright soil
    const y0 = Math.max(TOP_CLEAR, sy(0));
    if (y0 < h) {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, "rgba(10,8,16,0)");
      g.addColorStop(1, "rgba(10,8,16,0.55)");
      ctx.fillStyle = g;
      ctx.fillRect(0, y0 - 12, w, h - y0 + 12);
    }
    ctx.shadowColor = SHADOW;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
    ctx.shadowBlur = 0;
    ctx.fillStyle = LINE;
    ctx.fillRect(axis, y0, 2, h - y0);

    // ticks every 20 m, labels every 100 m
    const dTop = Math.max(0, Math.floor(yToDepth(cam + TOP_CLEAR / k) / 20) * 20);
    const dBot = yToDepth(cam + h / k) + 20;
    ctx.font = `${narrow ? 12 : 17}px ${this.font}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let d = dTop; d <= dBot; d += 20) {
      const y = sy(depthToY(d));
      if (y < TOP_CLEAR || y > h) continue;
      const major = d % 100 === 0;
      const len = major ? (narrow ? 12 : 20) : narrow ? 5 : 8;
      ctx.fillStyle = LINE;
      ctx.fillRect(axis - len, Math.floor(y) - 1, len, 2);
      if (major) {
        ctx.fillStyle = LABEL;
        ctx.fillText(d === 0 ? "0m" : `-${d.toLocaleString("en-US")}m`, axis - len - 5, y);
      }
    }

    // YOU marker at the pig
    if (mode === "play") {
      const y = sy(pigY - 6);
      if (y >= TOP_CLEAR && y <= h - 4) {
        ctx.fillStyle = YOU;
        const x0 = axis - (narrow ? 20 : 34);
        ctx.fillRect(x0, Math.floor(y) - 1, axis - x0, 2);
        ctx.beginPath();
        ctx.moveTo(w - 1, y - 6);
        ctx.lineTo(axis - 2, y);
        ctx.lineTo(w - 1, y + 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillText("YOU", x0 - 5, y);
      }
    }
    ctx.shadowColor = "transparent";
    ctx.globalAlpha = 1;
  }
}
