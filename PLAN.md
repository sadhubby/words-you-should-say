# Love Ping: Random "I Love You" Reminders

## 1. Goal
A tiny, always-on service that sends a reminder to my **iPhone** a few times a day at **random times**, each with a suggested sweet or flirty line to send my partner. It costs **$0 and needs no card**. No streaks, no stats, no extras: just the randomizer.

## 2. Stack
| Piece | Choice | Why |
|---|---|---|
| Notifications | **Telegram bot** | Free, reliable push on iPhone, simple HTTP API |
| Runtime | **Cloudflare Worker** (Free plan) | Always on, built-in cron, no server, no laptop needed |
| Storage | **Cloudflare KV** | Holds today's random schedule |
| Language | **TypeScript** | Native to Workers, zero runtime dependencies |
| Tests | **vitest** | Unit-test the randomizer |

### Cost check ($0, no card)
- Telegram Bot API: free.
- Cloudflare Workers Free plan: email signup only, and no payment method is needed for Workers, cron triggers, or KV. Use the free `*.workers.dev` subdomain. Don't enable Workers Paid, R2, or other paid add-ons.
- Usage vs. free limits:

| Resource | Our usage | Free limit |
|---|---|---|
| Cron runs | 288/day | 100k requests/day |
| KV reads | ~288/day | 100k/day |
| KV writes | ~6/day | 1,000/day |

- If a limit were ever hit, the Worker just errors until the next day. It never bills you.

## 3. How it works
- **One cron trigger, every 5 minutes.** Each run:
  1. Work out today's local date and the current minute of the day (using your timezone).
  2. Load `plan:<date>` from KV. If it's missing, **generate today's random times**, save them, and mark any times already in the past as done.
  3. If any unsent time is now ≤ the current minute, **send one Telegram message** with a random line, then record it as sent.
- KV is written only when a plan is created or a ping is sent.
- If sending fails, nothing is recorded, so the next tick (5 min later) retries automatically.

### Randomizer
- Pick `count` = a random number between `MIN_PINGS` and `MAX_PINGS` (default 3–5).
- Pick `count` random minutes between `WINDOW_START` and `WINDOW_END` (default 09:00–21:30), and sort them.
- Enforce gaps ≥ `MIN_GAP_MIN` (default 90) by construction: reserve `(count-1)*gap`, draw `count` sorted offsets in the remaining slack, and add `i*gap` to the i-th. No retries. Count drops only if the window physically can't fit it.

### Example notification
> 💌 Love ping! Text her: "Just thinking about you 😘"

## 4. Project layout
```
(repo root)
├── wrangler.toml
├── package.json
├── .dev.vars               # local secrets only (gitignored)
├── src/
│   ├── index.ts            # scheduled() → tick()
│   ├── env.ts              # Env interface (hand-written)
│   ├── tick.ts             # load/create plan, send due ping
│   ├── scheduler.ts        # generateDailyTimes(): pure randomizer
│   ├── time.ts             # local date + minute-of-day via Intl
│   ├── telegram.ts         # sendMessage()
│   └── messages.ts         # ~40 starter lines
└── test/
    ├── rng.ts              # seeded PRNG (mulberry32)
    ├── scheduler.test.ts
    └── tick.test.ts
```

## 5. Code sketches

### wrangler.toml
```toml
name = "love-ping"
main = "src/index.ts"
compatibility_date = "2026-11-01"
workers_dev = false   # cron-only: no public URL

[triggers]
crons = ["*/5 * * * *"]

[[kv_namespaces]]
binding = "PINGS"
id = "<id from: npx wrangler kv namespace create PINGS>"

[vars]
TIMEZONE = "America/Los_Angeles"   # your timezone
WINDOW_START = "09:00"
WINDOW_END = "21:30"
MIN_PINGS = "3"
MAX_PINGS = "5"
MIN_GAP_MIN = "90"
PARTNER = "her"
```

### src/time.ts
```ts
export function localNow(tz: string, d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minute: +p.hour * 60 + +p.minute };
}

export const hhmmToMin = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
```

### src/scheduler.ts
```ts
const randInt = (lo: number, hi: number, rng: () => number) =>
  lo + Math.floor(rng() * (hi - lo + 1));

export function generateDailyTimes(
  start: number, end: number, min: number, max: number, gap: number,
  rng: () => number = Math.random,
): number[] {
  for (let count = randInt(min, max, rng); count > 0; count--) {
    const slack = end - start - (count - 1) * gap;
    if (slack < 1) continue;
    return Array.from({ length: count }, () => Math.floor(rng() * slack))
      .sort((a, b) => a - b)
      .map((o, i) => start + o + i * gap);
  }
  return [];
}
```

