/**
 * Limits tries at a door: `perVisitor` from one address and `overall` from all of them together, within
 * `windowMs`. Counting by address means that someone else's guesses do not lock the owner out. A try is
 * counted before its answer is known, so many at once do not slip through. Kept in memory.
 */
export function createLimiter(
  perVisitor: number,
  overall: number,
  windowMs: number,
  now: () => number = Date.now,
) {
  const visitors = new Map<string, { count: number; until: number }>();
  const everyone = { count: 0, until: 0 };
  return {
    allow(visitor: string): boolean {
      const time = now();
      if (everyone.until <= time) {
        Object.assign(everyone, { count: 0, until: time + windowMs });
        for (const [key, entry] of visitors) if (entry.until <= time) visitors.delete(key);
      }
      const entry = visitors.get(visitor);
      if (entry && entry.until > time) {
        entry.count += 1;
        if (entry.count > perVisitor) return false;
      }
      // Past the overall limit nothing new is remembered, so the list cannot grow without end.
      everyone.count += 1;
      if (everyone.count > overall) return false;
      if (!entry || entry.until <= time)
        visitors.set(visitor, { count: 1, until: time + windowMs });
      return true;
    },
    clear(visitor: string): void {
      visitors.delete(visitor);
    },
  };
}
