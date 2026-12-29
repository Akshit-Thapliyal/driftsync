export type Random = ReturnType<typeof createRandom>;

/** Random numbers that are the same every time for the same seed (the mulberry32 method). */
export function createRandom(seed: number) {
  let state = seed >>> 0;

  /** At least 0 and below 1, like Math.random. */
  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  }

  /** Both ends included. */
  function between(low: number, high: number): number {
    return low + Math.floor(next() * (high - low + 1));
  }

  function pick<Item>(items: readonly Item[]): Item {
    const item = items[between(0, items.length - 1)];
    if (item === undefined) throw new Error('Cannot pick from an empty list.');
    return item;
  }

  function shuffle<Item>(items: Item[]): Item[] {
    const mixed = [...items];
    for (let end = mixed.length - 1; end > 0; end--) {
      const other = between(0, end);
      [mixed[end], mixed[other]] = [mixed[other] as Item, mixed[end] as Item];
    }
    return mixed;
  }

  return { next, between, pick, shuffle, chance: (probability: number) => next() < probability };
}
