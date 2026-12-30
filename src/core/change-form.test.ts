import { expect, it } from 'vitest';
import { formV1 } from '../simulator/fixtures';
import { changeForm } from './change-form';
import type { FormChange } from './form';

function askWith(...labels: string[]): FormChange {
  const choices = labels.map((label, index) => ({ id: `choice-${index}`, label }));
  const field = { id: 'extra', label: 'Doors', type: 'choice' as const, required: false, choices };
  return { kind: 'add', field };
}

it('says so when a question has too many choices', () => {
  const labels = Array.from({ length: 21 }, (_, index) => `Choice ${index}`);
  expect(changeForm([formV1], [askWith(...labels)])).toEqual({
    problem: '"Doors" can have at most 20 choices.',
  });
  expect(changeForm([formV1], [askWith(...labels.slice(1))])).toHaveProperty('fields');
});

it('refuses two choices with the same words, because they would look like one answer', () => {
  const problem = 'Two choices in "Doors" are the same.';
  expect(changeForm([formV1], [askWith('Open', 'open ')])).toEqual({ problem });

  const same = [
    { id: 'clear', label: 'Clear' },
    { id: 'clear-2', label: 'Clear' },
  ];
  const retired = { blocked: null, damaged: null };
  const change: FormChange = {
    kind: 'replace-choices',
    fieldId: 'fire-exit',
    choices: same,
    retired,
  };
  expect(changeForm([formV1], [change])).toEqual({
    problem: 'Two choices in "Fire exit" are the same.',
  });
});

it('limits how many changes one version can bring', () => {
  const rename: FormChange = { kind: 'rename', fieldId: 'site', label: 'Building' };
  expect(changeForm([formV1], Array<FormChange>(51).fill(rename))).toHaveProperty('problem');
});
