"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { sound } from "@/game/audio";
import { dayNumber, formatCountdown, msUntilNextDay } from "@/game/calendar";
import { Engine, type Sfx } from "@/game/render/engine";
import {
  computeStats, loadPrefs, loadProgress, playerId, recordResult, rememberPrompts, saveProgress, savePrefs,
  type DayProgress, type Prefs,
} from "@/game/storage";
import {
  formatShare, LAYERS, layerIndexAt, QUESTIONS_PER_DAY, RANKS, SECONDS_PER_QUESTION, TIERS, totals,
  type Judgement,
} from "@/game/tiers";
import { HelpModal, StatsModal } from "./Modals";
import { PixelIcon, SPEAKER_OFF, SPEAKER_ON, TRUFFLE } from "./pixel";
import { Results } from "./Results";
import { DepthRuler } from "./ruler";

type Phase = "loading" | "home" | "question" | "judging" | "reveal" | "finale" | "results" | "error";

interface DailyQ {
  id: string;
  prompt: string;
}

const LEGEND_RANK = RANKS[RANKS.length - 1].from;

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const depthRef = useRef<HTMLSpanElement | null>(null);
  const depthValue = useRef(0);
  const layerRef = useRef(0);
  const bindDepth = useCallback((el: HTMLSpanElement | null) => {
    depthRef.current = el;
    if (el) el.textContent = Math.round(depthValue.current).toLocaleString("en-US");
  }, []);
  const inputRef = useRef<HTMLInputElement>(null);

  const [phase, setPhase] = useState<Phase>("loading");
  const [day, setDay] = useState(0);
  const [questions, setQuestions] = useState<DailyQ[]>([]);
  const [progress, setProgress] = useState<DayProgress | null>(null);
  const [prefs, setPrefsState] = useState<Prefs>({ sound: true, seenHelp: false, nickname: "" });
  const [input, setInput] = useState("");
  const [timeLeft, setTimeLeft] = useState(SECONDS_PER_QUESTION);
  const [reveal, setReveal] = useState<{ j: Judgement; raw: string | null } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [modal, setModal] = useState<"help" | "stats" | null>(null);
  const [layer, setLayer] = useState(0);
  const [mobile, setMobile] = useState(false);
  const [netError, setNetError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState("");
  const [board, setBoard] = useState<{ rank: number; total: number } | null>(null);
  const [canContinue, setCanContinue] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [wrongMsg, setWrongMsg] = useState<string | null>(null);
  const continueRef = useRef<(() => void) | null>(null);
  const rulerRef = useRef<HTMLCanvasElement>(null);

  const progressRef = useRef<DayProgress | null>(null);
  const phaseRef = useRef(phase);
  useEffect(() => {
    progressRef.current = progress;
    phaseRef.current = phase;
  }, [progress, phase]);

  /* ------------------------------ setup ------------------------------ */

  const setPrefs = useCallback((p: Prefs) => {
    setPrefsState(p);
    savePrefs(p);
    sound.setEnabled(p.sound);
  }, []);

  const updateProgress = useCallback((p: DayProgress) => {
    setProgress(p);
    saveProgress(p);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new Engine(canvas);
    engineRef.current = engine;
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqMobile = window.matchMedia("(max-width: 700px)");
    const apply = () => {
      engine.reduced = mqMotion.matches;
      setMobile(mqMobile.matches);
      engine.pigFrac = mqMobile.matches ? 0.68 : 0.47;
      engine.endFrac = mqMobile.matches ? 0.2 : 0.45;
      engine.homeFrac = mqMobile.matches ? 0.54 : 0.58;
      engine.resize();
    };
    apply();
    mqMotion.addEventListener("change", apply);
    mqMobile.addEventListener("change", apply);
    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(canvas.parentElement!);
    engine.onDepth = (m) => {
      depthValue.current = m;
      const li = layerIndexAt(m);
      if (li !== layerRef.current) {
        layerRef.current = li;
        setLayer(li);
      }
      if (depthRef.current) depthRef.current.textContent = Math.round(m).toLocaleString("en-US");
    };
    const ruler = new DepthRuler(rulerRef.current!);
    engine.onView = (cam, k, pigY, mode) => ruler.draw(cam, k, pigY, mode);
    engine.onSfx = (s: Sfx, tier?: number) => sound.play(s, tier);
    engine.onLayer = (L) => {
      sound.setAmbience(L);
      if (L >= 2) {
        setToast(LAYERS[L].name);
        window.setTimeout(() => setToast((t) => (t === LAYERS[L].name ? null : t)), 2600);
      }
    };
    return () => {
      ro.disconnect();
      mqMotion.removeEventListener("change", apply);
      mqMobile.removeEventListener("change", apply);
      engine.destroy();
    };
  }, []);

  // load the day
  useEffect(() => {
    const pr = loadPrefs();
    sound.enabled = pr.sound;
    const override = new URLSearchParams(window.location.search).get("day");
    const d = override ? Number(override) : dayNumber();
    fetch(`/api/daily?day=${d}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { day: number; questions: DailyQ[] }) => {
        setPrefsState(pr);
        setDay(data.day);
        setQuestions(data.questions);
        const p = loadProgress(data.day);
        setProgress(p);
        const depth = totals(p.answers.map((a) => a.j)).depth;
        const nooks = cumulative(p.answers.map((a) => a.j));
        const legend = p.done && depth >= LEGEND_RANK;
        engineRef.current?.setDepthInstant(depth, nooks, p.done ? "sleep" : "idle", legend);
        if (p.done) {
          engineRef.current?.setMode("end");
          engineRef.current?.snapCamera();
        }
        setPhase("home");
        if (!pr.seenHelp) setModal("help");
      })
      .catch(() => setPhase("error"));
  }, []);

  // countdown to next dig
  useEffect(() => {
    const tick = () => setCountdown(formatCountdown(msUntilNextDay()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  /* ------------------------------ flow ------------------------------- */

  const current = progress ? progress.answers.length : 0;

  useEffect(() => {
    if (phase === "question") rememberPrompts(questions.map((q) => q.prompt));
  }, [phase, questions]);

  const showQuestion = useCallback(
    (p: DayProgress) => {
      const next = { ...p, qStart: p.qStart ?? Date.now() };
      updateProgress(next);
      setInput("");
      setNetError(null);
      setWrongMsg(null);
      setPhase("question");
      window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 30);
    },
    [updateProgress],
  );

  const finish = useCallback(
    async (p: DayProgress) => {
      const engine = engineRef.current!;
      const t = totals(p.answers.map((a) => a.j));
      setPhase("finale");
      setReveal(null);
      await engine.finale(t.depth >= LEGEND_RANK);
      engine.setMode("end");
      const done = { ...p, done: true, qStart: null };
      updateProgress(done);
      recordResult(p.day, { ...t, tiers: p.answers.map((a) => a.j.tier) });
      setPhase("results");
      // server-side validation + leaderboard (best-effort)
      fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day: p.day, playerId: playerId(), nickname: loadPrefs().nickname || null, answers: p.answers.map((a) => a.raw) }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => res?.leaderboard && setBoard(res.leaderboard))
        .catch(() => {});
    },
    [updateProgress],
  );

  const submit = useCallback(
    async (raw: string | null, timedOut = false) => {
      const p = progressRef.current;
      if (!p || phaseRef.current !== "question") return;
      setPhase("judging");
      const index = p.answers.length;
      let j: Judgement;
      try {
        const res = await fetch("/api/answer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ day: p.day, index, text: raw }),
        });
        if (!res.ok) throw new Error(String(res.status));
        j = await res.json();
      } catch {
        setNetError("Lost the scent. Check your connection and try again.");
        setPhase("question");
        return;
      }
      // a wrong guess with time left: buzz, flash red, let them try again
      if (j.status === "none" && !timedOut) {
        const stillTime = p.qStart != null && Date.now() - p.qStart < SECONDS_PER_QUESTION * 1000;
        if (stillTime) {
          sound.play("buzz");
          setFlashKey((k) => k + 1);
          setWrongMsg(`"${raw}" isn't in the cookbook. Try again!`);
          setInput("");
          setPhase("question");
          window.setTimeout(() => {
            const el = inputRef.current;
            el?.focus({ preventScroll: true });
            const form = el?.closest("form");
            if (form) {
              form.classList.remove("anim-shake");
              void form.offsetWidth;
              form.classList.add("anim-shake");
            }
          }, 20);
          return;
        }
      }
      // ran out of time on a wrong guess: it counts as a timeout
      if (j.status === "none") j = { ...j, status: "timeout" };
      const next: DayProgress = { ...p, answers: [...p.answers, { raw, j }], qStart: null };
      updateProgress(next);
      setReveal({ j, raw });
      setPhase("reveal");
      const engine = engineRef.current!;
      if (j.tier > 0) await engine.dig(j.tier, j.meters);
      else await engine.miss(j.status === "timeout" ? "timeout" : "wrong");
      // hold the frame until the player chooses to carry on
      setCanContinue(true);
      await new Promise<void>((r) => (continueRef.current = r));
      continueRef.current = null;
      setCanContinue(false);
      sound.play("click");
      if (next.answers.length >= QUESTIONS_PER_DAY) await finish(next);
      else showQuestion(next);
    },
    [finish, showQuestion, updateProgress],
  );

  // question timer
  useEffect(() => {
    if (phase !== "question" || !progress?.qStart) return;
    const start = progress.qStart;
    let lastWhole = SECONDS_PER_QUESTION;
    const tick = () => {
      const left = Math.max(0, SECONDS_PER_QUESTION - (Date.now() - start) / 1000);
      setTimeLeft(left);
      const whole = Math.ceil(left);
      if (whole !== lastWhole && whole <= 5 && whole > 0) sound.play("tick");
      lastWhole = whole;
      if (left <= 0) void submit(inputRef.current?.value.trim() || null, true);
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [phase, progress?.qStart, submit]);

  const play = useCallback(async () => {
    sound.unlock();
    sound.setEnabled(prefs.sound);
    sound.play("click");
    const p = progressRef.current;
    if (!p) return;
    if (p.done) {
      setPhase("results");
      return;
    }
    sound.setAmbience(layerIndexAt(totals(p.answers.map((a) => a.j)).depth));
    setPhase("judging");
    if (p.answers.length === 0) await engineRef.current!.begin();
    else {
      engineRef.current!.setMode("play");
    }
    showQuestion(p);
  }, [prefs.sound, showQuestion]);

  const toggleSound = () => {
    sound.unlock();
    setPrefs({ ...prefs, sound: !prefs.sound });
    if (!prefs.sound) window.setTimeout(() => sound.play("click"), 30);
  };

  /* ------------------------------ view ------------------------------- */

  const t = progress ? totals(progress.answers.map((a) => a.j)) : { depth: 0, score: 0, correct: 0 };
  const playing = phase === "question" || phase === "judging" || phase === "reveal" || phase === "finale";
  const last = progress && progress.answers.length ? progress.answers[progress.answers.length - 1] : null;
  const started = !!progress && progress.answers.length > 0;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0e0b14] select-none">
      <div className="absolute inset-0 flex items-start justify-center overflow-hidden" aria-hidden="true">
        <canvas ref={canvasRef} className="pixelated block shrink-0" />
      </div>
      <canvas ref={rulerRef} className="absolute top-0 right-0 z-10 h-full w-[64px] sm:w-[118px] pointer-events-none" aria-hidden="true" />

      {/* ---------------------------- HUD ---------------------------- */}
      {phase !== "home" && phase !== "loading" && phase !== "error" && (
        <header className="absolute top-0 inset-x-0 z-20 flex items-start justify-between p-3 sm:p-4 pointer-events-none">
          <div className="flex items-center gap-2">
            <PixelIcon {...TRUFFLE} size={mobile ? 2 : 3} />
            <div>
              <div className="font-pixel text-[11px] sm:text-[13px] text-[#f6e7c8] px-shadow tracking-wide">TRUFFILLION</div>
              <div className="font-pixel text-[8px] sm:text-[9px] text-[#d9c9a3] px-shadow mt-1">DAILY DIG #{day}</div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="text-right">
              <div className="font-pixel text-[15px] sm:text-[20px] text-[#f6e7c8] px-shadow tabular-nums" aria-live="off">
                <span ref={bindDepth} />
                <span className="text-[10px] sm:text-[12px] ml-1">m</span>
              </div>
              <div className="font-pixel text-[7px] sm:text-[8px] text-[#d9c9a3] px-shadow mt-1 uppercase">{LAYERS[layer].name}</div>
            </div>
            <button
              onMouseDown={(e) => e.preventDefault()} // keep the cursor in the answer box, or the next space would unmute
              onClick={toggleSound}
              className="pointer-events-auto px-btn px-btn-dark px-btn-icon"
              aria-label={prefs.sound ? "Mute sound" : "Unmute sound"}
              aria-pressed={!prefs.sound}
            >
              <PixelIcon {...(prefs.sound ? SPEAKER_ON : SPEAKER_OFF)} size={2} />
            </button>
          </div>
        </header>
      )}

      {/* ---------------------------- Home --------------------------- */}
      {phase === "home" && (
        <Home
          day={day}
          started={started}
          done={!!progress?.done}
          countdown={countdown}
          depth={t.depth}
          sound={prefs.sound}
          onPlay={play}
          onHelp={() => setModal("help")}
          onStats={() => setModal("stats")}
          onSound={toggleSound}
        />
      )}

      {phase === "loading" && <div className="absolute inset-0 grid place-items-center font-pixel text-[10px] text-[#f6e7c8] px-shadow">SNIFFING…</div>}
      {phase === "error" && (
        <div className="absolute inset-0 grid place-items-center p-6">
          <div className="px-panel p-5 text-center max-w-sm">
            <p className="font-body text-[18px] text-[#f6e7c8]">The pig couldn&apos;t find today&apos;s dig site.</p>
            <button className="px-btn mt-4" onClick={() => window.location.reload()}>TRY AGAIN</button>
          </div>
        </div>
      )}

      {/* --------------------------- Question ------------------------ */}
      {playing && progress && questions.length > 0 && (
        <QuestionPanel
          mobile={mobile}
          index={Math.min(current, QUESTIONS_PER_DAY - 1) - (phase === "reveal" || phase === "finale" ? 1 : 0)}
          prompt={questions[Math.min(phase === "reveal" || phase === "finale" ? current - 1 : current, QUESTIONS_PER_DAY - 1)]?.prompt ?? ""}
          answers={progress.answers.map((a) => a.j)}
          input={input}
          setInput={(v) => {
            setInput(v);
            sound.play("type");
          }}
          onSubmit={() => input.trim() && void submit(input.trim())}
          inputRef={inputRef}
          disabled={phase !== "question"}
          hidden={phase === "reveal" || phase === "finale"}
          timeLeft={timeLeft}
          last={phase === "question" ? last?.j ?? null : null}
          lastRaw={last?.raw ?? null}
          error={netError ?? wrongMsg}
        />
      )}

      {flashKey > 0 && <div key={flashKey} className="edge-flash z-40" aria-hidden="true" />}
      {phase === "question" && timeLeft > 0 && timeLeft <= 5 && (
        <div key={`t${Math.ceil(timeLeft)}`} className="edge-flash z-40" aria-hidden="true" />
      )}
      <div className="sr-only" aria-live="assertive">{wrongMsg ?? ""}</div>

      {/* ---------------------------- Reveal ------------------------- */}
      {phase === "reveal" && reveal && <Reveal j={reveal.j} raw={reveal.raw} mobile={mobile} />}
      {phase === "reveal" && canContinue && (
        <div className="absolute inset-x-0 z-30 flex justify-center px-4" style={{ bottom: mobile ? "5dvh" : "7dvh" }}>
          <button autoFocus className="anim-pop px-btn px-btn-lg" onClick={() => continueRef.current?.()}>
            {current >= QUESTIONS_PER_DAY ? "SEE RESULTS" : "DIG DEEPER"} <span aria-hidden="true">▼</span>
          </button>
        </div>
      )}
      <div className="sr-only" aria-live="polite">
        {phase === "reveal" && reveal
          ? reveal.j.tier > 0
            ? `${reveal.j.canon}: ${TIERS[reveal.j.tier].label}. Plus ${reveal.j.meters} metres.`
            : reveal.j.status === "timeout"
              ? "Out of time."
              : "Not a recognised answer."
          : ""}
      </div>

      {/* ---------------------------- Layer toast -------------------- */}
      {toast && playing && (
        <div className="absolute inset-x-0 z-10 flex justify-center pointer-events-none" style={{ top: mobile ? "44%" : "18%" }}>
          <div className="anim-toast font-pixel text-[10px] sm:text-[13px] text-[#f0c95a] px-shadow tracking-widest">
            — {toast.toUpperCase()} —
          </div>
        </div>
      )}

      {/* ---------------------------- Results ------------------------ */}
      {phase === "results" && progress && (
        <Results
          day={day}
          answers={progress.answers.map((a) => a.j)}
          questions={questions}
          countdown={countdown}
          streak={computeStats(day).streak}
          board={board}
          onStats={() => setModal("stats")}
          onHome={() => setPhase("home")}
          mobile={mobile}
        />
      )}

      {modal === "help" && (
        <HelpModal
          onClose={() => {
            setModal(null);
            if (!prefs.seenHelp) setPrefs({ ...prefs, seenHelp: true });
          }}
        />
      )}
      {modal === "stats" && (
        <StatsModal day={day} prefs={prefs} setPrefs={setPrefs} onClose={() => setModal(null)} />
      )}
    </div>
  );
}

