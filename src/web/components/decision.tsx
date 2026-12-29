import { useState } from 'react';
import type { Edit } from '../../core/merge';
import { distinctValues } from '../../core/merge';
import type { Answer } from '../../core/operation';
import { describeAnswer, type FieldAnswer } from '../../core/records';
import { readPerson } from '../memberships';
import { useProject } from '../project-data';
import { explain } from '../server-connection';
import { FieldInput, textToAnswer } from './field-input';

/** Lets a person settle a field. Their choice is saved as a normal edit that has seen every side. */
export function Decision({ recordId, answer }: { recordId: string; answer: FieldAnswer }) {
  const { form, session } = useProject();
  const { field, current } = answer;
  const [text, setText] = useState<string | null>(null);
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
        changes: [{ fieldId: field.id, value, parents: current.map((edit) => edit.opId) }],
      });
    } catch (error) {
      setProblem(explain(error));
      setSaving(false);
    }
  }

  function chooseTyped() {
    const result = textToAnswer(text ?? '', field);
    if ('problem' in result) setProblem(result.problem);
    else void choose(result.value);
  }

  return (
    <section className="decision" aria-label={`Settle ${field.label}`}>
      <h3>Which answer is right?</h3>
      <p>These were written without seeing each other.</p>
      <div className="choices">
        {distinctValues(current).map((value) => (
          <button
            key={String(value)}
            className="choice"
            type="button"
            disabled={saving}
            onClick={() => void choose(value)}
          >
            <b>{describeAnswer(value, field)}</b>
            {current
              .filter((edit) => edit.value === value)
              .map((edit) => (
                <span key={edit.opId}>{describeSource(edit)}</span>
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
          <button className="button" type="button" disabled={saving} onClick={chooseTyped}>
            Use this answer
          </button>
        </div>
      )}
      <p className="problem" role="alert">
        {problem}
      </p>
    </section>
  );
}

function describeSource({ author, formVersion, savedAt }: Edit): string {
  const when = new Date(savedAt).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${author}, form v${formVersion}, ${when}`;
}
