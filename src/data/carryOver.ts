/**
 * Applies what changed between two lists (`before` → `after`) to a third one that may have moved on:
 * removed items go, changed ones are replaced, new ones are added, everything else stays.
 */
export function carryOver<T>(
  before: readonly T[] = [],
  after: readonly T[],
  latest: readonly T[] = [],
  keyOf: (item: T) => string,
): T[] {
  const old = new Map(before.map((item) => [keyOf(item), JSON.stringify(item)]));
  const changed = new Map(
    after
      .filter((item) => old.get(keyOf(item)) !== JSON.stringify(item))
      .map((item) => [keyOf(item), item]),
  );
  const kept = new Set(after.map(keyOf));
  const result = latest
    .filter((item) => kept.has(keyOf(item)) || !old.has(keyOf(item)))
    .map((item) => changed.get(keyOf(item)) ?? item);
  const present = new Set(result.map(keyOf));
  return [...result, ...[...changed.values()].filter((item) => !present.has(keyOf(item)))];
}
