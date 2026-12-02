import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { tick, type Plan } from "../src/tick";
import type { Env } from "../src/env";
import { mulberry32 } from "./rng";

function fakeKV() {
  const store = new Map<string, string>();
  return {
    store,
    async get(key: string, type?: string) {
      const v = store.get(key);
      if (v === undefined) return null;
      return type === "json" ? JSON.parse(v) : v;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeEnv(kv: ReturnType<typeof fakeKV>): Env {
  return {
    PINGS: kv as unknown as KVNamespace,
    TIMEZONE: "UTC",
    WINDOW_START: "09:00",
    WINDOW_END: "21:30",
    MIN_PINGS: "3",
    MAX_PINGS: "5",
    MIN_GAP_MIN: "90",
    PARTNER: "her",
    BOT_TOKEN: "tok",
    CHAT_ID: "42",
  };
}

const at = (hhmm: string) => new Date(`2026-12-02T${hhmm}:00Z`);
const KEY = "plan:2026-12-02";

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const planOf = (kv: ReturnType<typeof fakeKV>): Plan => JSON.parse(kv.store.get(KEY)!);

describe("tick", () => {
  it("creates a plan when none exists, without sending at midnight", async () => {
    const kv = fakeKV();
    await tick(makeEnv(kv), at("00:00"), mulberry32(1));
    const plan = planOf(kv);
    expect(plan.times.length).toBeGreaterThanOrEqual(3);
    expect(plan.sent).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips past times when the plan is created mid-day", async () => {
    const kv = fakeKV();
    await tick(makeEnv(kv), at("23:00"), mulberry32(1));
    const plan = planOf(kv);
    expect(plan.sent).toBe(plan.times.length);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends exactly one message when a time is due, and not again next tick", async () => {
    const kv = fakeKV();
    kv.store.set(KEY, JSON.stringify({ times: [600, 800, 1000], sent: 0, lastMsg: -1 }));
    await tick(makeEnv(kv), at("10:02")); // minute 602
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.telegram.org/bottok/sendMessage");
    const body = JSON.parse(init.body);
    expect(body.chat_id).toBe("42");
    expect(body.text).toMatch(/^💌 Love ping! Text her: "/);
    expect(planOf(kv).sent).toBe(1);

    await tick(makeEnv(kv), at("10:07"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("collapses several missed pings into one message", async () => {
    const kv = fakeKV();
    kv.store.set(KEY, JSON.stringify({ times: [600, 800, 1000], sent: 0, lastMsg: -1 }));
    await tick(makeEnv(kv), at("14:00")); // minute 840: two due
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(planOf(kv).sent).toBe(2);
  });

  it("records nothing if Telegram fails, then retries", async () => {
    const kv = fakeKV();
    const initial = { times: [600, 800, 1000], sent: 0, lastMsg: -1 };
    kv.store.set(KEY, JSON.stringify(initial));
    fetchMock.mockResolvedValueOnce(new Response("bad", { status: 500 }));
    await expect(tick(makeEnv(kv), at("10:02"))).rejects.toThrow(/Telegram 500/);
    expect(planOf(kv)).toEqual(initial);

    await tick(makeEnv(kv), at("10:07"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(planOf(kv).sent).toBe(1);
  });

  it("never repeats the previous message back to back", async () => {
    const kv = fakeKV();
    kv.store.set(KEY, JSON.stringify({ times: [600], sent: 0, lastMsg: 0 }));
    // rng returning 0 first would pick index 0; it must reroll.
    const seq = [0, 0.5];
    await tick(makeEnv(kv), at("10:02"), () => seq.shift() ?? 0.5);
    expect(planOf(kv).lastMsg).not.toBe(0);
  });
});
