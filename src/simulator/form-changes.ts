import type { Field, FormChange, FormVersion } from '../core/form';
import type { Random } from './random';

/** Makes up a sensible change to the newest form. */
export function inventChange(forms: FormVersion[], random: Random): FormChange {
  const fields = forms.at(-1)?.fields ?? [];
  // Unique, because the version number is different every time something is published.
  const version = forms.length + 1;
  const id = (name: string) => `${name}-v${version}`;
  const texts = fields.filter((field) => field.type === 'text');
  const choices = fields.filter((field) => field.type === 'choice');

  const possible: (() => FormChange)[] = [
    () => {
      const field = random.pick(fields);
      return { kind: 'rename', fieldId: field.id, label: `${field.label} (reworded)` };
    },
    () => ({ kind: 'add', field: inventField(id('new'), `Extra question ${version}`, random) }),
  ];
  if (fields.length > 3) {
    possible.push(() => ({ kind: 'remove', fieldId: random.pick(fields).id }));
  }
  if (texts.length > 0 && fields.length < 12) {
    possible.push(() => {
      const field = random.pick(texts);
      return {
        kind: 'split',
        fieldId: field.id,
        into: [
          { id: id('left'), label: `${field.label}, part 1` },
          { id: id('right'), label: `${field.label}, part 2` },
        ],
      };
    });
  }
  if (choices.length > 0) possible.push(() => replaceOneChoice(random.pick(choices), id, random));
  return random.pick(possible)();
}

function inventField(id: string, label: string, random: Random): Field {
  const type = random.pick(['text', 'number', 'choice'] as const);
  const choices = ['Yes', 'No', 'Unsure'].map((choice) => ({
    id: `${id}-${choice.toLowerCase()}`,
    label: choice,
  }));
  return {
    id,
    label,
    type,
    required: random.chance(0.5),
    choices: type === 'choice' ? choices : [],
  };
}

/** Retires one choice. Half the time the old answer maps to a new one, half the time nobody knows. */
function replaceOneChoice(field: Field, id: (name: string) => string, random: Random): FormChange {
  const old = random.pick(field.choices);
  const added = [
    { id: id('choice-a'), label: `New choice ${id('a')}` },
    { id: id('choice-b'), label: `New choice ${id('b')}` },
  ];
  return {
    kind: 'replace-choices',
    fieldId: field.id,
    choices: [...field.choices.filter((choice) => choice !== old), ...added].slice(-6),
    retired: retireMissing(),
  };

  function retireMissing(): Record<string, string | null> {
    const target = random.chance(0.5) ? id('choice-a') : null;
    return Object.fromEntries(field.choices.map((choice) => [choice.id, target]));
  }
}

/** `fields` are the questions from before the change. */
export function describeChange(change: FormChange, fields: Field[]): string {
  const nameOf = (fieldId: string) =>
    `“${fields.find(({ id }) => id === fieldId)?.label ?? fieldId}”`;
  switch (change.kind) {
    case 'rename':
      return `${nameOf(change.fieldId)} is reworded`;
    case 'add':
      return `“${change.field.label}” is added`;
    case 'remove':
      return `${nameOf(change.fieldId)} is removed`;
    case 'split':
      return `${nameOf(change.fieldId)} is split in two`;
    case 'replace-choices':
      return `a choice of ${nameOf(change.fieldId)} is replaced`;
  }
}
