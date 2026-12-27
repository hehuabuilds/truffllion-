"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { sound } from "@/game/audio";
import {
  DUEL_DEFAULT_ROUNDS, DUEL_DEFAULT_SECONDS, DUEL_MAX_ANSWERS, DUEL_MAX_PLAYERS, DUEL_ROUND_OPTIONS, DUEL_SECONDS_OPTIONS,
  duelMoment, pickAvatar, type DuelAnswer, type DuelInfo, type DuelLobby, type DuelResult, type DuelScore, type DuelStage,
} from "@/game/duel";
import { Engine, type Sfx } from "@/game/render/engine";
import { loadPrefs, playerId, rememberPrompts, savePrefs, seenPrompts } from "@/game/storage";
import { TIERS, type Tier } from "@/game/tiers";
import { LINK_ICON, PigAvatar } from "./avatars";
import { Modal, PixelIcon, SPEAKER_OFF, SPEAKER_ON, TRUFFLE } from "./pixel";
import { DepthRuler } from "./ruler";

type Phase = "loading" | "intro" | "lobby" | "countdown" | "round" | "between" | "sealing" | "board" | "error";

interface Find {
  raw: string;
  canon: string;
  tier: Tier;
  meters: number; // after splitting with friends who gave it too
  full: number;
  dug: number; // how far the pig went for it; a later jinx lowers `meters` but not this
  shared: string[]; // friends who already gave this word
}

async function call<T>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(
    url,
    body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
  );
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data as T;
}

/** /duel/<id> → id; /duel → null (start a new one). */
function duelIdFromPath(): string | null {
  const m = window.location.pathname.match(/^\/duel\/([^/]+)/);
  return m ? m[1] : null;
}

function linkFor(id: string) {
  return `${window.location.origin}/duel/${id}`;
}

