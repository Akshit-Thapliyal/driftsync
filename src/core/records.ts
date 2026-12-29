import type { Field, FormVersion } from './form';
import { compareText, distinctValues, findCurrent, sortHistory } from './merge';
import type { Answer, Operation } from './operation';
import { translate, type Effect } from './translate';

export type FieldAnswer = {
  field: Field;
  status:
    | 'empty'
    | 'answered'
    /** People gave different answers without seeing each other's. */
    | 'conflict'
    /** An old answer does not fit this form, and the app will not guess. */
    | 'review';
  /** The settled answer. Always null when a person still has to decide. */
  value: Answer;
  /** The edits nobody has replaced yet. */
  current: Effect[];
  /** Every edit to this field, oldest first. */
  history: Effect[];
};

export type InspectionRecord = {
  recordId: string;
  title: string;
  answers: FieldAnswer[];
  /** Answers to questions that are no longer in the form. */
  archived: FieldAnswer[];
  missing: Field[];
  /** Answers that a person has to settle, because the app will not guess. */
  needsPerson: FieldAnswer[];
};

/**
 * Turns a pile of operations into the records a person sees, most recently edited first.
 * Every edit is first translated to the newest form, and only then compared with the others.
 */
export function buildRecords(operations: Operation[], forms: FormVersion[]): InspectionRecord[] {
  const newest = forms.at(-1);
  if (!newest) return [];

  return [...groupBy(operations, (operation) => operation.recordId)]
    .map(([recordId, own]) => ({
      record: buildRecord(recordId, own, forms, newest),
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
  forms: FormVersion[],
  newest: FormVersion,
): InspectionRecord {
  const effects = operations.flatMap((operation) => translate(operation, forms));
  const byField = groupBy(effects, (effect) => effect.fieldId);
  const answers = newest.fields.map((field) => answerField(field, byField.get(field.id) ?? []));

  // Anything left belongs to a removed question. Nothing is skipped without being shown.
  const inForm = new Set(newest.fields.map((field) => field.id));
  const archived = [...byField]
    .filter(([fieldId]) => !inForm.has(fieldId))
    .map(([fieldId, own]) => answerField(findOldField(fieldId, forms), own))
    .sort((first, second) => compareText(first.field.id, second.field.id));

  return {
    recordId,
    answers,
    archived,
    title: chooseTitle(answers),
    missing: answers
      .filter((answer) => answer.field.required && answer.status === 'empty')
      .map((answer) => answer.field),
    needsPerson: answers.filter(({ status }) => status === 'conflict' || status === 'review'),
  };
}

function answerField(field: Field, effects: Effect[]): FieldAnswer {
  const current = findCurrent(effects);
  const values = distinctValues(current);
  const value = values[0] ?? null;
  const shared = { field, current, history: sortHistory(effects) };

  if (current.some((effect) => effect.placement === 'review')) {
    return { ...shared, status: 'review', value: null };
  }
  if (values.length > 1) return { ...shared, status: 'conflict', value: null };
  return { ...shared, status: value === null ? 'empty' : 'answered', value };
}

function findOldField(fieldId: string, forms: FormVersion[]): Field {
  const last = forms.findLast((form) => form.fields.some((field) => field.id === fieldId));
  const field = last?.fields.find((candidate) => candidate.id === fieldId);
  return field ?? { id: fieldId, label: fieldId, type: 'text', required: false, choices: [] };
}

/** Uses the first text question, so a conflict there shows both names. */
function chooseTitle(answers: FieldAnswer[]): string {
  const answer = answers.find(({ field }) => field.type === 'text');
  const texts = (answer?.current ?? []).map((effect) =>
    effect.placement === 'review' ? effect.original.answer : effect.value,
  );
  return [...new Set(texts)].filter((text) => text !== null).join(' / ') || 'Untitled inspection';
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
