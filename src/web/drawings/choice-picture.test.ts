import { expect, test } from 'vitest';
import { firstFormFields } from '../../core/form';
import { hasPicture } from './choice-picture';

test('every fire exit answer on the starter form has a picture', () => {
  const choices = firstFormFields.find(({ id }) => id === 'fire-exit')?.choices ?? [];
  expect(choices).not.toHaveLength(0);
  expect(choices.filter(({ id }) => !hasPicture('fire-exit', id))).toEqual([]);
});

test('an answer without its own picture is shown as text', () => {
  expect(hasPicture('fire-exit', 'minor-damage')).toBe(false);
  expect(hasPicture('fire-exit', 'constructor')).toBe(false);
  expect(hasPicture('fire-exit', null)).toBe(false);
  expect(hasPicture('front-door', 'clear')).toBe(false);
});
