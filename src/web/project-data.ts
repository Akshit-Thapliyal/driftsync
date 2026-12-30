import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import type { DeviceContents, RefusedOperation } from '../core/device-store';
import type { FormVersion } from '../core/form';
import type { Operation } from '../core/operation';
import { buildRecords, type InspectionRecord } from '../core/records';
import type { Membership } from './memberships';
import { syncWithServer } from './server-connection';
import { openSession, type Connection, type Session } from './session';

export type ProjectData = {
  membership: Membership;
  /** Written next to every answer saved here. */
  person: string;
  session: Session;
  connection: Connection;
  contents: DeviceContents;
  form: FormVersion;
  records: InspectionRecord[];
};

export const ProjectContext = createContext<ProjectData | null>(null);

export function useProject(): ProjectData {
  const data = useContext(ProjectContext);
  if (!data) throw new Error('useProject must be used inside a project screen.');
  return data;
}

type SessionView = { data: ProjectData | null; connection: Connection };

/** Opens this project's on-device data and keeps it in sync while the screen is open. */
export function useProjectSession(
  membership: Membership,
  person: string,
): SessionView & { session: Session | null } {
  const { projectId, token } = membership;
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const opened = openSession({
      databaseName: `driftsync-${projectId}`,
      send: (request) => syncWithServer(projectId, token, request),
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opened here so it can be closed
    setSession(opened);
    return () => opened.close();
  }, [projectId, token]);

  return { session, ...useSessionView(session, membership, person) };
}

/** What one device's data looks like to the person using it. */
export function useSessionView(
  session: Session | null,
  membership: Membership,
  person: string,
): SessionView {
  const state = useSyncExternalStore(session?.subscribe ?? never, session?.getState ?? noState);
  const contents = state?.contents ?? null;
  const connection = state?.connection ?? 'checking';

  const view = useMemo(() => {
    const form = contents?.forms.at(-1);
    return contents && form
      ? { contents, form, records: buildRecords(contents.operations, contents.forms) }
      : null;
  }, [contents]);

  const data = view && session ? { ...view, membership, person, session, connection } : null;
  return { data, connection };
}

const never = () => () => undefined;
const noState = () => null;

export type SavedStatus = 'waiting' | 'synced' | 'refused';

/** Has everything in this record reached the server? */
export function recordStatus(recordId: string, contents: DeviceContents): SavedStatus {
  if (refusedFor(recordId, contents).length > 0) return 'refused';
  const waiting = contents.operations.some(
    (operation) => operation.recordId === recordId && contents.waiting.has(operation.opId),
  );
  return waiting ? 'waiting' : 'synced';
}

export function refusedFor(recordId: string, contents: DeviceContents): RefusedOperation[] {
  return contents.refused.filter(({ operation }) => operation.recordId === recordId);
}

/** Names the inspection of a refused answer, even when nothing in it ever reached the server. */
export function titleWithRefused(recordId: string, contents: DeviceContents): string {
  const { operations, refused, forms } = contents;
  const all = [...operations, ...refused.map(({ operation }) => operation)];
  const titleFrom = (edits: Operation[]) =>
    buildRecords(
      edits.filter((edit) => edit.recordId === recordId),
      forms,
    )[0]?.title;
  return titleFrom(operations) ?? titleFrom(all) ?? 'Untitled inspection';
}

export function explainRefusal(reason: string): string {
  switch (reason) {
    case 'project_full':
      return 'This project has reached its size limit.';
    case 'id_already_used':
      return 'Another copy of this browser used the same ID. Enter the answer again to send it.';
    case 'unknown_form_version':
    case 'unknown_field':
      return 'The server does not have the form this was written on.';
    default:
      return 'The server could not accept this answer. Check it and enter it again.';
  }
}
