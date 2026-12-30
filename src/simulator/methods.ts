import type { SyncRequest, SyncResponse } from '../core/api';
import type { FormVersion } from '../core/form';
import type { Operation } from '../core/operation';
import { buildRecords, type InspectionRecord } from '../core/records';
import { receiveSync, type LogStorage } from '../core/server-log';

/** The parts of the system a method may replace. */
export type SyncMethod = {
  name: string;
  explanation: string;
  /** How a device turns operations into what a person sees. */
  view: (operations: Operation[], forms: FormVersion[]) => InspectionRecord[];
  /** How the server handles a sync. `beforeRestart` is work that a server restart would wipe out. */
  receive: (
    log: LogStorage,
    request: SyncRequest,
    now: string,
    beforeRestart: (saveLater: () => void) => void,
  ) => SyncResponse;
};

const maxOperations = 100_000;

export const driftSync: SyncMethod = {
  name: 'DriftSync',
  explanation: 'The real sync code, exactly as the app runs it.',
  view: buildRecords,
  receive: (log, request, now) => receiveSync(log, request, now, maxOperations),
};

/** Mistakes made on purpose. If the simulator cannot catch these, its passes mean nothing. */
export const brokenMethods = {
  'newest-clock-wins': {
    ...driftSync,
    name: 'Newest clock wins',
    explanation: 'Keeps whichever answer has the latest time and forgets the other.',
    view: (operations, forms) => buildRecords(keepNewestPerField(operations), forms),
  },

  'confirm-before-saving': {
    ...driftSync,
    name: 'Confirm before saving',
    explanation: 'Tells the device "saved" first and writes it down a little later.',
    receive(log, request, now, beforeRestart) {
      const pending: Operation[] = [];
      const unsafeLog = {
        ...log,
        addOperation: (operation: Operation) => void pending.push(operation),
        findOperation: (opId: string) =>
          pending.find((operation) => operation.opId === opId) ?? log.findOperation(opId),
      };
      const reply = receiveSync(unsafeLog, request, now, maxOperations);
      beforeRestart(() => {
        const unsaved = pending.filter((operation) => !log.findOperation(operation.opId));
        for (const operation of unsaved) log.addOperation(operation, now);
      });
      return reply;
    },
  },

  'keep-duplicates': {
    ...driftSync,
    name: 'Keep duplicates',
    explanation: 'Stores every message that arrives, even one it already has.',
    receive(log, request, now) {
      const sent = new Set((request.operations as Operation[]).map(({ opId }) => opId));
      const forgetfulLog = {
        ...log,
        addOperation(operation: Operation) {
          sent.delete(operation.opId);
          log.addOperation(operation, now);
        },
        findOperation: (opId: string) => (sent.has(opId) ? null : log.findOperation(opId)),
      };
      return receiveSync(forgetfulLog, request, now, maxOperations);
    },
  },

  'drop-what-does-not-fit': {
    ...driftSync,
    name: 'Drop what does not fit',
    explanation: 'Ignores old answers that cannot be translated to the new form.',
    view: (operations, forms) => buildRecords(operations, forms).map(dropUnplaced),
  },
} satisfies Record<string, SyncMethod>;

export const methods: Record<string, SyncMethod> = { driftsync: driftSync, ...brokenMethods };

function dropUnplaced(record: InspectionRecord): InspectionRecord {
  const answers = record.answers.map((answer) => ({
    ...answer,
    current: answer.current.filter((effect) => effect.placement === 'placed'),
  }));
  return { ...record, answers, archived: [] };
}

function keepNewestPerField(operations: Operation[]): Operation[] {
  const newest = new Map<string, Operation>();
  for (const operation of operations) {
    const key = `${operation.recordId}/${operation.fieldId}`;
    const best = newest.get(key);
    const isNewer =
      !best ||
      operation.savedAt > best.savedAt ||
      (operation.savedAt === best.savedAt && operation.opId > best.opId);
    if (isNewer) newest.set(key, operation);
  }
  return [...newest.values()];
}
