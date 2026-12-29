import type { Operation } from '../core/operation';

/**
 * Remembers what really happened, separately from the code being tested.
 * The checks compare the system against this, so a bug in the app cannot hide itself.
 */
export type Witness = ReturnType<typeof createWitness>;

export function createWitness() {
  /** Every operation written to a device, with everything its author had on screen. */
  const written = new Map<string, { operation: Operation; seen: Set<string>; device: number }>();
  /** The app told the person "saved". */
  const shownAsSaved = new Set<string>();
  /** The app told the person "synced". */
  const shownAsSynced = new Set<string>();

  return {
    written,
    shownAsSaved,
    shownAsSynced,
    write(device: number, operations: Operation[], seen: Map<string, Set<string>>) {
      for (const operation of operations) {
        const fieldSeen = seen.get(operation.fieldId) ?? new Set<string>();
        written.set(operation.opId, { operation, device, seen: fieldSeen });
      }
    },
  };
}
