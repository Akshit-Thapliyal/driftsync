import type { Answer } from './operation';

/** One operation's effect on one field of one record. */
export type Edit = {
  opId: string;
  parents: string[];
  value: Answer;
  author: string;
  savedAt: string;
  formVersion: number;
};

/**
 * Keeps the edits that nobody has replaced.
 *
 * An edit is replaced only by an edit whose author had already seen it, which is what `parents`
 * records. Two edits made without seeing each other both survive, and that is a conflict.
 * The answer depends only on which edits exist, never on the order they arrived.
 */
export function findCurrent<E extends Edit>(edits: E[]): E[] {
  const replaced = new Set(edits.flatMap((edit) => edit.parents));
  return edits
    .filter((edit) => !replaced.has(edit.opId))
    .sort((first, second) => compareText(first.opId, second.opId));
}

/** Two people entering the same answer is agreement, not a conflict. */
export function distinctValues(edits: Edit[]): Answer[] {
  return [...new Set(edits.map((edit) => edit.value))];
}

/** Oldest first: every edit comes after the edits its author had seen. */
export function sortHistory<E extends Edit>(edits: E[]): E[] {
  const byId = new Map(edits.map((edit) => [edit.opId, edit]));
  const children = new Map<string, E[]>();
  const waitingFor = new Map<string, number>();

  for (const edit of edits) {
    const known = [...new Set(edit.parents)].filter((parent) => byId.has(parent));
    waitingFor.set(edit.opId, known.length);
    for (const parent of known) children.set(parent, [...(children.get(parent) ?? []), edit]);
  }

  const sorted: E[] = [];
  let ready = edits.filter((edit) => waitingFor.get(edit.opId) === 0).sort(byOpId);
  while (ready.length > 0) {
    sorted.push(...ready);
    const next: E[] = [];
    for (const child of ready.flatMap((edit) => children.get(edit.opId) ?? [])) {
      const left = (waitingFor.get(child.opId) ?? 0) - 1;
      waitingFor.set(child.opId, left);
      if (left === 0) next.push(child);
    }
    ready = next.sort(byOpId);
  }
  return sorted;
}

function byOpId(first: Edit, second: Edit): number {
  return compareText(first.opId, second.opId);
}

/** Plain comparison, because locale rules can differ between devices. */
export function compareText(first: string, second: string): number {
  if (first === second) return 0;
  return first < second ? -1 : 1;
}
