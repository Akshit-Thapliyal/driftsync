import type { Connection } from '../session';
import type { SavedStatus } from '../project-data';
import { Status } from './status';

/** Says where an answer is right now. "Synced" always means the server confirmed it. */
export function SaveStatus({
  status,
  connection,
}: {
  status: SavedStatus;
  connection: Connection;
}) {
  if (status === 'refused') return <Status tone="alarm">Could not sync</Status>;
  if (status === 'synced') return <Status tone="synced">Synced</Status>;
  return <Status tone="local">{connection === 'checking' ? 'Syncing' : 'On this device'}</Status>;
}

export function ConnectionNote({
  connection,
  waiting,
}: {
  connection: Connection;
  waiting: number;
}) {
  const answers = `${waiting} ${waiting === 1 ? 'answer' : 'answers'}`;
  const held = waiting > 0 ? `${answers} on this device` : 'nothing waiting';
  const text = {
    checking: waiting > 0 ? `Syncing ${answers}` : 'Checking for changes',
    'up-to-date': 'Everything is synced',
    offline: `Offline, ${held}`,
    trouble: `The server has a problem, ${held}`,
    'no-access': 'No access',
  }[connection];

  return (
    <p className={waiting > 0 ? 'connection waiting' : 'connection'} role="status">
      {text}
    </p>
  );
}
