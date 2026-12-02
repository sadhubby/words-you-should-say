const randInt = (lo: number, hi: number, rng: () => number) =>
  lo + Math.floor(rng() * (hi - lo + 1));

/**
 * Pick between `min` and `max` random minutes in [start, end), sorted, with
 * consecutive times at least `gap` apart.
 *
 * No rejection sampling: draw `count` offsets in the slack left after
 * reserving (count-1)*gap, sort them, then add i*gap to the i-th. Every
 * draw is valid. `count` only drops below `min` if the window is too
 * small to fit that many pings at all.
 */
export function generateDailyTimes(
  start: number,
  end: number,
  min: number,
  max: number,
  gap: number,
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
