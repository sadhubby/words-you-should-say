import type { Env } from "./env";
import { generateDailyTimes } from "./scheduler";
import { localNow, hhmmToMin } from "./time";
import { sendMessage } from "./telegram";
import { MESSAGES } from "./messages";

export type Plan = { times: number[]; sent: number; lastMsg: number };

const TTL = 172800; // 2 days

export async function tick(env: Env, now = new Date(), rng: () => number = Math.random) {
  const { date, minute } = localNow(env.TIMEZONE, now);
  const key = `plan:${date}`;
  let plan = await env.PINGS.get<Plan>(key, "json");

  if (!plan) {
    const times = generateDailyTimes(
      hhmmToMin(env.WINDOW_START),
      hhmmToMin(env.WINDOW_END),
      +env.MIN_PINGS,
      +env.MAX_PINGS,
      +env.MIN_GAP_MIN,
      rng,
    );
    // Times already past (e.g. first deploy mid-day) count as done.
    plan = { times, sent: times.filter((t) => t <= minute).length, lastMsg: -1 };
    await env.PINGS.put(key, JSON.stringify(plan), { expirationTtl: TTL });
  }

  // Missed pings collapse into one message.
  const due = plan.times.slice(plan.sent).filter((t) => t <= minute).length;
  if (due === 0) return;

  let i: number;
  do {
    i = Math.floor(rng() * MESSAGES.length);
  } while (i === plan.lastMsg && MESSAGES.length > 1);

  const who = env.PARTNER || "her";
  await sendMessage(env.BOT_TOKEN, env.CHAT_ID, `💌 Love ping! Text ${who}: "${MESSAGES[i]}"`);
  // Only reached if the send succeeded; a failure retries next tick.
  plan.sent += due;
  plan.lastMsg = i;
  await env.PINGS.put(key, JSON.stringify(plan), { expirationTtl: TTL });
}
