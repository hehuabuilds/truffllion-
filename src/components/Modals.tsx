"use client";

import { useEffect, useState } from "react";
import { computeStats, type Prefs } from "@/game/storage";
import { QUESTIONS_PER_DAY, RANKS, SECONDS_PER_QUESTION, TIERS, type Tier } from "@/game/tiers";
import { Modal } from "./pixel";

function useEsc(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
}

export function HelpModal({ onClose }: { onClose: () => void }) {
  useEsc(onClose);
  return (
    <Modal title="HOW TO PLAY" onClose={onClose}>
      <div className="font-body text-[17px] leading-snug text-[#f6e7c8] flex flex-col gap-3">
        <p>
          {QUESTIONS_PER_DAY} food questions a day. {SECONDS_PER_QUESTION} seconds each. Type any answer that fits.
        </p>
        <p>
          The <span className="text-[#f0c95a]">rarer</span> your correct answer, the deeper the pig digs.
        </p>
        <ul className="flex flex-col gap-1 font-pixel text-[8px] mt-1">
          {([1, 2, 3, 4, 5] as Tier[]).map((t) => (
            <li key={t} className="flex justify-between">
              <span style={{ color: TIERS[t].color }}>{TIERS[t].label}</span>
              <span className="text-[#d9c9a3]">+{TIERS[t].meters} M</span>
            </li>
          ))}
        </ul>
        <p className="text-[#d9c9a3]">A new dig opens every day at 00:00 UTC.</p>
      </div>
    </Modal>
  );
}

export function StatsModal({
  day,
  prefs,
  setPrefs,
  onClose,
}: {
  day: number;
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
  onClose: () => void;
}) {
  useEsc(onClose);
  const s = computeStats(day);
  const [nick, setNick] = useState(prefs.nickname);
  const maxCount = Math.max(1, ...s.tierCounts);
  return (
    <Modal title="STATISTICS" onClose={onClose}>
      <dl className="grid grid-cols-2 gap-2 text-center">
        {[
          ["PLAYED", s.played],
          ["STREAK", s.streak],
          ["BEST STREAK", s.bestStreak],
          ["DEEPEST", `${s.bestDepth.toLocaleString("en-US")}m`],
        ].map(([k, v]) => (
          <div key={k} className="bg-[#1e1311] py-2">
            <dt className="font-pixel text-[7px] text-[#b8a48a]">{k}</dt>
            <dd className="font-pixel text-[14px] text-[#fff6dc] mt-2">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 font-pixel text-[8px] text-[#b8a48a] mb-2">ALL-TIME FINDS</div>
      <div className="flex flex-col gap-[6px]">
        {([5, 4, 3, 2, 1] as Tier[]).map((t) => (
          <div key={t} className="flex items-center gap-2">
            <span className="font-pixel text-[7px] w-[86px] shrink-0" style={{ color: TIERS[t].color }}>
              {TIERS[t].label}
            </span>
            <span className="h-[8px]" style={{ width: `${Math.max(2, (s.tierCounts[t] / maxCount) * 100)}%`, background: TIERS[t].color }} />
            <span className="font-pixel text-[7px] text-[#d9c9a3]">{s.tierCounts[t]}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 font-pixel text-[8px] text-[#b8a48a] mb-2">RANKS</div>
      <ul className="flex flex-col gap-1 font-body text-[15px] text-[#d9c9a3]">
        {RANKS.map((r) => (
          <li key={r.name} className="flex justify-between">
            <span className={s.bestDepth >= r.from ? "text-[#fff6dc]" : ""}>{r.name}</span>
            <span>{r.from.toLocaleString("en-US")} m</span>
          </li>
        ))}
      </ul>
      <label className="mt-4 block font-pixel text-[8px] text-[#b8a48a]" htmlFor="nick">
        LEADERBOARD NAME
      </label>
      <input
        id="nick"
        className="px-input mt-2 w-full"
        value={nick}
        maxLength={16}
        placeholder="Anonymous pig"
        onChange={(e) => setNick(e.target.value)}
        onBlur={() => setPrefs({ ...prefs, nickname: nick.trim() })}
      />
    </Modal>
  );
}
