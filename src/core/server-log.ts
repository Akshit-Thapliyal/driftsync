import type { SyncRequest, SyncResponse, SyncResult } from './api';
import type { FormVersion } from './form';
import { checkAgainstForm, operationSchema, type Operation } from './operation';

/** Where the server keeps one project's log. The real one uses SQLite, the simulator memory. */
export type LogStorage = {
  findOperation(opId: string): Operation | null;
  addOperation(operation: Operation, receivedAt: string): void;
  lastPosition(): number;
  operationsAfter(position: number, limit: number): { position: number; operation: Operation }[];
  formsAfter(version: number): FormVersion[];
  addForm(form: FormVersion): void;
};

const operationsPerReply = 500;

/** Saves what a device sent, then collects everything it has not seen yet. */
export function receiveSync(
  storage: LogStorage,
  request: SyncRequest,
  now: string,
  maxOperations: number,
): SyncResponse {
  const forms = new Map(storage.formsAfter(0).map((form) => [form.version, form]));
  const results = request.operations.map((sent) => saveOne(sent));

  const waiting = storage.operationsAfter(request.afterPosition, operationsPerReply + 1);
  const page = waiting.slice(0, operationsPerReply);

  return {
    results,
    forms: [...forms.values()].filter((form) => form.version > request.knownFormVersion),
    operations: page.map((entry) => entry.operation),
    nextPosition: page.at(-1)?.position ?? request.afterPosition,
    hasMore: waiting.length > page.length,
  };

  function saveOne(sent: unknown): SyncResult {
    const parsed = operationSchema.safeParse(sent);
    if (!parsed.success) return { opId: readOpId(sent), outcome: 'rejected', reason: 'malformed' };

    const operation = parsed.data;
    const { opId } = operation;
    const saved = storage.findOperation(opId);
    if (saved) {
      return sameOperation(saved, operation)
        ? { opId, outcome: 'duplicate' }
        : { opId, outcome: 'rejected', reason: 'id_already_used' };
    }

    const problem = checkAgainstForm(operation, forms.get(operation.formVersion));
    if (problem) return { opId, outcome: 'rejected', reason: problem };
    if (storage.lastPosition() >= maxOperations) {
      return { opId, outcome: 'rejected', reason: 'project_full' };
    }

    storage.addOperation(operation, now);
    return { opId, outcome: 'accepted' };
  }
}

/** Both sides came through the same schema, so their keys are in the same order. */
function sameOperation(first: Operation, second: Operation): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

function readOpId(sent: unknown): string {
  if (typeof sent !== 'object' || sent === null || !('opId' in sent)) return '';
  return typeof sent.opId === 'string' ? sent.opId.slice(0, 60) : '';
}
