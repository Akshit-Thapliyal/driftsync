import type { FormChange, FormVersion } from '../core/form';
import type { Answer, Operation } from '../core/operation';
import type { InspectionRecord } from '../core/records';
import { editKey, type Witness } from './witness';

/** What one written answer should mean in the newest form. */
type Meaning = { question: string; value: Answer; state: 'answer' | 'ask' | 'archived' };

/** What a question should show, or does show, as text that is easy to compare. */
type Shown = Map<string, string>;

/**
 * Works out from the witness's notes what every question should show.
 * It repeats the rules of translating and merging in its own way, and shares no code with them.
 * A mistake would have to be made twice, in the same way, to go unnoticed.
 */
export function expectAnswers(witness: Witness, forms: FormVersion[]): Shown {
  const edits = [...witness.written]
    .filter(([key]) => !witness.shownAsRefused.has(key))
    .flatMap(([key, { operation, seen }]) =>
      meaningsOf(operation, forms).map((meaning) => ({ ...meaning, key, operation, seen })),
    );

  const byPlace = new Map<string, typeof edits>();
  for (const edit of edits) {
    const place = `${edit.operation.recordId}/${edit.question}`;
    byPlace.set(place, [...(byPlace.get(place) ?? []), edit]);
  }

  return new Map(
    [...byPlace].map(([place, own]) => {
      const left = own.filter((edit) => !own.some((other) => other.seen.has(edit.key)));
      return [place, summarise(left)];
    }),
  );
}

/** The same summary, made from what the app really shows. */
export function readAnswers(records: InspectionRecord[]): Shown {
  const states = { placed: 'answer', review: 'ask', archived: 'archived' } as const;
  return new Map(
    records.flatMap(({ recordId, answers, archived }) =>
      [...answers, ...archived]
        .filter((answer) => answer.history.length > 0)
        .map(({ field, status, value, current }) => {
          const parts = current.map((effect) =>
            describe(editKey(effect), effect.value, states[effect.placement]),
          );
          return [`${recordId}/${field.id}`, combine(status, value, parts)] as const;
        }),
    ),
  );
}

function summarise(edits: (Meaning & { key: string })[]): string {
  const values = new Set(edits.map((edit) => edit.value));
  const [only = null] = values;
  const parts = edits.map((edit) => describe(edit.key, edit.value, edit.state));

  if (edits.some((edit) => edit.state === 'ask')) return combine('review', null, parts);
  if (values.size > 1) return combine('conflict', null, parts);
  return combine(only === null ? 'empty' : 'answered', only, parts);
}

function combine(status: string, value: Answer, parts: string[]): string {
  return `${status} ${JSON.stringify(value)} from ${parts.sort().join(', ')}`;
}

function describe(key: string, value: Answer, state: Meaning['state']): string {
  return `${key}: ${state} ${JSON.stringify(value)}`;
}

function meaningsOf(operation: Operation, forms: FormVersion[]): Meaning[] {
  let meanings: Meaning[] = [
    { question: operation.fieldId, value: operation.value, state: 'answer' },
  ];
  for (const form of forms) {
    if (form.version <= operation.formVersion) continue;
    for (const change of form.changes) {
      meanings = meanings.flatMap((meaning) => after(change, meaning));
    }
  }
  return meanings;
}

function after(change: FormChange, meaning: Meaning): Meaning[] {
  const touched = 'fieldId' in change && change.fieldId === meaning.question;
  if (!touched || meaning.state === 'archived') return [meaning];

  if (change.kind === 'remove') return [{ ...meaning, state: 'archived' }];

  if (change.kind === 'split') {
    const [left, right] = change.into.map(({ id }) => id) as [string, string];
    if (meaning.state === 'ask' || meaning.value === null) {
      return [left, right].map((question) => ({ ...meaning, question }));
    }
    const text = String(meaning.value).trim();
    const space = text.search(/\s/);
    if (space === -1) {
      return [left, right].map((question) => ({ question, value: null, state: 'ask' }));
    }
    return [
      { ...meaning, question: left, value: text.slice(0, space) },
      { ...meaning, question: right, value: text.slice(space).trim() },
    ];
  }

  if (change.kind === 'replace-choices' && meaning.state === 'answer' && meaning.value !== null) {
    const chosen = String(meaning.value);
    const stillOffered = change.choices.map(({ id }) => id).includes(chosen);
    const successor = stillOffered ? chosen : change.retired[chosen];
    return [
      successor ? { ...meaning, value: successor } : { ...meaning, value: null, state: 'ask' },
    ];
  }
  return [meaning];
}
