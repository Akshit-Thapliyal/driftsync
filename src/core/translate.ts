import { describeAnswer } from './answers';
import type { FormChange, FormVersion } from './form';
import type { Edit } from './merge';
import type { Answer, Operation } from './operation';

export type Placement =
  /** Fits the newest form. */
  | 'placed'
  /** Belongs to a question in the newest form, but a person must say how. */
  | 'review'
  /** The question was removed. Kept and shown, but there is nothing to decide. */
  | 'archived';

/** What one operation means in the newest form. One old edit can have two effects after a split. */
export type Effect = Edit & {
  fieldId: string;
  placement: Placement;
  /** Why a person is needed. */
  reason: string;
  /** The question and answer exactly as the author saw them. */
  original: { question: string; answer: string };
};

type Meaning = Pick<Effect, 'fieldId' | 'value' | 'placement' | 'reason'>;

/**
 * Carries an old edit forward, one form version at a time, until it fits the newest form.
 * The stored operation is never changed, so a mistake here can be fixed and everything recalculated.
 */
export function translate(operation: Operation, forms: FormVersion[]): Effect[] {
  const { opId, parents, author, savedAt, formVersion, fieldId, value } = operation;
  const writtenOn = forms.find((form) => form.version === formVersion);
  const field = writtenOn?.fields.find((candidate) => candidate.id === fieldId);
  const original = {
    question: field?.label ?? fieldId,
    answer: field ? describeAnswer(value, field) : String(value),
  };

  const later = forms
    .filter((form) => form.version > formVersion)
    .sort((first, second) => first.version - second.version)
    .flatMap((form) => form.changes);
  const start: Meaning[] = [{ fieldId, value, placement: 'placed', reason: '' }];
  const meanings = later.reduce(
    (current, change) => current.flatMap((meaning) => carryOver(meaning, change)),
    start,
  );

  return meanings.map((meaning) => ({
    ...meaning,
    opId,
    parents,
    author,
    savedAt,
    formVersion,
    original,
  }));
}

/** What one form change does to one answer. */
function carryOver(meaning: Meaning, change: FormChange): Meaning[] {
  // Renames need nothing, because answers point at a question's ID and not its label.
  if (change.kind === 'add' || change.kind === 'rename') return [meaning];
  if (change.fieldId !== meaning.fieldId || meaning.placement === 'archived') return [meaning];

  switch (change.kind) {
    case 'remove':
      return [{ ...meaning, placement: 'archived' }];

    case 'split': {
      const [first, second] = change.into;
      if (meaning.placement === 'review' || meaning.value === null) {
        return [
          { ...meaning, fieldId: first.id },
          { ...meaning, fieldId: second.id },
        ];
      }
      const parts = splitAtFirstSpace(meaning.value);
      if (!parts) {
        const reason = `There was no space to divide it into ${first.label} and ${second.label}.`;
        return [needsPerson(first.id, reason), needsPerson(second.id, reason)];
      }
      return [
        { ...meaning, fieldId: first.id, value: parts[0] },
        { ...meaning, fieldId: second.id, value: parts[1] },
      ];
    }

    case 'replace-choices': {
      if (meaning.placement === 'review' || meaning.value === null) return [meaning];
      const chosen = String(meaning.value);
      if (change.choices.some((choice) => choice.id === chosen)) return [meaning];
      const replacement = change.retired[chosen] ?? null;
      return replacement === null
        ? [needsPerson(meaning.fieldId, 'This choice was replaced, and more than one could fit.')]
        : [{ ...meaning, value: replacement }];
    }
  }
}

function needsPerson(fieldId: string, reason: string): Meaning {
  return { fieldId, value: null, placement: 'review', reason };
}

function splitAtFirstSpace(value: Answer): [string, string] | null {
  const match = /^(\S+)\s+(\S.*)$/s.exec(String(value).trim());
  return match?.[1] && match[2] ? [match[1], match[2]] : null;
}
