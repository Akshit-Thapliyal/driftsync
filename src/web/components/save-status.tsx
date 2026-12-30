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
  refused,
}: {
  connection: Connection;
  waiting: number;
  refused: number;
}) {
  const answers = countAnswers(waiting);
  const held = waiting > 0 ? `${answers} on this device` : 'nothing waiting';
  const text = {
    checking: waiting > 0 ? `Syncing ${answers}` : 'Checking for changes',
    'up-to-date': describeRest(waiting, refused),
    offline: `Offline, ${held}`,
    trouble: `The server has a problem, ${held}`,
    'no-access': 'No access',
    'no-storage': 'Storage is blocked',
  }[connection];

  return (
    <p className={waiting + refused > 0 ? 'connection waiting' : 'connection'} role="status">
      {text}
    </p>
  );
}

/** The last sync worked, but another tab may have saved since, or the server refused something. */
function describeRest(waiting: number, refused: number): string {
  if (waiting > 0) return `${countAnswers(waiting)} on this device`;
  if (refused > 0) return `${countAnswers(refused)} not synced`;
  return 'Everything is synced';
}

function countAnswers(count: number): string {
  return `${count} ${count === 1 ? 'answer' : 'answers'}`;
}
