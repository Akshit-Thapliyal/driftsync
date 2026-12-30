import { describeAnswer } from '../core/answers';
import type { DeviceContents } from '../core/device-store';
import type { Operation } from '../core/operation';
import type { FormVersion } from '../core/form';
import type { InspectionRecord } from '../core/records';
import type { LogStorage } from '../core/server-log';
import type { SyncMethod } from './methods';
import type { Random } from './random';
import { expectAnswers, readAnswers } from './expected';
import { editKey, questionsAfter, type Witness } from './witness';

export const ruleNames = {
  'local-durability': 'An answer shown as saved survives a crash',
  'server-durability': 'An answer shown as synced is on the server',
  convergence: 'Devices with the same edits show the same result',
  'repeat-safety': 'Receiving an edit twice changes nothing',
  'order-independence': 'Arrival order does not change the result',
  'no-silent-loss': 'No answer disappears without someone replacing it knowingly',
  'right-answer': 'Every question shows the value and status it should',
} as const;

export type Rule = keyof typeof ruleNames;
export type Failure = { rule: Rule; detail: string; edits: string[] };

export type FinalState = {
  method: SyncMethod;
  random: Random;
  witness: Witness;
  log: LogStorage;
  devices: DeviceContents[];
};

/** Checks one finished run against the seven rules. An empty list means it passed. */
export function checkRules(state: FinalState): Failure[] {
  const [first] = state.devices;
  if (!first?.forms.length) throw new Error('A finished run must have a device with a form.');
  const view = (operations: Operation[]) => state.method.view(operations, first.forms);
  const shown = view(first.operations);

  return [
    ...checkLocalDurability(state),
    ...checkServerDurability(state),
    ...checkConvergence(state),
    ...checkRepeatSafety(state),
    ...checkOrder(state, first.operations, view),
    ...checkNoSilentLoss(state, shown, first.forms),
    ...checkRightAnswer(state, shown, first.forms),
  ];
}

function checkLocalDurability({ witness, devices }: FinalState): Failure[] {
  // Simulated people only give valid answers. Only a copied device may have an edit refused,
  // because its IDs can already be taken.
  const refused = devices
    .flatMap((contents) => contents.refused)
    .filter(({ reason }) => reason !== 'id_already_used')
    .map(({ operation }) => fail('local-durability', 'A valid answer was refused', operation.opId));

  const lost = [...witness.shownAsSaved].flatMap((key) => {
    const saved = witness.written.get(key);
    const contents = saved && devices[saved.device];
    const kept = contents?.operations.some((operation) => editKey(operation) === key);
    return kept || witness.shownAsRefused.has(key)
      ? []
      : [fail('local-durability', 'A saved answer is no longer on its device', key)];
  });
  // A crash gives no answer at all, so an error here means the app itself got stuck.
  const stuck = witness.couldNotSave.map((name) =>
    fail('local-durability', `${name}'s app could not save an answer`),
  );
  return [...refused, ...lost, ...stuck];
}

function checkServerDurability({ witness, log }: FinalState): Failure[] {
  return [...witness.shownAsSynced].flatMap((key) => {
    const original = witness.written.get(key)?.operation;
    const kept = original && log.findOperation(original.opId);
    const same = kept && original && inFixedOrder(kept) === inFixedOrder(original);
    return same ? [] : [fail('server-durability', 'A synced answer is not on the server', key)];
  });
}

/**
 * The server rebuilds operations with their keys in another order, which is not a difference.
 * Parents are left out because a device may correct them. The right-answer rule covers those.
 */
function inFixedOrder(operation: Operation): string {
  const keys = Object.keys(operation).filter((key) => key !== 'parents');
  return JSON.stringify(operation, keys.sort());
}

function checkConvergence({ devices, log, method }: FinalState): Failure[] {
  const published = JSON.stringify(log.formsAfter(0));
  // Each device uses the forms it has itself, exactly as in the app.
  const [first, ...others] = devices.map(({ operations, forms }) =>
    JSON.stringify(method.view(operations, forms)),
  );
  return [
    ...(devices.every(({ forms }) => JSON.stringify(forms) === published)
      ? []
      : [fail('convergence', 'A device is missing a published form')]),
    ...(others.every((other) => other === first)
      ? []
      : [fail('convergence', 'Two devices show different results')]),
  ];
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
      for (const effect of current) {
        onScreen.add(`${recordId}/${field.id}/${editKey(effect)}`);
      }
    }
  }

  const newest = forms.at(-1)?.version ?? 1;
  const placesOf = ({ fieldId, formVersion }: Operation) =>
    questionsAfter(fieldId, formVersion, newest, forms);

  const replacedKnowingly = new Set<string>();
  const accepted = [...witness.written].filter(([key]) => !witness.shownAsRefused.has(key));
  for (const [, { operation, seen }] of accepted) {
    for (const fieldId of placesOf(operation)) {
      for (const key of seen) replacedKnowingly.add(`${operation.recordId}/${fieldId}/${key}`);
    }
  }

  return accepted.flatMap(([edit, { operation }]) => {
    const { author, recordId, value } = operation;
    const allFields = forms.flatMap(({ fields }) => fields);
    const field = allFields.find(({ id }) => id === operation.fieldId);
    const answer = field ? describeAnswer(value, field) : value;
    const lostFrom = placesOf(operation).filter((fieldId) => {
      const key = `${recordId}/${fieldId}/${edit}`;
      return !onScreen.has(key) && !replacedKnowingly.has(key);
    });
    return lostFrom.map((fieldId) =>
      fail(
        'no-silent-loss',
        `“${answer}” by ${author} disappeared from “${allFields.find(({ id }) => id === fieldId)?.label}”`,
        edit,
      ),
    );
  });
}

/** Compares every question with what the witness says it should show. */
function checkRightAnswer(
  { witness }: FinalState,
  records: InspectionRecord[],
  forms: FormVersion[],
): Failure[] {
  const expected = expectAnswers(witness, forms);
  const shown = readAnswers(records);
  const places = new Set([...expected.keys(), ...shown.keys()]);
  return [...places]
    .filter((place) => expected.get(place) !== shown.get(place))
    .map((place) =>
      fail(
        'right-answer',
        `${place} should be: ${expected.get(place) ?? 'nothing'}. Shown: ${shown.get(place) ?? 'nothing'}`,
      ),
    );
}

function fail(rule: Rule, detail: string, ...edits: string[]): Failure {
  return { rule, detail, edits };
}