/** This tab's finds so far, so a reload mid-duel doesn't lose them. */
const savedKey = (id: string) => `truffillion:duel:${id}`;
function saveFinds(id: string, startAt: number, found: Find[][]) {
  try {
    sessionStorage.setItem(savedKey(id), JSON.stringify({ startAt, found }));
  } catch {}
}
function loadFinds(id: string, startAt: number, rounds: number): Find[][] | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(savedKey(id)) ?? "null");
    return d?.startAt === startAt && d.found?.length === rounds ? d.found : null;
  } catch {
    return null;
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function DuelGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rulerRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pending = useRef<Promise<void>[]>([]);
  const digChain = useRef<Promise<void>>(Promise.resolve()); // each find digs in turn
  const popKey = useRef(0);
  const clock = useRef({ offset: 0, trip: Infinity }); // server clock minus this browser's
  const readyRef = useRef(false);
  const foundRef = useRef<Find[][]>([]);
  const roundRef = useRef(0);
  const phaseRef = useRef<Phase>("loading");

  const [phase, setPhaseState] = useState<Phase>("loading");
  const [error, setError] = useState("");
  const [mobile, setMobile] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [name, setName] = useState("");
  const [seed, setSeed] = useState(0);
  const [prompts, setPrompts] = useState<string[]>([]);
  const [duelId, setDuelId] = useState<string | null>(null);
  const [joined, setJoined] = useState<DuelInfo["players"]>([]); // players already finished, when joining
  const [me, setMe] = useState(""); // this browser's player id
  const [round, setRound] = useState(0);
  const [found, setFound] = useState<Find[][]>([]);
  const [rounds, setRounds] = useState<number>(DUEL_DEFAULT_ROUNDS);
  const [seconds, setSeconds] = useState<number>(DUEL_DEFAULT_SECONDS);
  const [timeLeft, setTimeLeft] = useState<number>(DUEL_DEFAULT_SECONDS);
  const [shareOpen, setShareOpen] = useState(false);
  const [stage, setStage] = useState<DuelStage>("lobby");
  const [lobby, setLobby] = useState<DuelLobby | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [startAt, setStartAt] = useState<number | null>(null); // server time when round 1 begins
  const [nextIn, setNextIn] = useState(0);
  const [scores, setScores] = useState<{ round: number; list: DuelScore[] } | null>(null);
  const [input, setInput] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState(0);
  const [pop, setPop] = useState<{ key: number; tier: Tier; canon: string; meters: number; jinx: boolean } | null>(null);
  const [depth, setDepth] = useState(0);
  const [result, setResult] = useState<DuelResult | null>(null);
  const [rival, setRival] = useState<string | null>(null); // who is waiting for you in the rematch

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  /* ------------------------------ setup ------------------------------ */

  useEffect(() => {
    const engine = new Engine(canvasRef.current!);
    engineRef.current = engine;
    const ruler = new DepthRuler(rulerRef.current!);
    engine.onView = (cam, k, pigY, mode) => ruler.draw(cam, k, pigY, mode);
    engine.onSfx = (s: Sfx, tier?: number) => sound.play(s, tier);
    engine.onLayer = (L) => sound.setAmbience(L);
    engine.onDepth = (m) => setDepth(Math.round(m)); // HUD follows the dig, not ahead of it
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
    ro.observe(canvasRef.current!.parentElement!);
    return () => {
      ro.disconnect();
      mqMotion.removeEventListener("change", apply);
      mqMobile.removeEventListener("change", apply);
      engine.destroy();
    };
  }, []);

  useEffect(() => {
    const prefs = loadPrefs();
    sound.enabled = prefs.sound;
    const id = duelIdFromPath();
    const done = () => {
      setSoundOn(prefs.sound);
      setName(prefs.nickname);
      setMe(playerId());
    };
    if (!id) {
      // nothing to fetch for a new duel; still settle state after mount
      void Promise.resolve().then(() => {
        done();
        setPhase("intro");
      });
      return;
    }
    call<DuelInfo>(`/api/duel/${id}?player=${playerId()}`)
      .then((d) => {
        done();
        setDuelId(d.id);
        setSeed(d.seed);
        setRounds(d.rounds);
        setSeconds(d.seconds);
        setPrompts(d.prompts);
        setJoined(d.players);
        setStage(d.stage);
        if (d.result) {
          setResult(d.result);
          setRival(d.rematch);
          setPhase("board");
        } else if (d.full) {
          setError(`This duel already has ${DUEL_MAX_PLAYERS} pigs. Start your own!`);
          setPhase("error");
        } else setPhase("intro");
      })
      .catch((e: Error) => {
        setError(e.message);
        setPhase("error");
      });
  }, [setPhase]);

  /* ------------------------------ flow ------------------------------- */

  const startRound = useCallback(
    (r: number) => {
      roundRef.current = r;
      setRound(r);
      setInput("");
      setNote(null);
      setPhase("round");
      window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 30);
    },
    [setPhase],
  );

  const finish = useCallback(async () => {
    setPhase("sealing");
    await Promise.all(pending.current); // words still being judged when time ran out
    const answers = foundRef.current.map((r) => r.map((f) => f.raw));
    try {
      const d = await call<DuelInfo>(`/api/duel/${duelId}`, { playerId: playerId(), name: name.trim(), answers });
      setResult(d.result);
      setRival(d.rematch);
      setJoined(d.players);
      setNote(null);
      engineRef.current?.setMode("end");
      setPhase("board");
    } catch (e) {
      setError((e as Error).message);
      setPhase("error");
    }
  }, [duelId, name, setPhase]);

  const endRound = useCallback(
    (r: number) => {
      roundRef.current = r;
      setRound(r);
      setPhase("between");
      void Promise.all(pending.current).then(() => {
        if (foundRef.current[r]?.length || phaseRef.current !== "between") return;
        digChain.current = digChain.current.then(() => engineRef.current?.miss("timeout"));
      });
    },
    [setPhase],
  );

  /** Everything from the countdown to the board follows one start time, the same for every player. */
  const startClock = useCallback(
    (id: string, at: number, total: number) => {
      const kept = loadFinds(id, at, total)?.map((r) => r.map((f) => ({ ...f, dug: f.meters }))) ?? null;
      foundRef.current = kept ?? Array.from({ length: total }, () => []);
      setFound(foundRef.current);
      setShareOpen(false);
      setNextIn(0);
      setStartAt(at);
      setPhase("countdown");
      const engine = engineRef.current!;
      digChain.current = engine.begin();
      const dug = (kept ?? []).flat().reduce((m, f) => m + f.meters, 0);
      if (dug) digChain.current = digChain.current.then(() => engine.dig(2, dug));
    },
    [setPhase],
  );

  useEffect(() => {
    if (startAt === null) return;
    let done = false;
    let lastBeep = 0;
    const beep = (whole: number, from: number) => {
      if (whole !== lastBeep && whole > 0 && whole <= from) sound.play("tick");
      lastBeep = whole;
    };
    const tick = () => {
      if (done) return;
      const since = Date.now() + clock.current.offset - startAt;
      if (since < 0) {
        const whole = Math.ceil(-since / 1000);
        setNextIn(whole);
        beep(whole, 3);
        return;
      }
      const m = duelMoment(since, rounds, seconds);
      if (m.left > 0) {
        if (phaseRef.current !== "round" || roundRef.current !== m.round) startRound(m.round);
        setTimeLeft(m.left / 1000);
        beep(Math.ceil(m.left / 1000), 5);
      } else if (m.over) {
        done = true;
        void finish();
      } else {
        if (phaseRef.current !== "between" || roundRef.current !== m.round) endRound(m.round);
        setNextIn(Math.ceil(m.nextIn / 1000));
        if (m.round < rounds - 1) beep(Math.ceil(m.nextIn / 1000), 3);
      }
    };
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [startAt, rounds, seconds, startRound, endRound, finish]);

  /* ------------------------------ lobby ------------------------------ */

  /** Says "I'm here" to the lobby and lines this browser's clock up with the server's. */
  const visit = useCallback(
    async (id: string, start = false) => {
      const sent = performance.now();
      const d = await call<DuelLobby>(`/api/duel/${id}/lobby`, { player: playerId(), name: name.trim(), ready: readyRef.current, start });
      // the quickest reply gives the most accurate reading
      const trip = Math.max(0, performance.now() - sent - d.took);
      if (trip < clock.current.trip) clock.current = { trip, offset: d.now + trip / 2 - Date.now() };
      return d;
    },
    [name],
  );

  const enter = useCallback(
    (id: string, d: DuelLobby, total: number) => {
      setStage(d.stage);
      if (d.stage === "live") startClock(id, d.startAt!, total);
      else if (d.stage === "over") setPhase("intro"); // missed it: they can still dig on their own clock
      else {
        setLobby(d);
        setPhase("lobby");
      }
    },
    [setPhase, startClock],
  );

  useEffect(() => {
    if (phase !== "lobby" || !duelId) return;
    let stopped = false;
    let timer = 0;
    const loop = async () => {
      try {
        const d = await visit(duelId);
        if (stopped || phaseRef.current !== "lobby") return;
        setNote(null);
        enter(duelId, d, rounds);
      } catch {
        if (!stopped) setNote("Lost the scent. Reconnecting…");
      }
      if (!stopped) timer = window.setTimeout(loop, 1000);
    };
    timer = window.setTimeout(loop, 300);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [phase, duelId, rounds, visit, enter]);

  const toggleReady = () => {
    sound.play("click");
    readyRef.current = !ready;
    setReady(!ready);
    if (duelId) void visit(duelId).catch(() => {}); // tell the host now, not at the next poll
  };

  const pressStart = async () => {
    if (!duelId || busy) return;
    sound.play("click");
    setBusy(true);
    try {
      const d = await visit(duelId, true);
      if (phaseRef.current === "lobby") enter(duelId, d, rounds);
    } catch (e) {
      setNote((e as Error).message);
    }
    setBusy(false);
  };

  const begin = async () => {
    if (busy) return;
    sound.unlock();
    sound.setEnabled(soundOn);
    sound.play("click");
    const prefs = loadPrefs();
    if (name.trim() !== prefs.nickname) savePrefs({ ...prefs, nickname: name.trim().slice(0, 16) });
    setBusy(true);
    try {
      if (!duelId) {
        // a brand-new duel gets its own link the moment it's created; offer it over the lobby
        const d = await call<DuelInfo>("/api/duel/new", { rounds, seconds, player: playerId(), name: name.trim(), seen: seenPrompts() });
        setSeed(d.seed);
        setRounds(d.rounds);
        setSeconds(d.seconds);
        setPrompts(d.prompts);
        window.history.replaceState(null, "", `/duel/${d.id}`);
        const l = await visit(d.id);
        setDuelId(d.id);
        enter(d.id, l, d.rounds);
        setShareOpen(true);
      } else if (stage === "over") {
        clock.current.offset = 0;
        startClock(duelId, Date.now() + 3000, rounds);
      } else enter(duelId, await visit(duelId), rounds);
    } catch (e) {
      setError((e as Error).message);
      setPhase("error");
    }
    setBusy(false);
  };

  /** The same group and settings with new prompts: back to a lobby, where everyone readies up again. */
  const rematch = async () => {
    if (!duelId || busy) return;
    sound.unlock();
    sound.setEnabled(soundOn);
    sound.play("click");
    setBusy(true);
    setNote(null);
    try {
      const d = await call<DuelInfo>(`/api/duel/${duelId}/rematch`, { player: playerId(), name: name.trim(), seen: seenPrompts() });
      readyRef.current = false;
      clock.current = { offset: 0, trip: Infinity };
      const l = await visit(d.id);
      window.history.replaceState(null, "", `/duel/${d.id}`);
      // clear everything the last duel left behind
      pending.current = [];
      foundRef.current = [];
      roundRef.current = 0;
      digChain.current = Promise.resolve();
      engineRef.current?.restart();
      setReady(false);
      setStartAt(null);
      setFound([]);
      setRound(0);
      setPop(null);
      setScores(null);
      setResult(null);
      setRival(null);
      setJoined(d.players);
      setSeed(d.seed);
      setRounds(d.rounds);
      setSeconds(d.seconds);
      setPrompts(d.prompts);
      setDuelId(d.id);
      enter(d.id, l, d.rounds);
    } catch (e) {
      setNote((e as Error).message); // still on the board: they can try again
    }
    setBusy(false);
  };

  const buzz = useCallback((msg: string) => {
    sound.play("buzz");
    setFlashKey((k) => k + 1);
    setNote(msg);
    const form = inputRef.current?.closest("form");
    if (form) {
      form.classList.remove("anim-shake");
      void form.offsetWidth;
      form.classList.add("anim-shake");
    }
  }, []);

  // live jinxes: a friend digging right now says a word you already have
  useEffect(() => {
    if (phase !== "round" || !duelId) return;
    const r = round;
    const poll = () => {
      if (document.hidden) return;
      call<{ jinxes: { canon: string; by: string[] }[] }>(`/api/duel/${duelId}/live?round=${r}&player=${playerId()}`)
        .then(({ jinxes }) => {
          if (roundRef.current !== r || phaseRef.current !== "round") return;
          let hit: { find: Find; fresh: string[] } | null = null;
          const next = foundRef.current.map((list, i) =>
            i !== r
              ? list
              : list.map((f) => {
                  const j = jinxes.find((x) => x.canon === f.canon.toLowerCase());
                  const fresh = j ? j.by.filter((n) => !f.shared.includes(n)) : [];
                  if (!fresh.length) return f;
                  const shared = [...f.shared, ...fresh];
                  const nf = { ...f, shared, meters: Math.round(f.full / (shared.length + 1)) };
                  hit = { find: nf, fresh };
                  return nf;
                }),
          );
          if (!hit) return;
          const { find, fresh } = hit as { find: Find; fresh: string[] };
          foundRef.current = next;
          setFound(next);
          if (startAt !== null) saveFinds(duelId, startAt, next);
          const who = fresh.length === 1 ? fresh[0] : `${fresh.length} pigs`;
          buzz(`Jinx! ${who} just said ${find.canon} too. Split ${find.full}/${find.shared.length + 1}.`);
          setPop({ key: ++popKey.current, tier: find.tier, canon: find.canon, meters: find.meters, jinx: true });
        })
        .catch(() => {});
    };
    const id = window.setInterval(poll, 1500);
    return () => window.clearInterval(id);
  }, [phase, duelId, round, buzz, startAt]);

  // the server's first reply can take longer than a whole break, so wake it up during round 1
  useEffect(() => {
    if (phase === "round" && round === 0 && duelId) void call(`/api/duel/${duelId}/scores?round=0&player=${playerId()}`).catch(() => {});
  }, [phase, duelId, round]);

  // in the break, everyone's scores; asked again for words still being judged when time ran out
  useEffect(() => {
    if (phase !== "between" || !duelId) return;
    let stopped = false;
    const poll = () => {
      call<{ scores: DuelScore[] }>(`/api/duel/${duelId}/scores?round=${round}&player=${playerId()}`)
        .then((d) => !stopped && setScores({ round, list: d.scores }))
        .catch(() => {});
    };
    poll();
    const id = window.setInterval(poll, 1500);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [phase, duelId, round]);

  const submit = () => {
    const text = input.trim();
    if (!text || phaseRef.current !== "round") return;
    setInput("");
    const r = roundRef.current;
    if ((foundRef.current[r]?.length ?? 0) >= DUEL_MAX_ANSWERS) {
      setNote("Your snout is full! That's the most for one round.");
      return;
    }
    const job = call<{ ok: boolean; canon: string | null; tier: Tier; meters: number; full: number; shared: string[] }>("/api/duel/check", {
      seed,
      round: r,
      text,
      duel: duelId,
      player: playerId(),
      name: name.trim(),
    })
      .then((j) => {
        if (!j.ok || !j.canon) return buzz(`"${text}" isn't in the cookbook.`);
        const list = foundRef.current[r];
        if (list.some((f) => f.canon.toLowerCase() === j.canon!.toLowerCase())) {
          setNote(`Already sniffed out ${j.canon}.`);
          sound.play("wrong");
          return;
        }
        const shared = j.shared ?? [];
        const find: Find = { raw: text, canon: j.canon!, tier: j.tier, meters: j.meters, full: j.full ?? j.meters, dug: j.meters, shared };
        const next = foundRef.current.map((x, i) => (i === r ? [...x, find] : x));
        foundRef.current = next;
        setFound(next);
        if (duelId && startAt !== null) saveFinds(duelId, startAt, next);
        if (shared.length) {
          const who = shared.length === 1 ? shared[0] : `${shared.length} pigs`;
          buzz(`Jinx! ${who} said ${j.canon} too. Split ${find.full}/${shared.length + 1}.`);
        } else setNote(null);
        setPop({ key: ++popKey.current, tier: j.tier, canon: j.canon!, meters: j.meters, jinx: shared.length > 0 });
        const engine = engineRef.current!;
        digChain.current = digChain.current.then(() => engine.dig(j.tier, j.meters));
      })
      .catch(() => setNote("Lost the scent. Try that one again."));
    pending.current.push(job);
  };

  const toggleSound = () => {
    sound.unlock();
    const on = !soundOn;
    setSoundOn(on);
    sound.setEnabled(on);
    savePrefs({ ...loadPrefs(), sound: on });
    if (on) window.setTimeout(() => sound.play("click"), 30);
  };

  // while on the board, pick up friends who finish after you (at once if you dug together) or want a rematch
  const waiting = (result?.players.length ?? 0) < (lobby?.players.length ?? 0);
  useEffect(() => {
    if (phase !== "board" || !duelId) return;
    let stopped = false;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      call<DuelInfo>(`/api/duel/${duelId}?player=${playerId()}`)
        .then((d) => {
          if (stopped) return;
          if (d.result) setResult(d.result);
          setJoined(d.players);
          setRival(d.rematch);
        })
        .catch(() => {});
    }, waiting ? 2000 : 3000);
    return () => {
      stopped = true;
      window.clearInterval(id);
    };
  }, [phase, duelId, waiting]);

  useEffect(() => {
    if (phase === "board" && rival) sound.play("snort");
  }, [phase, rival]);

  /* ------------------------------ view ------------------------------- */

  const roundFinds = found[round] ?? [];
  const roundMeters = roundFinds.reduce((s, f) => s + f.meters, 0);
  const playing = phase === "round" || phase === "between";
  useEffect(() => {
    if (playing) rememberPrompts(prompts);
  }, [playing, prompts]);
  // metres lost to jinxes after the pig had already dug them
  const lost = found.flat().reduce((s, f) => s + f.dug - f.meters, 0);
  // your own score is known at once; friends' arrive a moment later
  const known = scores?.round === round && scores.list.some((s) => s.you) ? scores.list : null;
  const standings: DuelScore[] = known ?? [
    { name: name.trim() || "You", avatar: pickAvatar(me, []), depth: found.flat().reduce((s, f) => s + f.meters, 0), gained: roundMeters, you: true },
  ];

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0e0b14] select-none">
      <div className="absolute inset-0 flex items-start justify-center overflow-hidden" aria-hidden="true">
        <canvas ref={canvasRef} className="pixelated block shrink-0" />
      </div>
      <canvas ref={rulerRef} className="absolute top-0 right-0 z-10 h-full w-[64px] sm:w-[118px] pointer-events-none" aria-hidden="true" />
      {flashKey > 0 && <div key={`f${flashKey}`} className="edge-flash z-40" aria-hidden="true" />}
      {phase === "round" && timeLeft > 0 && timeLeft <= 5 && (
        <div key={`t${Math.ceil(timeLeft)}`} className="edge-flash z-40" aria-hidden="true" />
      )}
      <div className="sr-only" aria-live="assertive">{note ?? ""}</div>

      {/* HUD */}
      <header className="absolute top-0 inset-x-0 z-20 flex items-start justify-between p-3 sm:p-4 pointer-events-none">
        <Link href="/" className="pointer-events-auto flex items-center gap-2">
          <PixelIcon {...TRUFFLE} size={mobile ? 2 : 3} />
          <div>
            <div className="font-pixel text-[11px] sm:text-[13px] text-[#f6e7c8] px-shadow tracking-wide">TRUFFILLION</div>
            <div className="font-pixel text-[8px] sm:text-[9px] text-[#d9c9a3] px-shadow mt-1">FRIEND DUEL</div>
          </div>
        </Link>
        <div className="flex items-start gap-3">
          {playing && (
            <div className="text-right">
              <div className="font-pixel text-[15px] sm:text-[20px] text-[#f6e7c8] px-shadow tabular-nums">
                {Math.max(0, depth - lost).toLocaleString("en-US")}
                <span className="text-[10px] sm:text-[12px] ml-1">m</span>
              </div>
              <div className="font-pixel text-[7px] sm:text-[8px] text-[#d9c9a3] px-shadow mt-1">
                ROUND {round + 1}/{rounds}
              </div>
            </div>
          )}
          <button
            onMouseDown={(e) => e.preventDefault()} // keep the cursor in the answer box, or the next space would unmute
            onClick={toggleSound}
            className="pointer-events-auto px-btn px-btn-dark px-btn-icon"
            aria-label={soundOn ? "Mute sound" : "Unmute sound"}
            aria-pressed={!soundOn}
          >
            <PixelIcon {...(soundOn ? SPEAKER_ON : SPEAKER_OFF)} size={2} />
          </button>
        </div>
      </header>

      {phase === "loading" && (
        <div className="absolute inset-0 z-20 grid place-items-center font-pixel text-[10px] text-[#f6e7c8] px-shadow">SNIFFING…</div>
      )}

      {phase === "error" && (
        <Centered>
          <p className="font-body text-[18px] text-[#f6e7c8]">{error || "Something went wrong."}</p>
          <div className="mt-4 flex justify-center gap-2">
            {/* a full load: the address may already be /duel, where a Link would do nothing */}
            {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
            <button className="px-btn" onClick={() => window.location.assign("/duel")}>
              NEW DUEL
            </button>
            <Link className="px-btn px-btn-dark" href="/">
              MENU
            </Link>
          </div>
        </Centered>
      )}

      {phase === "intro" && (
        <Centered>
          <div className="font-pixel text-[13px] sm:text-[16px] text-[#f0c95a]">
            {joined.length === 1
              ? `${joined[0].name.toUpperCase()} CHALLENGES YOU`
              : joined.length > 1
                ? `${joined.length} PIGS HAVE DUG HERE`
                : duelId
                  ? stage === "live"
                    ? "THIS DUEL IS ON NOW"
                    : stage === "over"
                      ? "THIS DUEL HAS FINISHED"
                      : "JOIN THE DUEL"
                  : "DUEL YOUR FRIENDS"}
          </div>
          {(
            <Truffles
              pigs={[
                ...joined.map((p, i) => ({ key: i, name: p.name, avatar: p.avatar })),
                { key: -1, name: name.trim() || "You", avatar: pickAvatar(me, joined.map((p) => p.avatar)) },
              ]}
              you={-1}
            />
          )}
          <ul className="mt-4 flex flex-col gap-2 text-left font-body text-[17px] sm:text-[19px] text-[#f6e7c8]">
            <li>
              ▸ {rounds} prompts, {seconds} seconds each.
            </li>
            <li>▸ Name as many answers as you can. Rarer ones dig deeper.</li>
            <li>▸ An answer found by several pigs is split between them.</li>
            <li>
              {joined.length
                ? "▸ Their answers stay hidden until you finish."
                : stage === "live"
                  ? "▸ Jump in at the current round."
                  : stage === "over"
                    ? "▸ You can still dig the same prompts now."
                    : `▸ Everyone digs at the same time. Up to ${DUEL_MAX_PLAYERS} pigs.`}
            </li>
          </ul>
          {!duelId && (
            <div className="mt-5 flex flex-col gap-3 text-left">
              <Choice label="ROUNDS" options={DUEL_ROUND_OPTIONS} value={rounds} onChange={setRounds} format={(n) => String(n)} />
              <Choice label="ROUND TIME" options={DUEL_SECONDS_OPTIONS} value={seconds} onChange={setSeconds} format={(n) => `${n}s`} />
            </div>
          )}
          <form
            className="mt-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void begin();
            }}
          >
            <input
              className="px-input flex-1 min-w-0"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={16}
              placeholder="Your pig's name"
              aria-label="Your name"
              autoComplete="off"
            />
            <button type="submit" className="px-btn" autoFocus disabled={busy}>
              {!duelId ? "CREATE" : stage === "over" ? "DIG" : "JOIN"}
            </button>
          </form>
        </Centered>
      )}

      {phase === "lobby" && lobby && (
        <Lobby
          lobby={lobby}
          ready={ready}
          busy={busy}
          note={note}
          rounds={rounds}
          seconds={seconds}
          onReady={toggleReady}
          onStart={() => void pressStart()}
          onInvite={() => setShareOpen(true)}
        />
      )}

      {phase === "countdown" && nextIn > 0 && (
        <div className="absolute inset-x-0 top-[24%] z-30 flex flex-col items-center gap-4 pointer-events-none" role="timer">
          <div className="font-pixel text-[12px] sm:text-[15px] text-[#fff6dc] px-shadow-lg">GET READY</div>
          <div key={nextIn} className="anim-pop font-pixel text-[48px] sm:text-[72px] text-[#f0c95a] px-shadow-lg tabular-nums">{nextIn}</div>
        </div>
      )}

      {playing && prompts.length > 0 && (
        <div className={`absolute inset-x-0 z-20 flex justify-center px-3 ${mobile ? "top-[68px]" : "bottom-6"}`}>
          <form
            className={`px-panel w-full max-w-[560px] p-4 sm:p-5 transition-opacity duration-200 ${phase === "round" ? "opacity-100" : "opacity-0 pointer-events-none"}`}
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <span className="font-pixel text-[9px] text-[#d9c9a3]">
                ROUND {round + 1}/{rounds}
              </span>
              <span className="font-pixel text-[9px] text-[#d9c9a3]">
                {roundFinds.length} FOUND · +{roundMeters}m
              </span>
            </div>
            <label htmlFor="duel-answer" className="block font-body text-[22px] sm:text-[26px] leading-tight text-[#fff6dc] mb-3">
              {prompts[round]}
            </label>
            <div className="flex gap-4 pl-[8px]">
              <input
                id="duel-answer"
                ref={inputRef}
                className="px-input flex-1 min-w-0"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  sound.play("type");
                }}
                disabled={phase !== "round"}
                maxLength={60}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                placeholder="Keep them coming…"
              />
              <button type="submit" className="px-btn" disabled={phase !== "round" || !input.trim()}>
                DIG
              </button>
            </div>
            <TimerBar timeLeft={timeLeft} total={seconds} />
            <div className="mt-2 min-h-[14px] font-pixel text-[8px] leading-[14px] text-[#f0a080] truncate">{note ?? ""}</div>
            {roundFinds.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-[6px]" aria-label="Answers found this round">
                {roundFinds.map((f) => (
                  <li
                    key={f.canon}
                    className="anim-pop bg-[#1e1311] px-2 py-1 font-body text-[15px]"
                    style={{ color: f.shared.length ? "#8a7d72" : TIERS[f.tier].color }}
                    title={f.shared.length ? `Also said by ${f.shared.join(", ")}` : undefined}
                  >
                    <span className={f.shared.length ? "line-through decoration-[#ff4a3a] decoration-2" : ""}>{f.canon}</span>{" "}
                    <span className="font-pixel text-[7px]">+{f.meters}</span>
                  </li>
                ))}
              </ul>
            )}
          </form>
        </div>
      )}

      {pop && phase === "round" && (
        <div
          key={`p${pop.key}`}
          className="absolute inset-x-0 z-30 flex justify-center px-4 pointer-events-none"
          style={mobile ? { bottom: "10dvh" } : { top: "8%" }}
          aria-live="polite"
        >
          <div className="anim-toast flex flex-col items-center text-center">
            <div
              className={`font-pixel px-shadow-lg ${pop.tier >= 4 ? "text-[20px] sm:text-[30px]" : "text-[16px] sm:text-[24px]"} ${pop.tier === 5 ? "anim-shimmer" : ""}`}
              style={(() => {
                const c = pop.jinx ? "#ff4a3a" : TIERS[pop.tier].color;
                return { color: c, textShadow: `0 0 ${4 + pop.tier * 3}px ${c}, 3px 3px 0 #1a100e` };
              })()}
            >
              {pop.jinx ? "JINX!" : `${TIERS[pop.tier].label}!`}
            </div>
            <div className={`font-body text-[22px] sm:text-[26px] text-[#fff6dc] px-shadow mt-1 ${pop.jinx ? "line-through decoration-[#ff4a3a] decoration-2" : ""}`}>
              {pop.canon}
            </div>
            <div className="font-pixel text-[12px] sm:text-[15px] px-shadow mt-2" style={{ color: TIERS[pop.tier].color }}>
              +{pop.meters} m
            </div>
          </div>
        </div>
      )}

      {phase === "between" && (
        <div className={`absolute inset-x-0 z-30 flex justify-center px-3 ${mobile ? "top-[68px]" : "bottom-6"}`}>
          <section className="px-panel anim-pop w-full max-w-[560px] max-h-[46dvh] overflow-y-auto p-4 sm:p-5" aria-label={`Scores after round ${round + 1}`}>
            <div className="flex items-center justify-between gap-3 font-pixel text-[9px] sm:text-[11px]">
              <span className="text-[#fff6dc]">
                AFTER ROUND {round + 1}/{rounds}
              </span>
              <span className="text-[#f0c95a] tabular-nums" role="timer">
                {round + 1 < rounds ? `NEXT ROUND IN ${nextIn}` : "THAT'S THE LAST ROUND!"}
              </span>
            </div>
            <Truffles
              pigs={standings.map((p, i) => ({
                key: i,
                name: p.name,
                avatar: p.avatar,
                depth: p.depth,
                rank: known ? 1 + standings.filter((o) => o.depth > p.depth).length : undefined,
                status: `+${p.gained.toLocaleString("en-US")}m`,
                good: p.gained > 0,
              }))}
              you={standings.findIndex((p) => p.you)}
            />
          </section>
        </div>
      )}

      {phase === "sealing" && (
        <div className="absolute inset-0 z-20 grid place-items-center font-pixel text-[10px] text-[#f6e7c8] px-shadow">TALLYING TRUFFLES…</div>
      )}

      {phase === "board" && result && (
        <DuelBoard
          result={result}
          mobile={mobile}
          rival={rival}
          busy={busy}
          note={note}
          onRematch={() => void rematch()}
          onInvite={() => setShareOpen(true)}
        />
      )}

      {shareOpen && duelId && (
        <ShareModal
          link={linkFor(duelId)}
          mobile={mobile}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}

/* ============================== pieces =============================== */

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
      <div className="px-panel anim-pop w-full max-w-[480px] p-5 text-center">{children}</div>
    </div>
  );
}

