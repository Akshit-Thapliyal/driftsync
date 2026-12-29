/** A pretend clock. Time jumps straight to the next event, so a simulated day takes milliseconds. */
export type Timetable = ReturnType<typeof createTimetable>;

/** Enough turns for any chain of awaits in the sync code to run until it needs the network. */
const turnsPerEvent = 40;

export function createTimetable() {
  const events: { at: number; order: number; run: () => void }[] = [];
  let now = 0;
  let added = 0;

  return {
    now: () => now,

    after(delayMs: number, run: () => void): void {
      const event = { at: now + delayMs, order: added++, run };
      // Kept sorted. Events at the same moment run in the order they were added.
      let index = events.length;
      while (index > 0 && (events[index - 1]?.at ?? 0) > event.at) index--;
      events.splice(index, 0, event);
    },

    /** Runs events one by one until none are left. */
    async runAll(): Promise<void> {
      for (let event = events.shift(); event; event = events.shift()) {
        now = event.at;
        event.run();
        for (let turn = 0; turn < turnsPerEvent; turn++) await undefined;
      }
    },
  };
}
