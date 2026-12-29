import type { DeviceContents } from '../core/device-store';
import type { Operation } from '../core/operation';
import type { FormVersion } from '../core/form';
import type { InspectionRecord } from '../core/records';
import type { LogStorage } from '../core/server-log';
import type { SyncMethod } from './methods';
import type { Random } from './random';
import { questionsAfter, type Witness } from './witness';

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
  if (!first?.forms.length) throw new Error('A finished run must have a device with a form.');
  const view = (operations: Operation[]) => state.method.view(operations, first.forms);
  const shown = view(first.operations);

  return [
    ...checkLocalDurability(state),
    ...checkServerDurability(state),
    ...checkConvergence(state, view),
    ...checkRepeatSafety(state),
    ...checkOrder(state, first.operations, view),
    ...checkNoSilentLoss(state, shown, first.forms),
  ];
}

function checkLocalDurability({ witness, devices }: FinalState): Failure[] {
  // Simulated people only give valid answers, so the server must never refuse one.
  const refused = devices
    .flatMap((contents) => contents.refused)
    .map(({ operation }) => fail('local-durability', 'A valid answer was refused', operation.opId));

  const lost = [...witness.shownAsSaved].flatMap((opId) => {
    const saved = witness.written.get(opId);
    const contents = saved && devices[saved.device];
    const kept = contents?.operations.some((operation) => operation.opId === opId);
    return kept
      ? []
      : [fail('local-durability', 'A saved answer is no longer on its device', opId)];
  });
  return [...refused, ...lost];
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
 * For every question an edit belongs to in the newest form, the edit must still be on screen,
 * or have been replaced by someone who had it on screen.
 * After a split both halves are checked, so losing only a last name still counts as a loss.
 */
function checkNoSilentLoss(
  { witness }: FinalState,
  records: InspectionRecord[],
  forms: FormVersion[],
): Failure[] {
  const onScreen = new Set<string>();
  for (const { recordId, answers, archived } of records) {
    for (const { field, current } of [...answers, ...archived]) {
      for (const { opId } of current) onScreen.add(`${recordId}/${field.id}/${opId}`);
    }
  }

  const newest = forms.at(-1)?.version ?? 1;
  const placesOf = ({ fieldId, formVersion }: Operation) =>
    questionsAfter(fieldId, formVersion, newest, forms);

  const replacedKnowingly = new Set<string>();
  for (const { operation, seen } of witness.written.values()) {
    for (const fieldId of placesOf(operation)) {
      for (const opId of seen) replacedKnowingly.add(`${operation.recordId}/${fieldId}/${opId}`);
    }
  }

  return [...witness.written.values()].flatMap(({ operation }) => {
    const { author, opId, recordId, value } = operation;
    const lostFrom = placesOf(operation).filter((fieldId) => {
      const key = `${recordId}/${fieldId}/${opId}`;
      return !onScreen.has(key) && !replacedKnowingly.has(key);
    });
    return lostFrom.map((fieldId) =>
      fail(
        'no-silent-loss',
        `"${value ?? 'cleared'}" by ${author} disappeared from ${fieldId}`,
        opId,
      ),
    );
  });
}

function fail(rule: Rule, detail: string, ...opIds: string[]): Failure {
  return { rule, detail, opIds };
}
