import { expect, it } from 'vitest';
import { firstFormFields, type Field, type FormVersion } from './form';
import type { Operation } from './operation';
import { buildRecords, describeAnswer } from './records';

const form: FormVersion = {
  version: 1,
  fields: firstFormFields,
  publishedAt: '2026-12-01T00:00:00Z',
};

function operation(recordId: string, fieldId: string, value: Operation['value']): Operation {
  return {
    opId: `device-aaaa:${recordId.length + fieldId.length}`,
    recordId,
    fieldId,
    value,
    formVersion: 1,
    parents: [],
    author: 'Asha',
    savedAt: '2026-12-01T09:00:00.000Z',
  };
}

it('groups answers into records and lists what is missing', () => {
  const records = buildRecords(
    [
      operation('record-one', 'site', 'Harbour Mill'),
      operation('record-two', 'floors', 3),
      operation('record-one', 'fire-exit', 'clear'),
    ],
    form,
  );
  expect(records.map((record) => record.title)).toEqual(['Untitled inspection', 'Harbour Mill']);
  expect(records[1]?.missing.map((field) => field.id)).toEqual(['inspected-on']);
});

it('shows labels and readable dates instead of stored values', () => {
  const field = (id: string) => firstFormFields.find((candidate) => candidate.id === id) as Field;
  expect(describeAnswer('damaged', field('fire-exit'))).toBe('Damaged');
  expect(describeAnswer('2026-12-09', field('inspected-on'))).toBe('9 Dec 2026');
});