### src/telegram.ts
```ts
export async function sendMessage(token: string, chatId: string, text: string) {
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  if (!res.ok) throw new Error(`Telegram ${res.status}: ${await res.text()}`);
}
```

### src/messages.ts
```ts
export const MESSAGES = [
  "I love you ❤️",
  "Just thinking about you 😘",
  "Can't wait to see you tonight",
  "You looked so good this morning, just saying 😏",
  "Thank you for being you",
  // ...~40 total, mix of sweet / flirty / appreciative
];
```

### src/tick.ts
```ts
import { generateDailyTimes } from "./scheduler";
import { localNow, hhmmToMin } from "./time";
import { sendMessage } from "./telegram";
import { MESSAGES } from "./messages";

type Plan = { times: number[]; sent: number; lastMsg: number };

export async function tick(env: Env, now = new Date()) {
  const { date, minute } = localNow(env.TIMEZONE, now);
  const key = `plan:${date}`;
  let plan = await env.PINGS.get<Plan>(key, "json");

  if (!plan) {
    const times = generateDailyTimes(
      hhmmToMin(env.WINDOW_START), hhmmToMin(env.WINDOW_END),
      +env.MIN_PINGS, +env.MAX_PINGS, +env.MIN_GAP_MIN,
    );
    plan = { times, sent: times.filter(t => t <= minute).length, lastMsg: -1 };
    await env.PINGS.put(key, JSON.stringify(plan), { expirationTtl: 172800 });
  }

  const due = plan.times.slice(plan.sent).filter(t => t <= minute).length;
  if (due === 0) return;

  let i: number;
  do { i = Math.floor(Math.random() * MESSAGES.length); }
  while (i === plan.lastMsg && MESSAGES.length > 1);

  await sendMessage(env.BOT_TOKEN, env.CHAT_ID, `💌 Love ping! Text ${env.PARTNER}: "${MESSAGES[i]}"`);
  plan.sent += due;
  plan.lastMsg = i;
  await env.PINGS.put(key, JSON.stringify(plan), { expirationTtl: 172800 });
}
```

### src/index.ts
```ts
import { tick } from "./tick";

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(tick(env));
  },
} satisfies ExportedHandler<Env>;
```
`Env` is declared by hand in `src/env.ts`. `BOT_TOKEN` and `CHAT_ID` are secrets.

## 6. Setup steps
1. **Create the bot (iPhone, Telegram app):** message `@BotFather`, send `/newbot`, and copy the token.
2. **Get your chat id:** send your bot any message, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `message.chat.id`.
3. **Cloudflare:** create a free account (email only).
4. **Scaffold:**
   ```bash
   npm install                             # code is already in the repo
   npx wrangler login
   npx wrangler kv namespace create PINGS  # paste id into wrangler.toml
   ```
5. **Local secrets:** `cp .dev.vars.example .dev.vars` and fill in your token and chat id.
6. **Secrets and deploy:**
   ```bash
   npx wrangler secret put BOT_TOKEN
   npx wrangler secret put CHAT_ID
   npx wrangler deploy
   ```
7. **iPhone settings:** turn on Telegram notifications for the bot chat. In Settings → Focus, allow Telegram so pings get through Work or Do Not Disturb.

## 7. Testing
- **Randomizer** (`test/scheduler.test.ts`): run it 1,000× with random seeds and check that the count is within [min, max], every time is inside the window, and every gap is ≥ the minimum.
- **Tick logic** (`test/tick.test.ts`): use a fake in-memory KV, mock `fetch`, and pass in `now`. Check:
  - It creates a plan when none exists.
  - Past times are skipped on creation.
  - It sends exactly one message when a time is due.
  - Nothing is resent on the next tick.
  - Nothing is recorded if Telegram fails.
- **Token/chat check:**
  ```bash
  curl -X POST "https://api.telegram.org/bot<TOKEN>/sendMessage" -d chat_id=<ID> -d text=test
  ```
  You should get a message on your iPhone.
- **Local cron:**
  ```bash
  npx wrangler dev --test-scheduled
  curl "http://localhost:8787/__scheduled?cron=*/5+*+*+*+*"
  ```
- **Live:** after deploying, watch `npx wrangler tail` for a day. You should get 3–5 pings at varied times within the window.

## 8. Tuning
Edit the `[vars]` in `wrangler.toml` and run `npx wrangler deploy` again:
- More or fewer pings: `MIN_PINGS`, `MAX_PINGS`
- Spacing: `MIN_GAP_MIN`
- Hours: `WINDOW_START`, `WINDOW_END`
- New lines: edit `messages.ts`