function cumulative(js: Judgement[]): number[] {
  const out: number[] = [];
  let d = 0;
  for (const j of js) if (j.meters > 0) out.push((d += j.meters));
  return out;
}

/* ============================== pieces =============================== */

function Home(props: {
  day: number;
  started: boolean;
  done: boolean;
  countdown: string;
  depth: number;
  sound: boolean;
  onPlay: () => void;
  onHelp: () => void;
  onStats: () => void;
  onSound: () => void;
}) {
  const label = props.done ? "RESULTS" : props.started ? "CONTINUE" : "PLAY";
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center">
      <div className="mt-[17dvh] sm:mt-[11dvh] flex flex-col items-center text-center px-4">
        <h1 className="logo font-pixel" aria-label="Truffillion">
          TRUFFILLION
        </h1>
        <p className="font-pixel text-[10px] sm:text-[12px] text-[#fff6dc] px-shadow mt-4 sm:mt-5">Dig deeper.</p>
      </div>

      <div className="absolute inset-x-0 flex flex-col items-center gap-3" style={{ top: "66%" }}>
        <div className="font-pixel text-[9px] sm:text-[10px] text-[#f6e7c8] px-shadow">DAILY DIG #{props.day}</div>
        <button className="px-btn px-btn-lg" onClick={props.onPlay} autoFocus>
          {label}
        </button>
        {props.done && (
          <div className="font-pixel text-[8px] sm:text-[9px] text-[#d9c9a3] px-shadow">NEXT DIG IN {props.countdown}</div>
        )}
      </div>

      <nav className="absolute bottom-4 inset-x-0 flex justify-center gap-2" aria-label="Game menu">
        <button className="px-btn px-btn-dark px-btn-sm" onClick={props.onHelp}>
          HOW TO PLAY
        </button>
        <button className="px-btn px-btn-dark px-btn-sm" onClick={props.onStats}>
          STATS
        </button>
        <Link className="px-btn px-btn-dark px-btn-sm" href="/duel">
          DUEL
        </Link>
        <button className="px-btn px-btn-dark px-btn-icon" onClick={props.onSound} aria-label={props.sound ? "Mute sound" : "Unmute sound"}>
          <PixelIcon {...(props.sound ? SPEAKER_ON : SPEAKER_OFF)} size={2} />
        </button>
      </nav>
    </div>
  );
}

