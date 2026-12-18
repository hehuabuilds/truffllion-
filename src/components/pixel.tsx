"use client";
import type { ReactNode } from "react";

/** Hard-edged SVG sprite from a character grid. '.' = transparent. */
export function PixelIcon({
  rows,
  palette,
  size = 3,
  className,
  title,
}: {
  rows: string[];
  palette: Record<string, string>;
  size?: number;
  className?: string;
  title?: string;
}) {
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  const rects: ReactNode[] = [];
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      const fill = palette[ch];
      if (fill) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={fill} />);
    }),
  );
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w * size}
      height={h * size}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title ? <title>{title}</title> : null}
      {rects}
    </svg>
  );
}

export const TRUFFLE = {
  rows: [
    "...oooo...",
    "..obbbbo..",
    ".oblbbbbo.",
    "obbbbdbbbo",
    "oblbbbblbo",
    "obbdbbbbbo",
    ".obbbbdbo.",
    "..oooooo..",
  ],
  palette: { o: "#1a1014", b: "#4a352d", l: "#7a5e4e", d: "#2a1d1a" },
};

export const GOLD_TRUFFLE = {
  rows: TRUFFLE.rows,
  palette: { o: "#5a3a08", b: "#f0c95a", l: "#fff0a8", d: "#c99a2e" },
};

export const SPEAKER_ON = {
  rows: ["...o....", "..oo..o.", "oooo...o", "oooo.o.o", "oooo...o", "..oo..o.", "...o...."],
  palette: { o: "#f6e7c8" },
};
export const SPEAKER_OFF = {
  rows: ["...o....", "..oo....", "oooo.o.o", "oooo..o.", "oooo.o.o", "..oo....", "...o...."],
  palette: { o: "#f6e7c8" },
};

export const PIG_HEAD = {
  rows: [
    ".o.....o.",
    "oeo...oeo",
    "opppppppo",
    "opwppwppo",
    "opppppppo",
    "opsnnnspo",
    "opsNsNspo",
    ".oppppppo",
    "..ooooo..",
  ],
  palette: { o: "#6e2e3e", e: "#d98892", p: "#e7a3a0", w: "#2a161c", s: "#f28597", n: "#ec949f", N: "#6e2e3e" },
};

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`px-panel ${className}`}>{children}</div>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#07050c]/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="px-panel anim-pop w-full max-w-[420px] max-h-[86dvh] overflow-y-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-pixel text-[13px] text-[#f0c95a] px-shadow">{title}</h2>
          <button className="px-btn px-btn-dark px-btn-sm" onClick={onClose} aria-label="Close" autoFocus>
            X
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
