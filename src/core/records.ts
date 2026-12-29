import type { Field, FormVersion } from './form';
import type { Answer, Operation } from './operation';

export type InspectionRecord = {
  recordId: string;
  title: string;
  answers: Map<string, Answer>;
  missing: Field[];
};

/** Turns a pile of operations into the records a person sees, newest record first. */
export function buildRecords(operations: Operation[], form: FormVersion): InspectionRecord[] {
  const answersByRecord = new Map<string, Map<string, Answer>>();
  for (const operation of operations) {
    const answers = answersByRecord.get(operation.recordId) ?? new Map<string, Answer>();
    answers.set(operation.fieldId, operation.value);
    answersByRecord.set(operation.recordId, answers);
  }

  return [...answersByRecord]
    .map(([recordId, answers]) => ({
      recordId,
      answers,
      title: chooseTitle(answers, form),
      missing: form.fields.filter(
        (field) => field.required && (answers.get(field.id) ?? null) === null,
      ),
    }))
    .reverse();
}

function chooseTitle(answers: Map<string, Answer>, form: FormVersion): string {
  const titleField = form.fields.find((field) => field.type === 'text');
  const title = titleField && answers.get(titleField.id);
  return title ? String(title) : 'Untitled inspection';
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
