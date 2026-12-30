import { useState } from 'react';
import { Link } from 'react-router';
import { explain } from '../server-connection';
import { guideSteps } from './guide';

type Props = {
  step: number;
  missing: string | null;
  onDoStep: () => Promise<void>;
  onShow: () => void;
};

export function GuidePanel({ step, missing, onDoStep, onShow }: Props) {
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState('');
  const current = guideSteps[step];

  async function doStep() {
    setWorking(true);
    setProblem('');
    try {
      await onDoStep();
    } catch (error) {
      setProblem(explain(error));
    }
    setWorking(false);
  }

  return (
    <section className="guide" aria-label="Guide">
      <div role="status">
        <p className="guide-count">
          {current ? `Step ${step + 1} of ${guideSteps.length}` : 'That is the whole idea'}
        </p>
        <h2>{current?.title ?? 'Nobody’s answer was lost'}</h2>
        <p>
          {current?.text ??
            'Asha’s old answer has moved to the new questions. If DriftSync had been unsure, it would have asked head office instead of guessing.'}
        </p>
        {missing && <p className="guide-warning">{missing}</p>}
      </div>
      <div className="actions">
        {current && (
          <button className="link-button" type="button" onClick={onShow}>
            Show me where
          </button>
        )}
        {current ? (
          <button
            className="button quiet"
            type="button"
            disabled={working}
            onClick={() => void doStep()}
          >
            {working ? 'Working…' : 'Do this step for me'}
          </button>
        ) : (
          <Link className="button" to="/lab">
            Now try to break it
          </Link>
        )}
        <p className="problem" role="alert">
          {problem}
        </p>
      </div>
      <ol className="guide-progress" aria-hidden="true">
        {guideSteps.map(({ title }, index) => (
          <li key={title} className={index < step ? 'done' : index === step ? 'now' : ''} />
        ))}
      </ol>
    </section>
  );
}
