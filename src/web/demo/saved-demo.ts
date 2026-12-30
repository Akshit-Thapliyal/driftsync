import { z } from 'zod';
import type { Answer, Operation } from '../../core/operation';
import { createProject, syncWithServer } from '../server-connection';

export const people = ['Asha', 'Ravi', 'Head office'] as const;
export type Person = (typeof people)[number];

/** The demo this browser is in the middle of, so a refresh does not lose it. */
const savedDemoSchema = z.object({
  projectId: z.string(),
  headOfficeToken: z.string(),
  fieldToken: z.string(),
  guideStep: z.number(),
  offline: z.array(z.enum(people)),
});
export type SavedDemo = z.infer<typeof savedDemoSchema>;

export const sampleRecord = 'sample-lakeview';

const storageKey = 'driftsync.demo';

export function readDemo(): SavedDemo | null {
  try {
    return savedDemoSchema.parse(JSON.parse(localStorage.getItem(storageKey) ?? ''));
  } catch {
    return null;
  }
}

export function keepDemo(demo: SavedDemo): void {
  localStorage.setItem(storageKey, JSON.stringify(demo));
}

export function databaseName(projectId: string, person: Person): string {
  return `driftsync-demo-${projectId}-${person}`;
}

/** Makes a fresh project on the real server and fills it with invented inspections. */
export async function startDemo(): Promise<SavedDemo> {
  const { projectId, headOfficeToken, fieldToken } = await createProject('Demo', true);
  await syncWithServer(projectId, fieldToken, {
    operations: sampleEdits(new Date().toISOString()),
    afterPosition: 0,
    knownFormVersion: 0,
  });

  const last = readDemo();
  if (last) {
    for (const person of people) indexedDB.deleteDatabase(databaseName(last.projectId, person));
  }
  const demo = { projectId, headOfficeToken, fieldToken, guideStep: 0, offline: [] };
  keepDemo(demo);
  return demo;
}

function sampleEdits(savedAt: string): Operation[] {
  const answers: [recordId: string, fieldId: string, value: Answer][] = [
    ['sample-harbour-mill', 'site', 'Harbour Mill'],
    ['sample-harbour-mill', 'inspected-on', '2026-12-09'],
    ['sample-harbour-mill', 'contact', 'Dev Nair'],
    ['sample-harbour-mill', 'floors', 5],
    ['sample-harbour-mill', 'fire-exit', 'clear'],
    [sampleRecord, 'site', 'Lakeview School'],
    [sampleRecord, 'inspected-on', '2026-12-12'],
    [sampleRecord, 'contact', 'Meera Rao'],
    [sampleRecord, 'floors', 3],
    [sampleRecord, 'fire-exit', 'damaged'],
  ];
  return answers.map(([recordId, fieldId, value], index) => ({
    opId: `sample-data:${index + 1}`,
    recordId,
    fieldId,
    value,
    formVersion: 1,
    parents: [],
    author: 'Head office',
    savedAt,
  }));
}