function Pips({ answers, index }: { answers: Judgement[]; index: number }) {
  return (
    <div className="flex gap-[5px]" aria-label={`Question ${index + 1} of ${QUESTIONS_PER_DAY}`}>
      {Array.from({ length: QUESTIONS_PER_DAY }, (_, i) => {
        const j = answers[i];
        const bg = j ? (j.tier > 0 ? TIERS[j.tier].color : "#4a3a34") : i === index ? "#f6e7c8" : "#3a2622";
        return <span key={i} className="pip" style={{ background: bg }} />;
      })}
    </div>
  );
}

function QuestionPanel({ inputRef, ...props }: {
  mobile: boolean;
  index: number;
  prompt: string;
  answers: Judgement[];
  input: string;
  setInput: (v: string) => void;
  onSubmit: () => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  disabled: boolean;
  hidden: boolean;
  timeLeft: number;
  last: Judgement | null;
  lastRaw: string | null;
  error: string | null;
}) {
  const frac = props.timeLeft / SECONDS_PER_QUESTION;
  const segs = 25;
  const lit = Math.ceil(frac * segs);
  const barColor = frac > 0.5 ? "#5fdc5a" : frac > 0.2 ? "#ffd23a" : "#ff4a3a";
  return (
    <div
      className={`absolute inset-x-0 z-20 flex justify-center px-3 transition-opacity duration-200 ${props.hidden ? "opacity-0 pointer-events-none" : "opacity-100"} ${props.mobile ? "top-[68px]" : "bottom-6"}`}
    >
      <form
        className="px-panel w-full max-w-[560px] p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSubmit();
        }}
      >
        <div className="flex items-center justify-between mb-3">
          <span className="font-pixel text-[9px] text-[#d9c9a3]">Q{Math.max(0, props.index) + 1}/{QUESTIONS_PER_DAY}</span>
          <Pips answers={props.answers} index={props.index} />
        </div>
        <label htmlFor="answer" className="block font-body text-[22px] sm:text-[26px] leading-tight text-[#fff6dc] mb-3">
          {props.prompt}
        </label>
        <div className="flex gap-4 pl-[8px]">
          <input
            id="answer"
            ref={inputRef}
            className="px-input flex-1 min-w-0"
            value={props.input}
            onChange={(e) => props.setInput(e.target.value)}
            disabled={props.disabled}
            maxLength={60}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="Type an answer…"
          />
          <button type="submit" className="px-btn" disabled={props.disabled || !props.input.trim()}>
            DIG
          </button>
        </div>
        <div className="mt-3 flex gap-[2px]" role="timer" aria-label={`${Math.ceil(props.timeLeft)} seconds left`}>
          {Array.from({ length: segs }, (_, i) => (
            <span
              key={i}
              className="h-[6px] flex-1"
              style={{ background: i < lit ? barColor : "#3a2622" }}
            />
          ))}
        </div>
        <div className="mt-2 min-h-[14px] font-pixel text-[8px] leading-[14px] text-[#b8a48a] truncate">
          {props.error ? (
            <span className="text-[#f0a080]">{props.error}</span>
          ) : props.last ? (
            props.last.tier > 0 ? (
              <>
                LAST: {props.last.canon} ·{" "}
                <span style={{ color: TIERS[props.last.tier].color }}>{TIERS[props.last.tier].label}</span> +{props.last.meters}m
              </>
            ) : (
              <>LAST: {props.last.status === "timeout" ? "TOO SLOW" : `"${props.lastRaw}" NOT FOUND`}</>
            )
          ) : (
            <>Rarer answers dig deeper.</>
          )}
        </div>
      </form>
    </div>
  );
}

