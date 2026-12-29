import type { Field, FormChange, FormVersion } from '../core/form';
import type { Random } from './random';

/** Makes up a sensible change to the newest form. */
export function inventChange(forms: FormVersion[], random: Random): FormChange {
  const fields = forms.at(-1)?.fields ?? [];
  // Unique, because the version number is different every time something is published.
  const id = (name: string) => `${name}-v${forms.length + 1}`;
  const texts = fields.filter((field) => field.type === 'text');
  const choices = fields.filter((field) => field.type === 'choice');

  const possible: (() => FormChange)[] = [
    () => ({ kind: 'rename', fieldId: random.pick(fields).id, label: `Renamed ${id('q')}` }),
    () => ({ kind: 'add', field: inventField(id('new'), random) }),
  ];
  if (fields.length > 3) {
    possible.push(() => ({ kind: 'remove', fieldId: random.pick(fields).id }));
  }
  if (texts.length > 0 && fields.length < 12) {
    possible.push(() => ({
      kind: 'split',
      fieldId: random.pick(texts).id,
      into: [
        { id: id('left'), label: `Left ${id('q')}` },
        { id: id('right'), label: `Right ${id('q')}` },
      ],
    }));
  }
  if (choices.length > 0) possible.push(() => replaceOneChoice(random.pick(choices), id, random));
  return random.pick(possible)();
}

function inventField(id: string, random: Random): Field {
  const type = random.pick(['text', 'number', 'choice'] as const);
  const choices = ['yes', 'no', 'unsure'].map((label) => ({ id: `${id}-${label}`, label }));
  return {
    id,
    label: `Question ${id}`,
    type,
    required: random.chance(0.5),
    choices: type === 'choice' ? choices : [],
  };
}

/** Retires one choice. Half the time the old answer maps to a new one, half the time nobody knows. */
function replaceOneChoice(field: Field, id: (name: string) => string, random: Random): FormChange {
  const old = random.pick(field.choices);
  const added = [
    { id: id('choice-a'), label: `Choice ${id('a')}` },
    { id: id('choice-b'), label: `Choice ${id('b')}` },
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

export function describeChange(change: FormChange): string {
  switch (change.kind) {
    case 'rename':
      return `${change.fieldId} renamed`;
    case 'add':
      return `${change.field.id} added`;
    case 'remove':
      return `${change.fieldId} removed`;
    case 'split':
      return `${change.fieldId} split in two`;
    case 'replace-choices':
      return `choices of ${change.fieldId} replaced`;
  }
}
