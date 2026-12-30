import {
  maxChanges,
  maxChoices,
  maxFields,
  type Choice,
  type Field,
  type FormChange,
  type FormVersion,
} from './form';

export type ChangeResult = { fields: Field[] } | { problem: string };

/**
 * Applies changes one after another to the newest form, or says why one cannot be applied.
 * The form editor and the server both use this, so they always agree on what is allowed.
 */
export function changeForm(forms: FormVersion[], changes: FormChange[]): ChangeResult {
  if (changes.length > maxChanges) {
    return { problem: `Publish these first. One version can have at most ${maxChanges} changes.` };
  }
  let fields = forms.at(-1)?.fields ?? [];
  const usedIds = new Set(forms.flatMap((form) => form.fields.flatMap(idsIn)));

  for (const change of changes) {
    const result = applyOne(fields, change, usedIds);
    if ('problem' in result) return result;
    fields = result.fields;
    for (const id of fields.flatMap(idsIn)) usedIds.add(id);
  }

  if (fields.length === 0) return { problem: 'A form needs at least one question.' };
  if (fields.length > maxFields)
    return { problem: `A form can have at most ${maxFields} questions.` };
  return { fields };
}

/** A question's own ID and its choices. Choice IDs only have to be unique within their question. */
function idsIn(field: Field): string[] {
  return [field.id, ...field.choices.map((choice) => `${field.id}/${choice.id}`)];
}

function applyOne(fields: Field[], change: FormChange, usedIds: Set<string>): ChangeResult {
  if (change.kind === 'add') return addField(fields, change.field, usedIds);

  const field = fields.find((candidate) => candidate.id === change.fieldId);
  if (!field) return { problem: 'A question you changed is no longer in the form.' };
  const replaceWith = (...newer: Field[]): ChangeResult => ({
    fields: fields.flatMap((candidate) => (candidate === field ? newer : [candidate])),
  });

  switch (change.kind) {
    case 'rename':
      return replaceWith({ ...field, label: change.label });

    case 'remove':
      return replaceWith();

    case 'split': {
      const [first, second] = change.into;
      if (field.type !== 'text')
        return { problem: `Only text can be split, not "${field.label}".` };
      if (first.id === second.id || usedIds.has(first.id) || usedIds.has(second.id)) {
        return { problem: 'Each new question needs its own new ID.' };
      }
      return replaceWith({ ...field, ...first }, { ...field, ...second });
    }

    case 'replace-choices': {
      const problem = checkChoices(field, change, usedIds);
      return problem ? { problem } : replaceWith({ ...field, choices: change.choices });
    }
  }
}

function addField(fields: Field[], field: Field, usedIds: Set<string>): ChangeResult {
  if (usedIds.has(field.id)) return { problem: 'Each new question needs its own new ID.' };
  if (field.type === 'choice' && field.choices.length === 0) {
    return { problem: `Give "${field.label}" at least one choice.` };
  }
  const problem = checkChoiceList(field, field.choices);
  return problem ? { problem } : { fields: [...fields, field] };
}

/** Two choices with the same words would look like the same answer when people disagree. */
function checkChoiceList({ label }: Field, choices: Choice[]): string | null {
  if (choices.length > maxChoices) return `"${label}" can have at most ${maxChoices} choices.`;
  const words = choices.map((choice) => choice.label.trim().toLowerCase());
  return hasRepeats(choices.map(({ id }) => id)) || hasRepeats(words)
    ? `Two choices in "${label}" are the same.`
    : null;
}

function checkChoices(
  field: Field,
  { choices, retired }: Extract<FormChange, { kind: 'replace-choices' }>,
  usedIds: Set<string>,
): string | null {
  if (field.type !== 'choice') return `"${field.label}" does not have choices.`;
  const kept = new Set(choices.map((choice) => choice.id));
  const problem = checkChoiceList(field, choices);
  if (problem) return problem;

  const current = new Map(field.choices.map((choice) => [choice.id, choice.label]));
  // Old answers point at the choice, so new words would change what people already said.
  const reworded = choices.find(({ id, label }) => current.has(id) && current.get(id) !== label);
  if (reworded) return `Add "${reworded.label}" as a new choice, and retire the old one.`;
  if (choices.some(({ id }) => !current.has(id) && usedIds.has(`${field.id}/${id}`))) {
    return 'Each new choice needs its own new ID.';
  }

  for (const old of field.choices) {
    if (kept.has(old.id)) continue;
    if (!Object.hasOwn(retired, old.id)) return `Say what happens to "${old.label}".`;
    const target = retired[old.id];
    if (typeof target === 'string' && !kept.has(target)) {
      return `"${old.label}" points to a choice that does not exist.`;
    }
  }
  return null;
}

function hasRepeats(values: string[]): boolean {
  return new Set(values).size !== values.length;
}
