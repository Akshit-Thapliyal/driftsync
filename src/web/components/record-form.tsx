import { useState, type FormEvent } from 'react';
import type { AnswerChange } from '../../core/device';
import type { FormVersion } from '../../core/form';
import type { FieldAnswer } from '../../core/records';
import { explain } from '../server-connection';
import { answerToText, FieldInput, textToAnswer } from './field-input';

type Props = {
  form: FormVersion;
  /** Empty for a new inspection. */
  answers: FieldAnswer[];
  saveLabel: string;
  onSave: (changes: AnswerChange[], formVersion: number) => Promise<void>;
  onCancel: () => void;
};

export function RecordForm(props: Props) {
  // Frozen when the form opens. If new data or a new form version arrives while the person is
  // typing, they still finish the form they started, and we know exactly what they had seen.
  const [{ form, answers }] = useState({ form: props.form, answers: props.answers });
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(form.fields.map(({ id }) => [id, answerToText(valueOf(id))])),
  );
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saveProblem, setSaveProblem] = useState('');
  const [saving, setSaving] = useState(false);

  const unsettled = answers.filter(({ status }) => status === 'conflict' || status === 'review');

  function startOf(fieldId: string) {
    return answers.find((answer) => answer.field.id === fieldId);
  }

  function valueOf(fieldId: string) {
    return startOf(fieldId)?.value ?? null;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const { changes, found } = readChanges();
    setProblems(found);
    setSaveProblem('');
    if (Object.keys(found).length > 0) return setSaveProblem('Fix the marked answers, then save.');
    if (changes.length === 0) return setSaveProblem('Nothing has changed yet.');

    setSaving(true);
    try {
      await props.onSave(changes, form.version);
    } catch (error) {
      setSaveProblem(explain(error));
      setSaving(false);
    }
  }

  function readChanges() {
    const changes: AnswerChange[] = [];
    const found: Record<string, string> = {};
    for (const field of form.fields) {
      const result = textToAnswer(texts[field.id] ?? '', field);
      if ('problem' in result) {
        found[field.id] = result.problem;
      } else if (result.value !== valueOf(field.id)) {
        const parents = (startOf(field.id)?.current ?? []).map((edit) => edit.opId);
        changes.push({ fieldId: field.id, value: result.value, parents });
      }
    }
    return { changes, found };
  }

  return (
    <form className="record-form" onSubmit={(event) => void save(event)} noValidate>
      {form.fields
        .filter((field) => !unsettled.some((answer) => answer.field.id === field.id))
        .map((field) => (
          <FieldInput
            key={field.id}
            field={field}
            text={texts[field.id] ?? ''}
            problem={problems[field.id]}
            onChange={(text) => setTexts((current) => ({ ...current, [field.id]: text }))}
          />
        ))}
      {unsettled.length > 0 && (
        <p className="soft">
          Not shown here: {unsettled.map(({ field }) => field.label).join(', ')}. Head office has to
          settle this first.
        </p>
      )}
      <div className="actions">
        <button className="button" type="submit" disabled={saving}>
          {saving ? 'Saving…' : props.saveLabel}
        </button>
        <button className="button quiet" type="button" onClick={props.onCancel}>
          Cancel
        </button>
        <p className="problem" role="alert">
          {saveProblem}
        </p>
      </div>
    </form>
  );
}
