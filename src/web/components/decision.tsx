import { useState } from 'react';
import { describeAnswer } from '../../core/answers';
import type { Answer } from '../../core/operation';
import type { FieldAnswer } from '../../core/records';
import type { Effect } from '../../core/translate';
import { readPerson } from '../memberships';
import { useProject } from '../project-data';
import { explain } from '../server-connection';
import { FieldInput, textToAnswer } from './field-input';

/** Lets a person settle a field. Their choice is saved as a normal edit that has seen every side. */
export function Decision({ recordId, answer }: { recordId: string; answer: FieldAnswer }) {
  const { form, session } = useProject();
  const { field, current } = answer;
  const unplaced = current.filter((effect) => effect.placement === 'review');
  const placed = current.filter((effect) => effect.placement === 'placed');
  const values = [...new Set(placed.map((effect) => effect.value))];

  // With nothing ready to pick, the person has to enter something, so open that straight away.
  const [text, setText] = useState<string | null>(values.length === 0 ? '' : null);
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);

  async function choose(value: Answer) {
    setSaving(true);
    setProblem('');
    try {
      await session.save({
        recordId,
        formVersion: form.version,
        author: readPerson(),
        changes: [{ fieldId: field.id, value, parents: current.map((effect) => effect.opId) }],
      });
    } catch (error) {
      setProblem(explain(error));
    }
    setSaving(false);
  }

  function chooseTyped() {
    const result = textToAnswer(text ?? '', field);
    if ('problem' in result) setProblem(result.problem);
    else if (result.value === null) setProblem('Enter an answer, or choose “Leave blank”.');
    else void choose(result.value);
  }

  return (
    <section className="decision" aria-label={`Settle ${field.label}`}>
      <h3>{unplaced.length > 0 ? 'What should this say now?' : 'Which answer is right?'}</h3>
      {unplaced.length === 0 && <p>These were written without seeing each other.</p>}
      {unplaced.map((effect) => (
        <p key={effect.opId}>
          The answer to “{effect.original.question}” was <b>{effect.original.answer}</b> (
          {describeSource(effect)}). {effect.reason}
        </p>
      ))}
      <div className="choices">
        {values.map((value) => (
          <button
            key={String(value)}
            className="choice"
            type="button"
            disabled={saving}
            onClick={() => void choose(value)}
          >
            <b>{value === null ? 'Leave blank' : describeAnswer(value, field)}</b>
            {placed
              .filter((effect) => effect.value === value)
              .map((effect) => (
                <span key={effect.opId}>{describeSource(effect)}</span>
              ))}
          </button>
        ))}
      </div>
      {text === null ? (
        <button className="link-button" type="button" onClick={() => setText('')}>
          Enter a different answer
        </button>
      ) : (
        <div className="decision-other">
          <FieldInput field={{ ...field, required: false }} text={text} onChange={setText} />
          <div className="actions">
            <button className="button" type="button" disabled={saving} onClick={chooseTyped}>
              Use this answer
            </button>
            {!values.includes(null) && (
              <button
                className="button quiet"
                type="button"
                disabled={saving}
                onClick={() => void choose(null)}
              >
                Leave blank
              </button>
            )}
          </div>
        </div>
      )}
      <p className="problem" role="alert">
        {problem}
      </p>
    </section>
  );
}

function describeSource({ author, formVersion, savedAt }: Effect): string {
  const when = new Date(savedAt).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${author}, form v${formVersion}, ${when}`;
}
