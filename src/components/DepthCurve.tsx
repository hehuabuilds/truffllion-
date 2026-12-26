"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface DistributionData {
  basis: "observed" | "estimated";
  n: number | null;
  step: number;
  mass: number[];
  better: number;
}

const PX = 2; // CSS px per curve pixel
const H = 56;
const LINE = "#f0c95a";
const FILL = "#7a5a12";
const AXIS = "#5e4a42";
const YOU = "#ff6f90";

/** Smoothed density at depth `m` (Gaussian kernel over the histogram bins). */
function smoother(mass: number[], step: number, sigma: number) {
  return (m: number) => {
    let s = 0;
    const lo = Math.max(0, Math.floor((m - 3 * sigma) / step));
    const hi = Math.min(mass.length - 1, Math.ceil((m + 3 * sigma) / step));
    for (let i = lo; i <= hi; i++) {
      const z = (i * step - m) / sigma;
      s += mass[i] * Math.exp(-0.5 * z * z);
    }
    return s;
  };
}

function quantile(mass: number[], step: number, q: number) {
  let s = 0;
  for (let i = 0; i < mass.length; i++) if ((s += mass[i]) >= q) return i * step;
  return (mass.length - 1) * step;
}

/** Bell curve of today's depths with the player's spot marked, in chunky pixels. */
export function DepthCurve({ data, depth }: { data: DistributionData; depth: number }) {
  const [w, setW] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrap = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.floor(el.clientWidth / PX)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const top = Math.max(quantile(data.mass, data.step, 0.995), depth * 1.08 + 40);
  const tick = [50, 100, 200, 250, 500, 1000].find((t) => top / t <= 7) ?? 1000;
  const xmax = Math.ceil(top / tick) * tick;
  const youX = Math.min(1, depth / xmax);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || w < 20) return;
    c.width = w;
    c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, w, H);
    const f = smoother(data.mass, data.step, Math.max(20, xmax / 40));
    const ys: number[] = [];
    let peak = 0;
    for (let x = 0; x < w; x++) {
      const v = f(((x + 0.5) / w) * xmax);
      ys.push(v);
      peak = Math.max(peak, v);
    }
    const base = H - 3;
    const hOf = (v: number) => Math.round((v / (peak || 1)) * (base - 5));
    for (let x = 0; x < w; x++) {
      const top = base - hOf(ys[x]);
      // dithered fill under the curve
      ctx.fillStyle = FILL;
      for (let y = top + 1; y < base; y++) if ((x + y) % 2 === 0) ctx.fillRect(x, y, 1, 1);
      // 2px line, joined to its neighbour so steep sides stay continuous
      const prev = x > 0 ? base - hOf(ys[x - 1]) : top;
      ctx.fillStyle = LINE;
      ctx.fillRect(x, Math.min(top, prev), 1, Math.abs(top - prev) + 2);
    }
    // axis + ticks
    ctx.fillStyle = AXIS;
    ctx.fillRect(0, base, w, 2);
    for (let m = 0; m <= xmax; m += tick) ctx.fillRect(Math.min(w - 1, Math.round((m / xmax) * (w - 1))), base + 2, 1, 1);
    // you
    const yx = Math.min(w - 2, Math.round(youX * (w - 1)));
    const yt = base - hOf(ys[Math.min(w - 1, yx)]);
    ctx.fillStyle = YOU;
    ctx.fillRect(yx, yt, 1, base - yt + 3);
    ctx.fillRect(yx - 1, yt - 2, 3, 3);
  }, [w, data, xmax, tick, youX]);

  // nobody is deeper than everyone: never round up to 100 or down to 0
  const pct = Math.min(99, Math.max(1, Math.round(data.better * 100)));
  const labels: number[] = [];
  for (let m = 0; m <= xmax; m += tick) labels.push(m);

  return (
    <figure className="mt-4" aria-label={`Depth distribution: better than ${pct}% of diggers`}>
      <div ref={wrap} className="relative w-full">
        <canvas ref={canvasRef} className="pixelated block" style={{ width: w * PX, height: H * PX }} aria-hidden="true" />
        <div className="relative h-[14px] mt-[3px]" aria-hidden="true">
          {labels.map((m) =>
            Math.abs(m / xmax - youX) < (m === xmax ? 0.16 : 0.09) ? null : (
              <span
                key={m}
                className="absolute font-pixel text-[8px] text-[#8a7d72]"
                style={{ left: `${(m / xmax) * 100}%`, transform: `translateX(${m === 0 ? 0 : m === xmax ? -100 : -50}%)` }}
              >
                {m.toLocaleString("en-US")}
              </span>
            ),
          )}
          <span
            className="absolute font-pixel text-[8px] text-[#ff6f90]"
            style={{ left: `${youX * 100}%`, transform: `translateX(${youX < 0.05 ? 0 : youX > 0.95 ? -100 : -50}%)` }}
          >
            YOU
          </span>
        </div>
      </div>
      <figcaption className="mt-2 font-pixel text-[8px] leading-[14px] text-[#f6e7c8]">
        {data.basis === "observed" ? (
          <>DEEPER THAN {pct}% OF TODAY&apos;S {data.n?.toLocaleString("en-US")} DIGGERS</>
        ) : (
          <>
            DEEPER THAN ~{pct}% OF DIGGERS <span className="text-[#8a7d72]">(EST.)</span>
          </>
        )}
      </figcaption>
    </figure>
  );
}
