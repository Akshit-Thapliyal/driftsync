import { Link, NavLink } from 'react-router';
import { BuildingIcon } from '../drawings/building-icon';
import { recordStatus, useProject } from '../project-data';
import { SaveStatus } from './save-status';
import { UndecidedStatus } from './answer-row';

export function RecordList({ isMainHeading }: { isMainHeading: boolean }) {
  const Heading = isMainHeading ? 'h1' : 'h2';
  const { connection, contents, membership, records } = useProject();
  const base = `/p/${membership.projectId}`;

  return (
    <nav className="record-list" aria-label="Inspections">
      <div className="record-list-head">
        <Heading>Inspections</Heading>
        <Link className="button" to={`${base}/new`}>
          New
        </Link>
      </div>
      {records.length === 0 ? (
        <p className="soft padded">No inspections yet. Add the first one.</p>
      ) : (
        <ul className="rows">
          {records.map((record) => (
            <li key={record.recordId}>
              <NavLink to={`${base}/records/${record.recordId}`}>
                <BuildingIcon recordId={record.recordId} />
                <span className="row-words">
                  <b>{record.title}</b>
                  <span className="row-status">
                    <SaveStatus
                      status={recordStatus(record.recordId, contents)}
                      connection={connection}
                    />
                    {record.needsPerson[0] && (
                      <UndecidedStatus status={record.needsPerson[0].status} />
                    )}
                    {record.missing.length > 0 && 'Incomplete'}
                  </span>
                </span>
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
