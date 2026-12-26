-- Truffillion: persistent plays, leaderboards and observed answer frequencies.
-- Run in the Supabase SQL editor, then set SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
-- for the Next.js server (never expose the service key to the browser).

create table if not exists plays (
  day         int  not null,
  player_id   text not null,
  nickname    text,
  depth       int  not null,
  score       int  not null,
  tiers       int[] not null,
  created_at  timestamptz not null default now(),
  primary key (day, player_id)
);
create index if not exists plays_board on plays (day, score desc, depth desc, created_at);

-- One row per (question, canonical answer). "__none__" counts misses so the
-- denominator is "everyone who saw this question".
create table if not exists answer_counts (
  qid   text not null,
  canon text not null,
  n     int  not null default 0,
  primary key (qid, canon)
);

create or replace function bump_answers(items jsonb) returns void
language sql security definer as $$
  insert into answer_counts (qid, canon, n)
  select i->>'qid', i->>'canon', 1 from jsonb_array_elements(items) i
  on conflict (qid, canon) do update set n = answer_counts.n + 1;
$$;

alter table plays enable row level security;
alter table answer_counts enable row level security;
-- No public policies: only the server (service role) reads/writes.

-- Friend duels: one row per duel (the link), one row per player who finished it.
create table if not exists duels (
  id          text primary key,
  seed        bigint not null,
  rounds      int not null default 5,
  seconds     int not null default 30,
  created_at  timestamptz not null default now()
);
create table if not exists duel_plays (
  duel_id     text not null references duels(id) on delete cascade,
  player_id   text not null,
  name        text not null,
  avatar      int  not null default 0,
  answers     jsonb not null,
  created_at  timestamptz not null default now(),
  primary key (duel_id, player_id)
);
alter table duels enable row level security;
alter table duel_plays enable row level security;

-- Correct answers given mid-round, so friends digging at the same time jinx each other live.
-- Rows with round = -1 are the lobby instead: canon is here, ready, host, start or next (see src/server/duelStore.ts).
create table if not exists duel_live (
  duel_id     text not null references duels(id) on delete cascade,
  player_id   text not null,
  name        text not null,
  round       int  not null,
  canon       text not null,
  created_at  timestamptz not null default now(),
  primary key (duel_id, player_id, round, canon)
);
create index if not exists duel_live_round on duel_live (duel_id, round);
alter table duel_live enable row level security;
