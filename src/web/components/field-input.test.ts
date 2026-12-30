import { expect, it } from 'vitest';
import type { Field } from '../../core/form';
import { textToAnswer } from './field-input';

const floors: Field = {
  id: 'floors',
  label: 'Floors',
  type: 'number',
  required: false,
  choices: [],
};

it.each([
  ['4', 4],
  [' 2.5 ', 2.5],
  ['-3', -3],
  ['123456789012345', 123456789012345],
  ['', null],
])('reads "%s" as a number', (text, value) => {
  expect(textToAnswer(text, floors)).toEqual({ value });
});

it.each(['0x1F', '1e5', 'four', '.', '9876543210987654321', '0.1234567890123456789'])(
  'refuses "%s" instead of quietly changing it',
  (text) => {
    expect(textToAnswer(text, floors)).toHaveProperty('problem');
  },
);
