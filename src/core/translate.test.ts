import { describe, expect, it } from 'vitest';
import { formV1, operation } from '../simulator/fixtures';
import { changeForm } from './change-form';
import type { Field, FormChange, FormVersion } from './form';
import { buildRecords, type FieldAnswer } from './records';

/** Publishes each group of changes as the next version. */
function publish(...versions: FormChange[][]): FormVersion[] {
  return versions.reduce<FormVersion[]>(
    (forms, changes) => {
      const result = changeForm(forms, changes);
      if ('problem' in result) throw new Error(result.problem);
      const next = { version: forms.length + 1, fields: result.fields, changes, publishedAt: '' };
      return [...forms, next];
    },
    [formV1],
  );
}

const splitContact: FormChange = {
  kind: 'split',
  fieldId: 'contact',
  into: [
    { id: 'first-name', label: 'First name' },
    { id: 'last-name', label: 'Last name' },
  ],
};
const replaceDamaged: Extract<FormChange, { kind: 'replace-choices' }> = {
  kind: 'replace-choices',
  fieldId: 'fire-exit',
  choices: [
    { id: 'clear', label: 'Clear' },
    { id: 'minor', label: 'Minor damage' },
    { id: 'major', label: 'Major damage' },
  ],
  retired: { damaged: null, blocked: 'major' },
};

function find(answers: FieldAnswer[] | undefined, id: string): FieldAnswer {
  const answer = answers?.find(({ field }) => field.id === id);
  if (!answer) throw new Error(`No answer for ${id}`);
  return answer;
}

describe('the hard cases from SPEC.md', () => {
  it('v1 edits the full name while v2 edits the first name: only the first name conflicts', () => {
    const [record] = buildRecords(
      [
        operation('a:1', { fieldId: 'contact', value: 'M. Rao' }),
        operation('a:2', { fieldId: 'contact', value: 'Meera Rao', parents: ['a:1'] }),
        operation('b:1', {
          fieldId: 'first-name',
          value: 'Mira',
          parents: ['a:1'],
          formVersion: 2,
        }),
      ],
      publish([splitContact]),
    );
    const first = find(record?.answers, 'first-name');
    expect(first.status).toBe('conflict');
    expect(first.current.map(({ value }) => value)).toEqual(['Meera', 'Mira']);
    expect(find(record?.answers, 'last-name')).toMatchObject({ status: 'answered', value: 'Rao' });
  });

  it('a removed question keeps its answers, even one written later by an offline device', () => {
    const [record] = buildRecords(
      [
        operation('a:1', { fieldId: 'notes', value: 'Loose tile' }),
        operation('b:1', { fieldId: 'notes', value: 'Tile fixed', parents: ['a:1'] }),
      ],
      publish([{ kind: 'remove', fieldId: 'notes' }]),
    );
    expect(record?.needsPerson).toEqual([]);
    expect(find(record?.archived, 'notes')).toMatchObject({ value: 'Tile fixed' });
    expect(find(record?.archived, 'notes').field.label).toBe('Notes');
  });

  it('a choice that became two asks a person and shows the original', () => {
    const [record] = buildRecords(
      [operation('a:1', { fieldId: 'fire-exit', value: 'damaged' })],
      publish([replaceDamaged]),
    );
    const exit = find(record?.answers, 'fire-exit');
    expect(exit).toMatchObject({ status: 'review', value: null });
    expect(exit.current[0]?.original).toEqual({ question: 'Fire exit', answer: 'Damaged' });
    expect(record?.needsPerson).toEqual([exit]);
  });

  it('a wrong clock changes nothing', () => {
    const [record] = buildRecords(
      [
        operation('a:1', { value: 'Old', savedAt: '2031-01-01T00:00:00.000Z' }),
        operation('b:1', { value: 'New', parents: ['a:1'], savedAt: '2001-01-01T00:00:00.000Z' }),
      ],
      [formV1],
    );
    expect(find(record?.answers, 'site').value).toBe('New');
  });
});

