import { Link, useParams } from 'react-router';
import { describeAnswer } from '../../core/records';
import { Message } from '../components/message';
import { Status } from '../components/status';
import { useProject } from '../project-data';

export function RecordScreen() {
  const { recordId } = useParams();
  const { form, membership, records } = useProject();
  const record = records.find((candidate) => candidate.recordId === recordId);
  const base = `/p/${membership.projectId}`;

  if (!record) {
    return (
      <Message
        title="This inspection is not here"
        link={{ to: base, label: 'See all inspections' }}
      >
        It may not have reached the server yet.
      </Message>
    );
  }

  return (
    <article>
      <Link className="back" to={base}>
        All inspections
      </Link>
      <header className="detail-head">
        <h1>{record.title}</h1>
        {record.missing.length > 0 && <Status tone="plain">Incomplete</Status>}
      </header>
      <dl className="answers">
        {form.fields.map((field) => {
          const value = record.answers.get(field.id) ?? null;
          return (
            <div key={field.id}>
              <dt>{field.label}</dt>
              <dd>
                <span className={value === null ? 'value empty' : 'value'}>
                  {describeAnswer(value, field)}
                </span>
                {value === null ? (
                  field.required && <Status tone="plain">Needed</Status>
                ) : (
                  <Status tone="synced">Synced</Status>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}

export function NoRecordChosen() {
  const { membership, records } = useProject();
  return (
    <Message
      title={records.length === 0 ? 'Record your first building' : 'Choose an inspection'}
      link={{ to: `/p/${membership.projectId}/new`, label: 'New inspection' }}
    >
      {records.length === 0
        ? 'Each inspection holds one visit to one building.'
        : 'Pick one from the list, or add another.'}
    </Message>
  );
}
