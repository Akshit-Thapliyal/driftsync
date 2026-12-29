import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { FormVersion } from '../core/form';
import type { Answer, Operation } from '../core/operation';
import { buildRecords, type InspectionRecord } from '../core/records';
import type { Membership } from './memberships';
import { readPerson } from './memberships';
import { syncWithServer } from './server-connection';

export type ProjectData = {
  membership: Membership;
  form: FormVersion;
  records: InspectionRecord[];
  createRecord(answers: Map<string, Answer>): Promise<string>;
};

export type LoadState =
  | { status: 'loading' }
  | { status: 'failed'; error: unknown; retry: () => void }
  | { status: 'ready'; data: ProjectData };

export const ProjectContext = createContext<ProjectData | null>(null);

export function useProject(): ProjectData {
  const data = useContext(ProjectContext);
  if (!data) throw new Error('useProject must be used inside a project screen.');
  return data;
}

/** Stage 1 keeps everything on the server. Stage 2 replaces this with on-device storage. */
export function useServerProject(membership: Membership): LoadState {
  const [log, setLog] = useState<{ operations: Operation[]; form: FormVersion } | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setLog(await readWholeLog(membership));
    } catch (problem) {
      setError(problem);
    }
  }, [membership]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading is the point
    void load();
  }, [load]);

  const data = useMemo<ProjectData | null>(() => {
    if (!log) return null;
    return {
      membership,
      form: log.form,
      records: buildRecords(log.operations, log.form),
      async createRecord(answers) {
        const recordId = crypto.randomUUID();
        const deviceId = crypto.randomUUID();
        const operations = [...answers].map(([fieldId, value], index) => ({
          opId: `${deviceId}:${index + 1}`,
          recordId,
          fieldId,
          value,
          formVersion: log.form.version,
          parents: [],
          author: readPerson(),
          savedAt: new Date().toISOString(),
        }));
        const response = await syncWithServer(membership.projectId, membership.token, {
          operations,
          afterPosition: 0,
          knownFormVersion: 0,
        });
        if (response.results.some((result) => result.outcome === 'rejected')) {
          throw new Error('The server could not accept one of these answers.');
        }
        await load();
        return recordId;
      },
    };
  }, [log, membership, load]);

  if (data) return { status: 'ready', data };
  if (error) return { status: 'failed', error, retry: () => void load() };
  return { status: 'loading' };
}

async function readWholeLog({ projectId, token }: Membership) {
  const operations: Operation[] = [];
  let form: FormVersion | undefined;
  let afterPosition = 0;
  let hasMore = true;

  while (hasMore) {
    const page = await syncWithServer(projectId, token, {
      operations: [],
      afterPosition,
      knownFormVersion: form?.version ?? 0,
    });
    operations.push(...page.operations);
    form = page.forms.at(-1) ?? form;
    afterPosition = page.nextPosition;
    hasMore = page.hasMore;
  }

  if (!form) throw new Error('This project has no form.');
  return { operations, form };
}