describe('translating answers', () => {
  const answersAfter = (value: string | null, fieldId: string, ...versions: FormChange[][]) =>
    buildRecords([operation('a:1', { fieldId, value })], publish(...versions))[0];

  it.each([
    ['Meera Rao', 'Meera', 'Rao'],
    ['  Meera   de Souza Rao ', 'Meera', 'de Souza Rao'],
    ['मीरा राव', 'मीरा', 'राव'],
  ])('splits "%s" at the first space', (value, first, last) => {
    const record = answersAfter(value, 'contact', [splitContact]);
    expect(find(record?.answers, 'first-name').value).toBe(first);
    expect(find(record?.answers, 'last-name').value).toBe(last);
  });

  it('asks about both halves when there is nothing to split', () => {
    const record = answersAfter('Madonna', 'contact', [splitContact]);
    expect(record?.needsPerson.map(({ field }) => field.id)).toEqual(['first-name', 'last-name']);
    expect(record?.needsPerson[0]?.current[0]?.original.answer).toBe('Madonna');
  });

  it('settles one half without touching the other', () => {
    const [record] = buildRecords(
      [
        operation('a:1', { fieldId: 'contact', value: 'Madonna' }),
        operation('b:1', { fieldId: 'last-name', value: null, parents: ['a:1'], formVersion: 2 }),
      ],
      publish([splitContact]),
    );
    expect(record?.needsPerson.map(({ field }) => field.id)).toEqual(['first-name']);
    expect(find(record?.answers, 'last-name').status).toBe('empty');
  });

  it('maps a retired choice, keeps a surviving one and carries a cleared answer', () => {
    const exit = (value: string | null) =>
      find(answersAfter(value, 'fire-exit', [replaceDamaged])?.answers, 'fire-exit').value;
    expect([exit('blocked'), exit('clear'), exit(null)]).toEqual(['major', 'clear', null]);
  });

  it('needs no translation for a rename', () => {
    const record = answersAfter('Harbour Mill', 'site', [
      { kind: 'rename', fieldId: 'site', label: 'Building' },
    ]);
    expect(find(record?.answers, 'site')).toMatchObject({ value: 'Harbour Mill' });
    expect(find(record?.answers, 'site').field.label).toBe('Building');
  });

  it('marks old records incomplete when a needed question is added', () => {
    const roof: Field = { id: 'roof', label: 'Roof', type: 'text', required: true, choices: [] };
    const record = answersAfter('Harbour Mill', 'site', [{ kind: 'add', field: roof }]);
    expect(record?.missing.map(({ id }) => id)).toContain('roof');
  });

  it('carries an edit across several versions', () => {
    const record = answersAfter(
      'Meera Rao Iyer',
      'contact',
      [splitContact],
      [
        { kind: 'rename', fieldId: 'last-name', label: 'Family name' },
        {
          kind: 'split',
          fieldId: 'last-name',
          into: [
            { id: 'family-one', label: 'Family name 1' },
            { id: 'family-two', label: 'Family name 2' },
          ],
        },
      ],
      [{ kind: 'remove', fieldId: 'family-two' }],
    );
    expect(find(record?.answers, 'first-name').value).toBe('Meera');
    expect(find(record?.answers, 'family-one').value).toBe('Rao');
    expect(find(record?.archived, 'family-two').value).toBe('Iyer');
  });

  it('still asks after a later version changes the unsettled question again', () => {
    const record = answersAfter(
      'Madonna',
      'contact',
      [splitContact],
      [{ kind: 'remove', fieldId: 'last-name' }],
    );
    expect(record?.needsPerson.map(({ field }) => field.id)).toEqual(['first-name']);
    expect(find(record?.archived, 'last-name').current[0]?.original.answer).toBe('Madonna');
  });

  it('agrees when an old and a new edit mean the same thing', () => {
    const [record] = buildRecords(
      [
        operation('a:1', { fieldId: 'contact', value: 'Mira Rao' }),
        operation('b:1', { fieldId: 'first-name', value: 'Mira', formVersion: 2 }),
      ],
      publish([splitContact]),
    );
    expect(record?.needsPerson).toEqual([]);
  });
});

describe('refusing changes that make no sense', () => {
  it.each<[string, FormChange, string]>([
    ['a missing question', { kind: 'remove', fieldId: 'gone' }, 'no longer in the form'],
    ['splitting a number', { ...splitContact, fieldId: 'floors' }, 'Only text can be split'],
    [
      'reusing an ID',
      { kind: 'add', field: { ...(formV1.fields[0] as Field), label: 'Again' } },
      'its own new ID',
    ],
    [
      'a forgotten choice',
      { ...replaceDamaged, retired: { damaged: null } },
      'what happens to "Blocked"',
    ],
    [
      'a choice mapped to nothing real',
      { ...replaceDamaged, retired: { damaged: 'huge', blocked: null } },
      'does not exist',
    ],
  ])('%s', (_name, change, message) => {
    const result = changeForm([formV1], [change]);
    expect('problem' in result && result.problem).toContain(message);
  });

  it('never brings back a retired choice ID', () => {
    const forms = publish([replaceDamaged]);
    const bringBack: FormChange = {
      kind: 'replace-choices',
      fieldId: 'fire-exit',
      choices: [...replaceDamaged.choices, { id: 'damaged', label: 'Water damage' }],
      retired: {},
    };
    expect(changeForm(forms, [bringBack])).toMatchObject({ problem: expect.any(String) });
  });

  it('never leaves a form empty, and never brings back a removed ID', () => {
    const removeAll = formV1.fields.map(({ id }) => ({ kind: 'remove' as const, fieldId: id }));
    expect(changeForm([formV1], removeAll)).toMatchObject({ problem: expect.any(String) });
    const forms = publish([{ kind: 'remove', fieldId: 'notes' }]);
    const again = { kind: 'add' as const, field: formV1.fields.at(-1) as Field };
    expect(changeForm(forms, [again])).toMatchObject({ problem: expect.any(String) });
  });
});
