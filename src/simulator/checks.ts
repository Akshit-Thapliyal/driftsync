import type { DeviceContents } from '../core/device-store';
import type { Operation } from '../core/operation';
import type { InspectionRecord } from '../core/records';
import type { LogStorage } from '../core/server-log';
import type { SyncMethod } from './methods';
import type { Random } from './random';
import type { Witness } from './witness';

export const ruleNames = {
  'local-durability': 'An answer shown as saved survives a crash',
  'server-durability': 'An answer shown as synced is on the server',
  convergence: 'Devices with the same edits show the same result',
  'repeat-safety': 'Receiving an edit twice changes nothing',
  'order-independence': 'Arrival order does not change the result',
  'no-silent-loss': 'No answer disappears without someone replacing it knowingly',
} as const;

export type Rule = keyof typeof ruleNames;
export type Failure = { rule: Rule; detail: string; opIds: string[] };

export type FinalState = {
  method: SyncMethod;
  random: Random;
  witness: Witness;
  log: LogStorage;
  devices: DeviceContents[];
};

/** Checks one finished run against the six rules. An empty list means it passed. */
export function checkRules(state: FinalState): Failure[] {
  const [first] = state.devices;
  const form = first?.forms.at(-1);
  if (!first || !form) throw new Error('A finished run must have a device with a form.');
  const view = (operations: Operation[]) => state.method.view(operations, form);
  const shown = view(first.operations);

  return [
    ...checkLocalDurability(state),
    ...checkServerDurability(state),
    ...checkConvergence(state, view),
    ...checkRepeatSafety(state),
    ...checkOrder(state, first.operations, view),
    ...checkNoSilentLoss(state, shown),
  ];
}

function checkLocalDurability({ witness, devices }: FinalState): Failure[] {
  return [...witness.shownAsSaved].flatMap((opId) => {
    const saved = witness.written.get(opId);
    const contents = saved && devices[saved.device];
    const kept = contents?.operations.some((operation) => operation.opId === opId);
    return kept
      ? []
      : [fail('local-durability', 'A saved answer is no longer on its device', opId)];
  });
}

function checkServerDurability({ witness, log }: FinalState): Failure[] {
  return [...witness.shownAsSynced].flatMap((opId) => {
    const kept = log.findOperation(opId);
    const original = witness.written.get(opId)?.operation;
    const same = kept && original && inFixedOrder(kept) === inFixedOrder(original);
    return same ? [] : [fail('server-durability', 'A synced answer is not on the server', opId)];
  });
}

/** The server rebuilds operations with their keys in another order, which is not a difference. */
function inFixedOrder(operation: Operation): string {
  return JSON.stringify(operation, Object.keys(operation).sort());
}

function checkConvergence(
  { devices }: FinalState,
  view: (operations: Operation[]) => InspectionRecord[],
): Failure[] {
  const [first, ...others] = devices.map((contents) => JSON.stringify(view(contents.operations)));
  return others.every((other) => other === first)
    ? []
    : [fail('convergence', 'Two devices show different results')];
}

function checkRepeatSafety({ log }: FinalState): Failure[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { operation } of log.operationsAfter(0, Infinity)) {
    if (seen.has(operation.opId)) repeated.add(operation.opId);
    seen.add(operation.opId);
  }
  return [...repeated].map((opId) =>
    fail('repeat-safety', 'The server stored one edit twice', opId),
  );
}

function checkOrder(
  { random }: FinalState,
  operations: Operation[],
  view: (operations: Operation[]) => InspectionRecord[],
): Failure[] {
  const expected = JSON.stringify(view(operations));
  return JSON.stringify(view(random.shuffle(operations))) === expected
    ? []
    : [fail('order-independence', 'The same edits in another order gave another result')];
}

/**
 * Every edit must still be on screen, or have been replaced by someone who had it on screen.
 * "Had it on screen" comes from the witness, not from the `parents` the app recorded.
 */
function checkNoSilentLoss({ witness }: FinalState, records: InspectionRecord[]): Failure[] {
  const onScreen = new Set<string>();
  for (const answer of records.flatMap((record) => record.answers)) {
    for (const edit of answer.current) onScreen.add(edit.opId);
  }

  const replacedKnowingly = new Set<string>();
  for (const { seen } of witness.written.values()) {
    for (const opId of seen) replacedKnowingly.add(opId);
  }

  return [...witness.written.values()].flatMap(({ operation }) => {
    if (onScreen.has(operation.opId) || replacedKnowingly.has(operation.opId)) return [];
    const detail = `"${operation.value ?? 'cleared'}" by ${operation.author} disappeared`;
    return [fail('no-silent-loss', detail, operation.opId)];
  });
}

function fail(rule: Rule, detail: string, ...opIds: string[]): Failure {
  return { rule, detail, opIds };
}
