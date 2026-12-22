"use client";

import { PixelIcon } from "./pixel";

/**
 * Pig avatars for duel players: 8 coats × 4 accessories, handed out in join
 * order so every pig in a 20-player duel looks different.
 */

const HEAD = [
  ".oo......oo.",
  ".oeo....oeo.",
  ".oppppppppo.",
  "oppppppppppo",
  "oppwppppwppo",
  "oppppppppppo",
  "oppssssssppo",
  "oppsNssNsppo",
  ".oppppppppo.",
  "..oooooooo..",
];

const ACCESSORIES: { name: string; rows: string[] }[] = [
  { name: "", rows: ["............", "............", "............"] },
  { name: "bow", rows: ["............", "BB.BB.......", ".BBB........"] },
  { name: "top hat", rows: ["....HHHH....", "....HHHH....", "...HHHHHH..."] },
  { name: "crown", rows: ["...y.yy.y...", "...yyyyyy...", "............"] },
];

const COATS: { name: string; p: string; e: string; s: string; o: string; w: string }[] = [
  { name: "pink", p: "#e7a3a0", e: "#d98892", s: "#f28597", o: "#6e2e3e", w: "#2a161c" },
  { name: "ginger", p: "#e08848", e: "#b8602c", s: "#f0a070", o: "#5a2a10", w: "#221008" },
  { name: "charcoal", p: "#4a4450", e: "#34303a", s: "#6a6070", o: "#16121a", w: "#f6e7c8" },
  { name: "cream", p: "#f4ead6", e: "#d8c8a8", s: "#f0c8b8", o: "#6a5a48", w: "#2a2018" },
  { name: "chocolate", p: "#8a5a3c", e: "#6a4028", s: "#b07a58", o: "#2a1610", w: "#f6e7c8" },
  { name: "golden", p: "#f0c95a", e: "#c99a2e", s: "#ffe08a", o: "#5a3a08", w: "#2a1a04" },
  { name: "wild boar", p: "#8a7a62", e: "#6a5a44", s: "#a8987c", o: "#2a2216", w: "#120e08" },
  { name: "peach", p: "#f0c2a0", e: "#d89a78", s: "#f4a98a", o: "#6a3a28", w: "#2a161c" },
];

export function avatarFor(index: number) {
  const coat = COATS[index % COATS.length];
  // shift the accessory each time the coats wrap, so (coat, accessory) never repeats within 32 players
  const acc = ACCESSORIES[(index + Math.floor(index / COATS.length)) % ACCESSORIES.length];
  return { coat, acc, label: acc.name ? `${coat.name} pig with a ${acc.name}` : `${coat.name} pig` };
}

export function PigAvatar({ index, size = 4 }: { index: number; size?: number }) {
  const { coat, acc, label } = avatarFor(index);
  // the accessory rows sit above the head; the bow overlaps the left ear
  const rows = [...acc.rows, ...HEAD];
  return (
    <PixelIcon
      rows={rows}
      size={size}
      title={label}
      palette={{ o: coat.o, e: coat.e, p: coat.p, s: coat.s, N: coat.o, w: coat.w, B: "#e0453a", H: "#2a1e2e", y: "#ffb020" }}
    />
  );
}

/** Chain-link glyph for the copy-link button. */
export const LINK_ICON = {
  rows: [
    "....oooo",
    "...o...o",
    "..o..o.o",
    ".o..o.o.",
    "o.o..o..",
    "o.o.o...",
    "o...o...",
    "oooo....",
  ],
  palette: { o: "#f6e7c8" },
};
