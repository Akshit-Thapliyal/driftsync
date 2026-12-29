import { describe, expect, it } from 'vitest';
import { firstFormFields, type FormVersion } from './form';
import { checkAgainstForm, operationSchema, type Operation } from './operation';

const form: FormVersion = {
  version: 1,
  fields: firstFormFields,
  publishedAt: '2026-12-01T00:00:00Z',
};

function operation(changes: Partial<Operation> = {}): Operation {
  return {
    opId: 'device-aaaa:1',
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

describe('checking an operation against its form', () => {
  it('accepts an answer that fits the field', () => {
    expect(checkAgainstForm(operation(), form)).toBeNull();
    expect(checkAgainstForm(operation({ fieldId: 'floors', value: 4 }), form)).toBeNull();
    expect(
      checkAgainstForm(operation({ fieldId: 'fire-exit', value: 'blocked' }), form),
    ).toBeNull();
  });

  it('accepts a cleared answer for every type', () => {
    for (const field of firstFormFields) {
      expect(checkAgainstForm(operation({ fieldId: field.id, value: null }), form)).toBeNull();
    }
  });

  it.each([
    ['a number in a text field', 'site', 7],
    ['spaces only', 'site', '   '],
    ['text in a number field', 'floors', 'four'],
    ['an impossible date', 'inspected-on', '2026-02-30'],
    ['a choice that does not exist', 'fire-exit', 'sideways'],
  ])('rejects %s', (_name, fieldId, value) => {
    expect(checkAgainstForm(operation({ fieldId, value }), form)).toBe('wrong_answer_type');
  });

  it('refuses an edit that claims to replace itself', () => {
    const strange = operation({ parents: ['device-aaaa:1'] });
    expect(checkAgainstForm(strange, form)).toBe('replaces_itself');
  });

  it('names an unknown field or form version', () => {
    expect(checkAgainstForm(operation({ fieldId: 'roof' }), form)).toBe('unknown_field');
    expect(checkAgainstForm(operation(), undefined)).toBe('unknown_form_version');
  });
});

describe('the shape of an operation', () => {
  it.each([
    ['a sequence number of zero', { opId: 'device-aaaa:0' }],
    ['very long text', { value: 'x'.repeat(2001) }],
    ['a blank author', { author: '  ' }],
    ['an infinite number', { value: Infinity }],
  ])('refuses %s', (_name, changes) => {
    expect(operationSchema.safeParse({ ...operation(), ...changes }).success).toBe(false);
  });
});
