import { usePageTitle } from '../page-title';
import { Link, useParams } from 'react-router';
import { AnswerRow, ArchivedRow } from '../components/answer-row';
import { Message } from '../components/message';
import { Status } from '../components/status';
import { useProject } from '../project-data';

export function RecordScreen() {
  const { recordId = '' } = useParams();
  const { membership, records } = useProject();
  const record = records.find((candidate) => candidate.recordId === recordId);
  const base = `/p/${membership.projectId}`;
  usePageTitle(record?.title ?? 'Inspection not here');
  if (!record) return <RecordNotHere />;

  return (
    <article>
      <Link className="back" to={base}>
        All inspections
      </Link>
      <header className="detail-head">
        <h1>{record.title}</h1>
        <div className="actions">
          {record.missing.length > 0 && <Status tone="plain">Incomplete</Status>}
          <Link className="button" to={`${base}/records/${recordId}/edit`}>
            Edit
          </Link>
        </div>
      </header>

      <dl className="answers">
        {record.answers.map((answer) => (
          <AnswerRow key={answer.field.id} recordId={recordId} answer={answer} />
        ))}
      </dl>
      {record.archived.length > 0 && (
        <section className="archived" aria-labelledby="archived-title">
          <h2 id="archived-title">Archived answers</h2>
          <p className="soft">These questions are no longer in the form.</p>
          <dl className="answers">
            {record.archived.map((answer) => (
              <ArchivedRow key={answer.field.id} answer={answer} />
            ))}
          </dl>
        </section>
      )}
    </article>
  );
}

export function RecordNotHere() {
  const { membership } = useProject();
  return (
    <Message
      title="This inspection is not here"
      link={{ to: `/p/${membership.projectId}`, label: 'See all inspections' }}
    >
      It may still be on the device where it was written.
    </Message>
  );
}

export function NoRecordChosen() {
  const { membership, records } = useProject();
  usePageTitle('Inspections');
  return (
    <Message
      heading="h2"
      title={records.length === 0 ? 'Record your first building' : 'Choose an inspection'}
      link={{ to: `/p/${membership.projectId}/new`, label: 'New inspection' }}
    >
      {records.length === 0
        ? 'Each inspection holds one visit to one building.'
        : 'Pick one from the list, or add another.'}
    </Message>
  );
}