function Reveal({ j, raw, mobile }: { j: Judgement; raw: string | null; mobile: boolean }) {
  const tier = TIERS[j.tier];
  const hit = j.tier > 0;
  const of = j.share >= 0.01 ? `${formatShare(j.share)} OF` : formatShare(j.share);
  const basis = (
    j.basis === "observed"
      ? `FOUND BY ${of} ${j.sample?.toLocaleString("en-US")} DIGGERS`
      : j.basis === "ai-estimated"
        ? `OFF THE MENU · EST. ${of} DIGGERS`
        : j.basis === "estimated"
          ? `EST. ${of} DIGGERS`
          : ""
  ).toUpperCase();
  return (
    <div className="absolute inset-x-0 z-20 flex justify-center px-4 pointer-events-none" style={{ top: mobile ? "16%" : "8%" }}>
      <div className="anim-pop flex flex-col items-center text-center">
        {hit ? (
          <>
            <div
              className={`font-pixel px-shadow-lg ${j.tier >= 4 ? "text-[22px] sm:text-[34px]" : "text-[18px] sm:text-[26px]"} ${j.tier === 5 ? "anim-shimmer" : ""}`}
              style={{ color: tier.color, textShadow: `0 0 ${4 + j.tier * 3}px ${tier.color}, 3px 3px 0 #1a100e` }}
            >
              {tier.label}!
            </div>
            <div className="font-body text-[24px] sm:text-[30px] text-[#fff6dc] px-shadow mt-2">{j.canon}</div>
            <div className="font-pixel text-[8px] sm:text-[9px] text-[#e8dcc4] px-shadow mt-2">{basis}</div>
            <div className="font-pixel text-[14px] sm:text-[18px] px-shadow mt-3" style={{ color: tier.color }}>+{j.meters} m</div>
          </>
        ) : (
          <>
            <div className="font-pixel text-[14px] sm:text-[20px] text-[#e8a08a] px-shadow-lg">
              {j.status === "timeout" ? "TOO SLOW" : "NOT IN THE COOKBOOK"}
            </div>
            {raw && j.status !== "timeout" && (
              <div className="font-body text-[20px] text-[#d9c9a3] px-shadow mt-2 line-through decoration-2">{raw}</div>
            )}
            {j.example && <div className="font-pixel text-[8px] sm:text-[9px] text-[#e8dcc4] px-shadow mt-3">E.G. {j.example.toUpperCase()}</div>}
          </>
        )}
      </div>
    </div>
  );
}
