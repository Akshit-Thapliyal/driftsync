import { Link, NavLink } from 'react-router';
import { useProject } from '../project-data';

export function RecordList() {
  const { membership, records } = useProject();
  const base = `/p/${membership.projectId}`;

  return (
    <nav className="record-list" aria-label="Inspections">
      <div className="record-list-head">
        <h2>Inspections</h2>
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
                <b>{record.title}</b>
                <span>{record.missing.length > 0 ? 'Incomplete' : 'Complete'}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
