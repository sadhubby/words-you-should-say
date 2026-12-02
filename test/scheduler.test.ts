import { describe, it, expect } from "vitest";
import { generateDailyTimes } from "../src/scheduler";
import { localNow, hhmmToMin } from "../src/time";
import { mulberry32 } from "./rng";

describe("generateDailyTimes", () => {
  const start = hhmmToMin("09:00");
  const end = hhmmToMin("21:30");

  it("respects count, window and gap over 1,000 seeds", () => {
    for (let seed = 1; seed <= 1000; seed++) {
      const t = generateDailyTimes(start, end, 3, 5, 90, mulberry32(seed));
      expect(t.length).toBeGreaterThanOrEqual(3);
      expect(t.length).toBeLessThanOrEqual(5);
      t.forEach((v, j) => {
        expect(v).toBeGreaterThanOrEqual(start);
        expect(v).toBeLessThan(end);
        if (j > 0) expect(v - t[j - 1]).toBeGreaterThanOrEqual(90);
      });
    }
  });

  it("produces varied schedules", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 50; seed++) {
      seen.add(generateDailyTimes(start, end, 3, 5, 90, mulberry32(seed)).join(","));
    }
    expect(seen.size).toBeGreaterThan(45);
  });

  it("drops the count only when the window can't fit it", () => {
    // 200-minute window, gap 90: at most 3 fit (0, 90, 180).
    const t = generateDailyTimes(0, 200, 5, 5, 90, mulberry32(7));
    expect(t.length).toBe(3);
    expect(generateDailyTimes(0, 0, 1, 1, 90)).toEqual([]);
  });
});

describe("time helpers", () => {
  it("hhmmToMin", () => {
    expect(hhmmToMin("09:00")).toBe(540);
    expect(hhmmToMin("21:30")).toBe(1290);
  });

  it("localNow converts timezone, including midnight", () => {
    const d = new Date("2026-12-02T08:05:00Z"); // 00:05 PST
    expect(localNow("America/Los_Angeles", d)).toEqual({ date: "2026-12-02", minute: 5 });
    expect(localNow("UTC", d)).toEqual({ date: "2026-12-02", minute: 485 });
  });
});
