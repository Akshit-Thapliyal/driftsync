import type { FormVersion } from '../core/form';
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

/**
 * Which questions a question has become between two form versions: itself, or both halves of a split.
 * Written separately from the app's translation, so the two can be compared.
 */
export function questionsAfter(
  fieldId: string,
  fromVersion: number,
  toVersion: number,
  forms: FormVersion[],
): string[] {
  let questions = [fieldId];
  for (const form of forms) {
    if (form.version <= fromVersion || form.version > toVersion) continue;
    for (const change of form.changes) {
      if (change.kind !== 'split') continue;
      questions = questions.flatMap((question) =>
        question === change.fieldId ? change.into.map(({ id }) => id) : [question],
      );
    }
  }
  return questions;
}
