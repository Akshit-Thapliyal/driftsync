import { usePageTitle } from '../page-title';
import { Link } from 'react-router';
import { AnswerRow } from '../components/answer-row';
import { Message } from '../components/message';
import { useProject } from '../project-data';

/** Everything the app refused to guess, in one place. */
export function ReviewScreen() {
  const { membership, records } = useProject();
  usePageTitle('Review');
  const base = `/p/${membership.projectId}`;
  const waiting = records.filter((record) => record.needsPerson.length > 0);

  if (waiting.length === 0) {
    return (
      <Message title="Nothing to review" link={{ to: base, label: 'See inspections' }}>
        Answers wait here when two people disagree, or when an old answer does not fit the new form.
      </Message>
    );
  }

  return (
    <>
      <header className="detail-head">
        <h1>Review</h1>
      </header>
      {waiting.map((record) => (
        <section key={record.recordId} className="review-record">
          <h2>
            <Link to={`${base}/records/${record.recordId}`}>{record.title}</Link>
          </h2>
          <dl className="answers">
            {record.needsPerson.map((answer) => (
              <AnswerRow key={answer.field.id} recordId={record.recordId} answer={answer} />
            ))}
          </dl>
        </section>
      ))}
    </>
  );
}
