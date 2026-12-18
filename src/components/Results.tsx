"use client";

import { useEffect, useState } from "react";
import { sound } from "@/game/audio";
import { formatShare, LAYERS, layerIndexAt, rankFor, TIERS, totals, type Judgement, type Tier } from "@/game/tiers";
import { DepthCurve, type DistributionData } from "./DepthCurve";
import { GOLD_TRUFFLE, PixelIcon, TRUFFLE } from "./pixel";

export function shareText(day: number, js: Judgement[], host: string): string {
  const t = totals(js);
  const squares = js.map((j) => TIERS[j.tier].square).join("");
  return [
    `TRUFFILLION #${day}`,
    `${t.depth.toLocaleString("en-US")} m · ${rankFor(t.depth)}`,
    squares,
    `Dig deeper → ${host}`,
  ].join("\n");
}

export function Results(props: {
  day: number;
  answers: Judgement[];
  questions: { id: string; prompt: string }[];
  countdown: string;
  streak: number;
  board: { rank: number; total: number } | null;
  onStats: () => void;
  onHome: () => void;
  mobile: boolean;
}) {
  const { answers } = props;
  const t = totals(answers);
  const rank = rankFor(t.depth);
  const layer = LAYERS[layerIndexAt(t.depth)];
  const [copied, setCopied] = useState<string | null>(null);
  const [dist, setDist] = useState<DistributionData | null>(null);
  // refetch once the server has stored this play (board arrives after submit)
  useEffect(() => {
    let live = true;
    fetch(`/api/distribution?day=${props.day}&depth=${t.depth}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: DistributionData | null) => live && d?.mass?.length && setDist(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [props.day, t.depth, props.board]);

  let rarestI = -1;
  answers.forEach((j, i) => {
    if (j.tier > 0 && (rarestI < 0 || j.tier > answers[rarestI].tier || (j.tier === answers[rarestI].tier && j.share < answers[rarestI].share))) rarestI = i;
  });
  const rarest = rarestI >= 0 ? answers[rarestI] : null;
  const counts = [0, 0, 0, 0, 0, 0];
  for (const j of answers) counts[j.tier]++;
  const legend = rank === "One in a Truffillion";

  const share = async () => {
    sound.play("click");
    const text = shareText(props.day, answers, window.location.host);
    try {
      if (navigator.share && props.mobile) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied("COPIED!");
    } catch {
      setCopied("COPY FAILED");
    }
    window.setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div className="absolute z-20 inset-x-3 bottom-3 flex justify-center lg:inset-x-auto lg:right-[5vw] lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2">
      <section className="px-panel anim-pop w-full max-w-[500px] lg:w-[440px] max-h-[64dvh] lg:max-h-[84dvh] overflow-y-auto p-4 sm:p-5" aria-label="Results">
        <div className="flex items-center justify-between">
          <span className="font-pixel text-[9px] text-[#d9c9a3]">DIG #{props.day} COMPLETE</span>
          <span className="font-pixel text-[9px] text-[#d9c9a3]">STREAK {props.streak}</span>
        </div>

        <div className="mt-4 flex items-center gap-3">
          <PixelIcon {...(legend ? GOLD_TRUFFLE : TRUFFLE)} size={4} />
          <div>
            <div className={`font-pixel text-[13px] sm:text-[16px] ${legend ? "anim-shimmer text-[#f0c95a]" : "text-[#f0c95a]"}`}>{rank.toUpperCase()}</div>
            <div className="font-body text-[17px] text-[#d9c9a3] mt-1">Reached {layer.name}</div>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Stat label="DEPTH" value={`${t.depth.toLocaleString("en-US")}m`} />
          <Stat label="SCORE" value={t.score.toLocaleString("en-US")} />
          <Stat label="FOUND" value={`${t.correct}/${answers.length}`} />
        </dl>

        {dist && <DepthCurve data={dist} depth={t.depth} />}

        <div className="mt-4">
          <div className="font-pixel text-[8px] text-[#b8a48a] mb-2">RARITY</div>
          <div className="flex flex-col gap-[5px]">
            {([5, 4, 3, 2, 1, 0] as Tier[]).map((tier) => (
              <div key={tier} className="flex items-center gap-2">
                <span className="font-pixel text-[7px] w-[86px] shrink-0" style={{ color: TIERS[tier].color }}>
                  {tier === 0 ? "MISSED" : TIERS[tier].label}
                </span>
                <span className="flex gap-[3px]">
                  {Array.from({ length: counts[tier] }, (_, i) => (
                    <span key={i} className="pip" style={{ background: TIERS[tier].color }} />
                  ))}
                  {counts[tier] === 0 && <span className="font-pixel text-[7px] text-[#5e4a42]">·</span>}
                </span>
              </div>
            ))}
          </div>
        </div>

        {rarest && (
          <div className="mt-4 border-t-4 border-[#1a100e] pt-3">
            <div className="font-pixel text-[8px] text-[#b8a48a]">RAREST FIND</div>
            <div className="font-body text-[22px] text-[#fff6dc] mt-1">
              {rarest.canon}{" "}
              <span className="font-pixel text-[9px] align-middle" style={{ color: TIERS[rarest.tier].color }}>
                {TIERS[rarest.tier].label}
              </span>
            </div>
            <div className="font-body text-[15px] text-[#b8a48a]">
              {props.questions[rarestI]?.prompt} · {rarest.basis === "observed" ? "seen in" : "est."} {formatShare(rarest.share)}
            </div>
          </div>
        )}

        <details className="mt-3 group">
          <summary className="font-pixel text-[8px] text-[#b8a48a] cursor-pointer list-none hover:text-[#f6e7c8]">
            <span className="group-open:hidden">▸ YOUR ANSWERS</span>
            <span className="hidden group-open:inline">▾ YOUR ANSWERS</span>
          </summary>
          <ol className="mt-2 flex flex-col gap-1">
            {answers.map((j, i) => (
              <li key={i} className="flex justify-between gap-3 font-body text-[15px]">
                <span className="text-[#b8a48a] truncate">{props.questions[i]?.prompt.replace(/^Name (a|an) /, "").replace(/\.$/, "")}</span>
                <span className="shrink-0" style={{ color: TIERS[j.tier].color }}>
                  {j.tier > 0 ? j.canon : "—"}
                </span>
              </li>
            ))}
          </ol>
        </details>

        {props.board && (
          <div className="mt-3 font-pixel text-[8px] text-[#d9c9a3]">
            TODAY: #{props.board.rank.toLocaleString("en-US")} OF {props.board.total.toLocaleString("en-US")} DIGGERS
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button className="px-btn flex-1" onClick={share}>
            {copied ?? "SHARE"}
          </button>
          <button className="px-btn px-btn-dark" onClick={props.onStats}>
            STATS
          </button>
          <button className="px-btn px-btn-dark" onClick={props.onHome}>
            MENU
          </button>
        </div>
        <div className="mt-3 text-center font-pixel text-[8px] text-[#b8a48a]">NEXT DIG IN {props.countdown}</div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#1e1311] py-2 px-1">
      <dt className="font-pixel text-[7px] text-[#b8a48a]">{label}</dt>
      <dd className="font-pixel text-[12px] sm:text-[14px] text-[#fff6dc] mt-2 tabular-nums">{value}</dd>
    </div>
  );
}
