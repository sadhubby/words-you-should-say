# Love Ping architecture

Status: In progress
Last updated: 2026-12-02

## Overview

One Cloudflare Worker with a 5-minute cron and one KV namespace. Each tick works out the local date, loads or creates that day's random plan, and sends at most one Telegram message. No server, no database, no public endpoint.

## Technical specs

### KV plan record (contract between ticks)

Key `plan:<YYYY-MM-DD>` (local date in `TIMEZONE`), TTL 48 h, JSON value:

```ts
type Plan = {
  times: number[]; // sorted minutes-of-day for today's pings
  sent: number;    // how many of `times` are done; times[sent..] are pending
  lastMsg: number; // index into MESSAGES of the last line sent, -1 if none
};
```

`sent` is an index, not a count of messages: one catch-up message can advance it by more than 1. If you change this shape, existing keys stay valid for at most 48 h, so a migration is optional but `tick` must tolerate the old shape for that period.

### Tick sequence

1. Load plan. If missing, generate it and mark times `<= now` as sent; write it.
2. `due` = pending times `<= now`. If 0, stop (no KV write).
3. Send one Telegram message, **then** write `sent += due`.

### Scheduler algorithm

Pick `count`; slack `S = (end - start) - (count-1)*gap`; draw `count` offsets in `[0, S)`, sort, add `i*gap` to the i-th. Every draw is valid, so there's no retry loop. `count` decreases only while `S < 1`.

### Free-tier budget

| Resource | Usage/day | Free limit |
|---|---|---|
| Cron invocations | 288 | 100k requests |
| KV reads | ~288 | 100k |
| KV writes | ~6 | 1,000 |

Hitting a limit makes the Worker error until the next day. It never bills.

## Decisions

- **Send, then record**: a failed send leaves KV untouched so the next tick retries. Accepted cost: a rare duplicate if the cron double-fires or the KV write fails after a successful send. A duplicate is better than a missed ping.
- **Constructive scheduler over rejection sampling**: the original plan retried random draws up to 200×. At 5 pings with a 90-min gap in 750 min, each try succeeds ~4% of the time, and it could fall below `MIN_PINGS`. The constructive method can't fail.
- **`TIMEZONE`, not `TZ`**: avoids confusion with the POSIX `TZ` env var under `nodejs_compat`.
- **`workers_dev = false`, no `fetch` handler**: cron-only, so no public URL to probe.
- **Hand-written `Env` (`src/env.ts`)** instead of `wrangler types`: deterministic, and covers the secrets too.
- **Plain vitest, not `@cloudflare/vitest-pool-workers`**: `tick` takes `env`, `now`, and `rng` as parameters, so a fake in-memory KV and a stubbed `fetch` are enough.
- **Polling cron (every 5 min) over exact-time scheduling**: Workers Free has no per-event timers. 5-minute granularity is fine for a "random-feeling" reminder.
