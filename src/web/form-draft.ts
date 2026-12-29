import { useState } from 'react';
import { z } from 'zod';
import { changeForm } from '../core/change-form';
import { formChangeSchema, type FormChange, type FormVersion } from '../core/form';
import type { Operation } from '../core/operation';
import { buildRecords, type InspectionRecord } from '../core/records';

const draftSchema = z.array(formChangeSchema);

/**
 * Unpublished form changes. They are kept in this browser until published or undone,
 * so closing the page or losing a race with another publisher does not lose the work.
 */
export function useFormDraft(projectId: string) {
  const key = `driftsync.draft.${projectId}`;
  const [changes, setChanges] = useState(() => readDraft(key));

  function update(next: FormChange[]) {
    localStorage.setItem(key, JSON.stringify(next));
    setChanges(next);
  }

  return {
    changes,
    add: (change: FormChange) => update([...changes, change]),
    undoLast: () => update(changes.slice(0, -1)),
    clear: () => update([]),
  };
}

function readDraft(key: string): FormChange[] {
  try {
    return draftSchema.parse(JSON.parse(localStorage.getItem(key) ?? '[]'));
  } catch {
    return [];
  }
}

export type Impact = { records: number; needsPerson: number; archived: number; incomplete: number };

/** Tries the draft on the inspections stored here and counts what would change for people. */
export function measureImpact(
  operations: Operation[],
  forms: FormVersion[],
  changes: FormChange[],
): Impact | null {
  const result = changeForm(forms, changes);
  if ('problem' in result) return null;

  const draft = {
    version: (forms.at(-1)?.version ?? 0) + 1,
    fields: result.fields,
    changes,
    publishedAt: '',
  };
  const before = buildRecords(operations, forms);
  const after = buildRecords(operations, [...forms, draft]);
  const added = (count: (record: InspectionRecord) => number) =>
    sum(after.map(count)) - sum(before.map(count));

  return {
    records: after.length,
    needsPerson: added((record) => record.needsPerson.length),
    archived: added((record) => record.archived.length),
    incomplete: added((record) => (record.missing.length > 0 ? 1 : 0)),
  };
}

function sum(numbers: number[]): number {
  return numbers.reduce((total, number) => total + number, 0);
}

export function describeChange(
  change: FormChange,
  forms: FormVersion[],
  earlier: FormChange[],
): string {
  if (change.kind === 'add') return `Add “${change.field.label}”`;

  // Look the label up as it was just before this change.
  const result = changeForm(forms, earlier);
  const fields = 'fields' in result ? result.fields : [];
  const label = fields.find((field) => field.id === change.fieldId)?.label ?? 'a removed question';
  switch (change.kind) {
    case 'rename':
      return `Rename “${label}” to “${change.label}”`;
    case 'remove':
      return `Remove “${label}”`;
    case 'split':
      return `Split “${label}” into “${change.into[0].label}” and “${change.into[1].label}”`;
    case 'replace-choices':
      return `Change the choices of “${label}”`;
  }
}
