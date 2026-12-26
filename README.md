# Truffillion — *Dig deeper.*

A daily food-trivia dig. Seven open-ended culinary questions a day, 25 seconds each.
The rarer your correct answer, the deeper the pig digs, through seven connected
underground layers down to the Legendary Truffle.

```bash
npm install
npm run dev          # http://localhost:3000   (?day=N previews any day outside production)
npm run build && npm start
```

No account, database or API key is needed to play. Progress, streaks and stats live in `localStorage`.

## How it fits together

| Area | Where |
| --- | --- |
| Question bank: 96 questions, about 16,200 curated answers with aliases and tiers | `src/game/bank/*.ts` (server-only) |
| Matching: accents, plurals, transliteration skeletons, typo tolerance (a correctly spelled food is never treated as a typo of a different one) | `src/game/match.ts` |
| Daily selection: deterministic, rolls over at 00:00 UTC, least-recently-used rotation | `src/game/daily.ts`, `src/game/calendar.ts` |
| Rarity: curated estimate, then smoothed observed frequency | `src/game/rarity.ts` |
| Judge: bank, then observed stats, then optional AI fallback | `src/server/judge.ts` |
| API | `/api/daily`, `/api/answer`, `/api/submit` (re-judges every answer server-side), `/api/leaderboard` |
| Renderer: canvas, nearest-neighbour, procedural 64px chunks, parallax | `src/game/render/*` |
| Pig sprite: composed from parts, auto-outlined, cached per pose | `src/game/render/pig.ts` |
| Sound: synthesised WebAudio, nothing plays before the first interaction | `src/game/audio.ts` |
| Friend duels: one link per duel (`/duel/<code>`), up to 20 players, the same prompts, many answers each; an answer found by k players gives each 1/k of its metres. Friends ready up in a lobby, then every countdown, round and break follows one server start time (`duelMoment` in `src/game/duel.ts`). Everyone's score shows in the break after each round. REMATCH on the results board gives everyone who clicks it the same new duel, with new prompts and a fresh lobby | `src/server/duel.ts`, `src/server/lobby.ts`, `src/server/duelStore.ts`, `/api/duel/*`, `/duel` |
| UI | `src/components/*` |

The answer bank never ships to the browser. Every guess is judged by the server.

### Adding questions

Use `defineQuestion(id, prompt, example, answers, generic?)`. Each answer line is
`<tier> Name/alias; Name/alias`, with tier 1 = common through 5 = exceptional. `generic` lists
words players may add or leave out, such as `["soup"]`.

Past digs and existing duels depend on the order of `BANK`, so only add questions at the very end
(the bottom of `asia.ts`, or a new file listed last in `bank/index.ts`). Then add an entry to
`EPOCHS` in `src/game/daily.ts` with the new size and the first day that should use it, and run:

```bash
npx tsx scripts/check-bank.ts          # duplicate ids, unreachable answers, repeat gap
npx tsx scripts/check-bank.ts --near   # also lists similarly spelled answers
```

Only add answers you are sure are real. Anything unlisted falls through to the AI judge
(if configured) or counts as a miss.

## Optional services

Copy `.env.example` to `.env.local`.

**Supabase** (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). Run `supabase/schema.sql` first. This enables:
- friend duels in production. Without Supabase, duels only work in local development, where they are
  kept in memory and vanish when the server restarts;
- persistent plays and daily leaderboards (one per player per day, scored server-side);
- observed rarity. Once a question has 200 or more plays, its rarity blends the real answer frequency
  with the curated prior (60 pseudo-plays of smoothing). The reveal then says "FOUND BY … DIGGERS"
  instead of "EST. …".

**AI fallback** (`ANTHROPIC_API_KEY`, optional `TRUFFILLION_AI_MODEL`, default `claude-opus-5-5`).
The fallback is only called for submissions the curated bank doesn't recognise. Results are cached
in memory, requests are rate-limited per IP, and AI-verified answers are capped at **Rare**, so an
unverified answer can never earn the top tiers.
