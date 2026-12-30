import { useState } from 'react';
import { AnswerRow } from '../components/answer-row';
import { RefusedAnswers } from '../components/notices';
import { projectLink } from '../memberships';
import { ProjectContext, type ProjectData } from '../project-data';
import { explain } from '../server-connection';

type Props = {
  data: ProjectData;
  look: boolean;
  /** False until the guide gets there. */
  canSplit: boolean;
  onSplit: () => Promise<void>;
};

export function HeadOfficePanel({ data, look, canSplit, onSplit }: Props) {
  const { form, membership, records } = data;
  const [problem, setProblem] = useState('');
  const [working, setWorking] = useState(false);
  const undecided = records.flatMap(({ recordId, title, needsPerson }) =>
    needsPerson.map((answer) => ({ recordId, title, answer })),
  );
  const isSplit = !form.fields.some(({ id }) => id === 'contact');

  async function split() {
    setWorking(true);
    setProblem('');
    try {
      await onSplit();
    } catch (error) {
      setProblem(explain(error));
    }
    setWorking(false);
  }

  return (
    <section className={`unit head-office ${look ? 'look' : ''}`} aria-label="Head office">
      <header className="unit-head">
        <h2>Head office</h2>
        <span className="mono">Form v{form.version}</span>
      </header>
      <ProjectContext value={data}>
        <div className="unit-body head-office-body">
          <div>
            <RefusedAnswers />
            <h3>Answers to settle</h3>
            {undecided.length === 0 && (
              <p className="soft">None right now. They appear here when two people disagree.</p>
            )}
            {undecided.map(({ recordId, title, answer }) => (
              <div key={`${recordId}/${answer.field.id}`}>
                <p>{title}</p>
                <dl className="answers">
                  <AnswerRow recordId={recordId} answer={answer} />
                </dl>
              </div>
            ))}
          </div>
          <div className="demo-form">
            <h3>The form</h3>
            <ul>
              {form.fields.map(({ id, label }) => (
                <li key={id}>{label}</li>
              ))}
            </ul>
            {canSplit && !isSplit && (
              <button
                className="button"
                type="button"
                disabled={working}
                onClick={() => void split()}
              >
                {working ? 'Publishing…' : 'Split “Site contact” in two'}
              </button>
            )}
            <p className="problem" role="alert">
              {problem}
            </p>
            <a
              href={projectLink(membership.projectId, membership.token)}
              target="_blank"
              rel="noreferrer"
            >
              Open this project in the full app
            </a>
          </div>
        </div>
      </ProjectContext>
    </section>
  );
}
