import { firstFormFields, type FormVersion } from '../core/form';
import type { NewOperation } from '../core/device-store';
import type { Operation } from '../core/operation';

/** Invented data shared by the tests. */
export const formV1: FormVersion = {
  version: 1,
  fields: firstFormFields,
  changes: [],
  publishedAt: '2026-12-01T00:00:00.000Z',
};

export function newEdit(changes: Partial<NewOperation> = {}): NewOperation {
  return {
    recordId: 'record-aaaa',
    fieldId: 'site',
    value: 'Harbour Mill',
    formVersion: 1,
    parents: [],
    author: 'Asha',
    savedAt: '2026-12-01T09:00:00.000Z',
    ...changes,
  };
}

export function operation(opId: string, changes: Partial<Operation> = {}): Operation {
  return { ...newEdit(), parents: [], ...changes, opId };
}

export const emptyReply = {
  results: [],
  forms: [],
  operations: [],
  nextPosition: 0,
  hasMore: false,
};
