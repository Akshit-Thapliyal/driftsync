import type { Field } from './form';
import type { Answer } from './operation';

/** Turns a stored answer into what a person reads. */
export function describeAnswer(value: Answer, field: Field): string {
  if (value === null) return 'Not answered';
  if (field.type === 'choice') {
    return field.choices.find((choice) => choice.id === value)?.label ?? String(value);
  }
  if (field.type === 'date') {
    const date = new Date(`${value}T00:00:00Z`);
    return date.toLocaleDateString('en-GB', { dateStyle: 'medium', timeZone: 'UTC' });
  }
  return String(value);
}
