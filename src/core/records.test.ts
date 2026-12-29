import { describe, expect, it } from 'vitest';
import { formV1, operation } from '../simulator/fixtures';
import type { Field } from './form';
import { describeAnswer } from './answers';
import { buildRecords } from './records';

const field = (id: string) => formV1.fields.find((candidate) => candidate.id === id) as Field;

describe('building records', () => {
  it('groups answers, puts the latest first and lists what is missing', () => {
    const records = buildRecords(
      [
        operation('device-aaaa:1', { recordId: 'record-one' }),
        operation('device-aaaa:2', {
          recordId: 'record-one',
          fieldId: 'fire-exit',
          value: 'clear',
        }),
        operation('device-aaaa:3', {
          recordId: 'record-two',
          fieldId: 'floors',
          value: 3,
          savedAt: '2026-12-02T09:00:00.000Z',
        }),
      ],
      [formV1],
    );
    expect(records.map((record) => record.title)).toEqual(['Untitled inspection', 'Harbour Mill']);
    expect(records[1]?.missing.map(({ id }) => id)).toEqual(['inspected-on']);
  });
});

it('shows labels and readable dates instead of stored values', () => {
  expect(describeAnswer('damaged', field('fire-exit'))).toBe('Damaged');
  expect(describeAnswer('2026-12-09', field('inspected-on'))).toBe('9 Dec 2026');
});
