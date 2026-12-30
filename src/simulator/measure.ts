import { buildRecords } from '../core/records';
import type { FormVersion } from '../core/form';
import type { Operation } from '../core/operation';
import { formV1, operation } from './fixtures';

/** Times how long it takes to work out every screen's answers from 10,000 edits. */
const edits = 10_000;
const editsPerInspection = 50;
const rounds = 20;

const forms = makeForms();
const operations = makeOperations();

buildRecords(operations, forms); // The first run also compiles the code, so it is not counted.
const times = Array.from({ length: rounds }, () => {
  const startedAt = performance.now();
  buildRecords(operations, forms);
  return performance.now() - startedAt;
}).sort((first, second) => first - second);

const show = (ms: number | undefined) => `${(ms ?? 0).toFixed(1)} ms`;
console.log(`${edits} edits in ${edits / editsPerInspection} inspections, forms v1 to v3`);
console.log(
  `Middle of ${rounds} rounds: ${show(times[rounds / 2])}. Slowest: ${show(times.at(-1))}`,
);

/** Version 2 splits a question and version 3 retires a choice, so old edits need translating. */
function makeForms(): FormVersion[] {
  const split = [
    { id: 'first-name', label: 'First name' },
    { id: 'last-name', label: 'Last name' },
  ] as const;
  const v2Fields = formV1.fields.flatMap((field) =>
    field.id === 'contact' ? split.map((half) => ({ ...field, ...half })) : [field],
  );
  const choices = [
    { id: 'clear', label: 'Clear' },
    { id: 'unusable', label: 'Unusable' },
  ];
  const v3Fields = v2Fields.map((field) =>
    field.id === 'fire-exit' ? { ...field, choices } : field,
  );
  const retired = { damaged: 'unusable', blocked: null };
  return [
    formV1,
    {
      ...formV1,
      version: 2,
      fields: v2Fields,
      changes: [{ kind: 'split', fieldId: 'contact', into: [split[0], split[1]] }],
    },
    {
      ...formV1,
      version: 3,
      fields: v3Fields,
      changes: [{ kind: 'replace-choices', fieldId: 'fire-exit', choices, retired }],
    },
  ];
}

/** Five questions edited in turn by two people, who see each other's last edit half of the time. */
function makeOperations(): Operation[] {
  const values = [
    ['site', 'Harbour Mill'],
    ['contact', 'Meera Rao'],
    ['fire-exit', 'blocked'],
    ['inspected-on', '2026-12-09'],
    ['notes', 'Checked the stairs and both doors.'],
  ] as const;
  return Array.from({ length: edits }, (_, index) => {
    const [fieldId, value] = values[index % values.length] ?? values[0];
    const isFirst = index % editsPerInspection < values.length;
    const sawTheLast = index % 2 === 0;
    return operation(`device-aaaa:${index + 1}`, {
      recordId: `inspection-${Math.floor(index / editsPerInspection)}`,
      fieldId,
      value,
      parents: isFirst || !sawTheLast ? [] : [`device-aaaa:${index + 1 - values.length}`],
    });
  });
}