function SidePanel({ children }: { children: React.ReactNode; mobile: boolean }) {
  return (
    <div className="absolute z-20 inset-x-3 bottom-3 flex justify-center lg:inset-x-auto lg:right-[5vw] lg:bottom-auto lg:top-1/2 lg:-translate-y-1/2">
      <section className="px-panel anim-pop w-full max-w-[500px] lg:w-[460px] max-h-[70dvh] lg:max-h-[86dvh] overflow-y-auto p-4 sm:p-5">
        {children}
      </section>
    </div>
  );
}

function TimerBar({ timeLeft, total }: { timeLeft: number; total: number }) {
  const frac = timeLeft / total;
  const segs = 25;
  const lit = Math.ceil(frac * segs);
  const color = frac > 0.5 ? "#5fdc5a" : frac > 0.2 ? "#ffd23a" : "#ff4a3a";
  return (
    <div className="mt-3 flex gap-[2px]" role="timer" aria-label={`${Math.ceil(timeLeft)} seconds left`}>
      {Array.from({ length: segs }, (_, i) => (
        <span
          key={i}
          className="h-[6px] flex-1"
          style={{ background: i < lit ? color : "#3a2622" }}
        />
      ))}
    </div>
  );
}

/** Segmented picker for a duel setting. */
function Choice<T extends number>(props: {
  label: string;
  options: readonly T[];
  value: number;
  onChange: (v: T) => void;
  format: (v: T) => string;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-pixel text-[8px] sm:text-[9px] text-[#d9c9a3]">{props.label}</span>
      <div className="flex gap-[6px]" role="group" aria-label={props.label}>
        {props.options.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={props.value === o}
            className={`px-btn px-btn-sm min-w-[46px] ${props.value === o ? "" : "px-btn-dark"}`}
            onClick={() => {
              sound.play("click");
              props.onChange(o);
            }}
          >
            {props.format(o)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The players, as pig avatars side by side. */
function Truffles(props: { pigs: { key: number; name: string; avatar: number; depth?: number; rank?: number; status?: string; good?: boolean }[]; you: number | null }) {
  return (
    <section className="mt-4 text-left" aria-label="Truffles">
      <h3 className="font-pixel text-[8px] sm:text-[9px] text-[#d9c9a3] mb-2">TRUFFLES</h3>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-2">
        {props.pigs.map((p) => {
          const me = p.key === props.you;
          return (
            <li
              key={p.key}
              className="relative flex flex-col items-center bg-[#1e1311] px-1 pt-3 pb-2"
              style={{ outline: me ? "3px solid #f0c95a" : "none", outlineOffset: -3 }}
            >
              {p.rank !== undefined && <span className="absolute left-[6px] top-[5px] font-pixel text-[7px] text-[#b8a48a]">#{p.rank}</span>}
              {me && <span className="absolute right-[6px] top-[5px] font-pixel text-[7px] text-[#f0c95a]">YOU</span>}
              <PigAvatar index={p.avatar} size={4} />
              <span className="mt-2 max-w-full truncate font-body text-[16px] text-[#fff6dc]">{p.name}</span>
              {p.status && (
                <span className="mt-1 font-pixel text-[7px]" style={{ color: p.good ? "#5fdc5a" : "#b8a48a" }}>
                  {p.status}
                </span>
              )}
              {p.depth !== undefined && (
                <span className="font-pixel text-[9px] text-[#fff6dc] tabular-nums mt-1">{p.depth.toLocaleString("en-US")}m</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Everyone waiting to dig. Friends say they're ready; then the host starts it for all of them at once. */
function Lobby(props: {
  lobby: DuelLobby;
  ready: boolean;
  busy: boolean;
  note: string | null;
  rounds: number;
  seconds: number;
  onReady: () => void;
  onStart: () => void;
  onInvite: () => void;
}) {
  const { players, canStart } = props.lobby;
  const host = players.find((p) => p.host);
  const isHost = Boolean(host?.you);
  const unready = players.filter((p) => !p.host && !p.ready);
  const waitingFor = unready.length === 1 ? unready[0].name : `${unready.length} pigs`;
  const hint = isHost
    ? players.length < 2
      ? "Waiting for a friend to join…"
      : canStart
        ? "Everyone's ready!"
        : `Waiting for ${waitingFor} to be ready…`
    : !props.ready
      ? "Click ready when you're set."
      : host?.away
        ? `Waiting for ${host.name} to come back…`
        : unready.some((p) => !p.you)
          ? "Waiting for everyone to be ready…"
          : `Waiting for ${host?.name ?? "the host"} to start…`;
  return (
    <Centered>
      <div className="font-pixel text-[13px] sm:text-[16px] text-[#f0c95a]">THE LOBBY</div>
      <div className="mt-2 font-pixel text-[8px] text-[#d9c9a3]">
        {props.rounds} ROUNDS · {props.seconds}S EACH
      </div>
      <Truffles
        pigs={players.map((p, i) => {
          const ready = p.you && !p.host ? props.ready : p.ready;
          return {
            key: i,
            name: p.name,
            avatar: p.avatar,
            status: p.away ? "AWAY" : p.host ? "HOST" : ready ? "READY" : "NOT READY",
            good: !p.host && ready,
          };
        })}
        you={players.findIndex((p) => p.you)}
      />
      <p className="mt-4 font-body text-[18px] text-[#f6e7c8]" aria-live="polite">
        {props.note ?? hint}
      </p>
      <div className="mt-4 flex gap-2">
        <button className="px-btn px-btn-dark" onClick={props.onInvite}>
          INVITE
        </button>
        {isHost ? (
          <button className="px-btn flex-1" onClick={props.onStart} disabled={!canStart || props.busy}>
            START
          </button>
        ) : (
          <button className={`px-btn flex-1 ${props.ready ? "px-btn-dark" : ""}`} onClick={props.onReady} aria-pressed={props.ready}>
            {props.ready ? "UNREADY" : "READY"}
          </button>
        )}
      </div>
    </Centered>
  );
}

/** One player's finds for a round, as a column on the board. */
function Answers(props: { title: string; mine?: boolean; answers: DuelAnswer[] }) {
  const total = props.answers.reduce((s, a) => s + a.each, 0);
  return (
    <section className="min-w-0 bg-[#1e1311] px-2 py-2">
      <h4 className="flex items-baseline justify-between gap-2 font-pixel text-[8px]" style={{ color: props.mine ? "#f0c95a" : "#d9c9a3" }}>
        <span className="truncate">{props.title}</span>
        <span className="shrink-0 tabular-nums">{total > 0 ? `+${total.toLocaleString("en-US")}` : ""}</span>
      </h4>
      {props.answers.length === 0 ? (
        <div className="mt-2 font-pixel text-[7px] text-[#8a7d72]">NOTHING FOUND</div>
      ) : (
        <ul className="mt-1 flex flex-col gap-[3px]">
          {props.answers.map((a) => (
            <li key={a.canon} className="flex items-baseline justify-between gap-2 font-body text-[14px] leading-tight">
              <span
                className={`min-w-0 break-words ${a.by.length > 1 ? "line-through decoration-[#ff4a3a] decoration-2" : ""}`}
                style={{ color: a.by.length > 1 ? "#8a7d72" : TIERS[a.tier].color }}
              >
                {a.canon}
              </span>
              <span className="shrink-0 font-pixel text-[7px] text-[#b8a48a]">+{a.each}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Pop-up with the duel link in a box and a copy button. */
function ShareModal(props: { link: string; mobile: boolean; onClose: () => void }) {
  const [status, setStatus] = useState<string | null>(null);
  const copy = async () => {
    sound.play("click");
    setStatus((await copyText(props.link)) ? "LINK COPIED!" : "COPY FAILED. SELECT THE LINK AND COPY IT.");
  };
  return (
    <Modal title="INVITE YOUR FRIENDS" onClose={props.onClose}>
      <p className="font-body text-[18px] text-[#f6e7c8] leading-snug">
        Share this link with your friends. Up to {DUEL_MAX_PLAYERS} pigs can dig together. You can start once everyone who joins
        is ready.
      </p>
      <div className="mt-4 flex gap-2">
        <input
          className="px-input flex-1 min-w-0 text-[14px]"
          readOnly
          value={props.link}
          aria-label="Duel link"
          onFocus={(e) => e.currentTarget.select()}
        />
        <button className="px-btn px-btn-icon" onClick={() => void copy()} aria-label="Copy link" title="Copy link">
          <PixelIcon {...LINK_ICON} size={2} />
        </button>
      </div>
      <div className="mt-2 min-h-[14px] font-pixel text-[8px] text-[#8fcf5f]" aria-live="polite">
        {status ?? ""}
      </div>
      <div className="mt-3 flex gap-2">
        {props.mobile && typeof navigator !== "undefined" && "share" in navigator && (
          <button
            className="px-btn px-btn-dark"
            onClick={() => void navigator.share({ text: "Dig against me in Truffillion!", url: props.link }).catch(() => {})}
          >
            SHARE…
          </button>
        )}
        <button className="px-btn flex-1" onClick={props.onClose}>
          DONE
        </button>
      </div>
    </Modal>
  );
}

function DuelBoard(props: {
  result: DuelResult;
  mobile: boolean;
  rival: string | null;
  busy: boolean;
  note: string | null;
  onRematch: () => void;
  onInvite: () => void;
}) {
  const { players, rounds, you } = props.result;
  const order = players.map((p, i) => ({ ...p, i })).sort((a, b) => b.depth - a.depth);
  const lead = order[0];
  const tie = order.length > 1 && order[1].depth === lead.depth;
  const alone = players.length === 1;
  // your answers on the left, one friend's on the right: the deepest, unless you pick another
  const left = you ?? lead.i;
  const friends = order.filter((p) => p.i !== left);
  const [picked, setPicked] = useState<number | null>(null);
  const friend = friends.find((f) => f.i === picked) ?? friends[0];
  const title = alone ? "WAITING FOR FRIENDS…" : tie ? "DEAD HEAT AT THE TOP!" : lead.i === you ? "YOU DUG DEEPEST!" : `${lead.name.toUpperCase()} DUG DEEPEST!`;

  return (
    <SidePanel mobile={props.mobile}>
      <div className="flex items-center justify-between">
        <span className="font-pixel text-[9px] text-[#d9c9a3]">FRIEND DUEL</span>
        <span className="font-pixel text-[9px] text-[#d9c9a3]">
          {players.length}/{DUEL_MAX_PLAYERS} PIGS
        </span>
      </div>
      <div className="mt-3 font-pixel text-[13px] sm:text-[16px] text-[#f0c95a]">{title}</div>
      {alone && (
        <p className="mt-2 font-body text-[17px] text-[#f6e7c8] leading-snug">
          Share the link. Friends play the same prompts and appear here as they finish, splitting any answers you share.
        </p>
      )}

      <Truffles pigs={order.map((p, rank) => ({ key: p.i, name: p.name, avatar: p.avatar, depth: p.depth, rank: rank + 1 }))} you={you} />

      <div className="mt-4 flex flex-col gap-2">
        <div className="font-pixel text-[8px] sm:text-[9px] leading-[14px] text-[#f0c95a] empty:hidden" aria-live="polite">
          {props.note ?? (props.rival ? `${props.rival.toUpperCase()} WANTS A REMATCH!` : "")}
        </div>
        <button className="px-btn w-full" onClick={props.onRematch} disabled={props.busy}>
          {props.rival ? "JOIN REMATCH" : "REMATCH"}
        </button>
        <div className="flex gap-2">
          <button className="px-btn px-btn-dark flex-1" onClick={props.onInvite}>
            INVITE
          </button>
          <Link className="px-btn px-btn-dark flex-1 text-center" href="/">
            MENU
          </Link>
        </div>
      </div>

      {friends.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-[6px]" role="group" aria-label="Compare with">
          <span className="font-pixel text-[8px] text-[#d9c9a3] mr-1">COMPARE WITH</span>
          {friends.map((f) => (
            <button
              key={f.i}
              type="button"
              aria-pressed={f.i === friend?.i}
              className={`px-btn px-btn-sm ${f.i === friend?.i ? "" : "px-btn-dark"}`}
              onClick={() => {
                sound.play("click");
                setPicked(f.i);
              }}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}

      <ol className="mt-4 flex flex-col gap-3">
        {rounds.map((r, ri) => (
          <li key={ri} className="border-t-4 border-[#1a100e] pt-2">
            <div className="font-body text-[16px] text-[#f6e7c8]">{r.prompt}</div>
            <div className={`mt-2 grid gap-3 ${friend ? "grid-cols-2" : ""}`}>
              <Answers title="YOU" mine answers={r.answers.filter((a) => a.by.includes(left))} />
              {friend && <Answers title={friend.name.toUpperCase()} answers={r.answers.filter((a) => a.by.includes(friend.i))} />}
            </div>
          </li>
        ))}
      </ol>
    </SidePanel>
  );
}
