import type { Field, FormVersion } from './form';
import { compareText, distinctValues, findCurrent, sortHistory, type Edit } from './merge';
import type { Answer, Operation } from './operation';

export type FieldAnswer = {
  field: Field;
  status: 'empty' | 'answered' | 'conflict';
  /** The settled answer. Always null during a conflict. */
  value: Answer;
  /** The edits nobody has replaced yet. More than one different value means a conflict. */
  current: Edit[];
  /** Every edit to this field, oldest first. */
  history: Edit[];
};

export type InspectionRecord = {
  recordId: string;
  title: string;
  answers: FieldAnswer[];
  missing: Field[];
  /** Answers that a person has to settle, because the app will not guess. */
  needsPerson: FieldAnswer[];
};

/** Turns a pile of operations into the records a person sees, most recently edited first. */
export function buildRecords(operations: Operation[], form: FormVersion): InspectionRecord[] {
  return [...groupBy(operations, (operation) => operation.recordId)]
    .map(([recordId, own]) => ({
      record: buildRecord(recordId, own, form),
      edited: lastSaved(own),
    }))
    .sort(
      (first, second) =>
        compareText(second.edited, first.edited) ||
        compareText(first.record.recordId, second.record.recordId),
    )
    .map(({ record }) => record);
}

function buildRecord(
  recordId: string,
  operations: Operation[],
  form: FormVersion,
): InspectionRecord {
  const byField = groupBy(operations, (operation) => operation.fieldId);
  const answers = form.fields.map((field) => answerField(field, byField.get(field.id) ?? []));

  return {
    recordId,
    answers,
    title: chooseTitle(answers),
    missing: answers
      .filter((answer) => answer.field.required && answer.status === 'empty')
      .map((answer) => answer.field),
    needsPerson: answers.filter((answer) => answer.status === 'conflict'),
  };
}

function answerField(field: Field, edits: Edit[]): FieldAnswer {
  const current = findCurrent(edits);
  const values = distinctValues(current);
  const conflict = values.length > 1;
  const value = conflict ? null : (values[0] ?? null);

  return {
    field,
    value,
    current,
    history: sortHistory(edits),
    status: conflict ? 'conflict' : value === null ? 'empty' : 'answered',
  };
}

function chooseTitle(answers: FieldAnswer[]): string {
  const answer = answers.find(({ field }) => field.type === 'text');
  const values = answer ? distinctValues(answer.current).filter((value) => value !== null) : [];
  return values.join(' / ') || 'Untitled inspection';
}

function lastSaved(operations: Operation[]): string {
  return operations.reduce((last, { savedAt }) => (savedAt > last ? savedAt : last), '');
}

function groupBy<Item>(items: Item[], keyOf: (item: Item) => string): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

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
