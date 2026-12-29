import { useState, type FormEvent } from 'react';
import type { FormVersion } from '../../core/form';
import type { Answer } from '../../core/operation';
import { explain } from '../server-connection';
import { answerToText, FieldInput, textToAnswer } from './field-input';

type Props = {
  form: FormVersion;
  start: Map<string, Answer>;
  saveLabel: string;
  /** Receives only the answers that changed. */
  onSave: (changed: Map<string, Answer>) => Promise<void>;
  onCancel: () => void;
};

export function RecordForm({ form, start, saveLabel, onSave, onCancel }: Props) {
  const [texts, setTexts] = useState(() => {
    const entries = form.fields.map((field) => [
      field.id,
      answerToText(start.get(field.id) ?? null),
    ]);
    return Object.fromEntries(entries) as Record<string, string>;
  });
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saveProblem, setSaveProblem] = useState('');
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    const { changed, found } = readAnswers();
    setProblems(found);
    setSaveProblem('');
    if (Object.keys(found).length > 0) return setSaveProblem('Fix the marked answers, then save.');
    if (changed.size === 0) return setSaveProblem('Nothing has changed yet.');

    setSaving(true);
    try {
      await onSave(changed);
    } catch (error) {
      setSaveProblem(explain(error));
      setSaving(false);
    }
  }

  function readAnswers() {
    const changed = new Map<string, Answer>();
    const found: Record<string, string> = {};
    for (const field of form.fields) {
      const result = textToAnswer(texts[field.id] ?? '', field);
      if ('problem' in result) found[field.id] = result.problem;
      else if (result.value !== (start.get(field.id) ?? null)) changed.set(field.id, result.value);
    }
    return { changed, found };
  }

  return (
    <form className="record-form" onSubmit={(event) => void save(event)} noValidate>
      {form.fields.map((field) => (
        <FieldInput
          key={field.id}
          field={field}
          text={texts[field.id] ?? ''}
          problem={problems[field.id]}
          onChange={(text) => setTexts((current) => ({ ...current, [field.id]: text }))}
        />
      ))}
      <div className="actions">
        <button className="button" type="submit" disabled={saving}>
          {saving ? 'Saving…' : saveLabel}
        </button>
        <button className="button quiet" type="button" onClick={onCancel}>
          Cancel
        </button>
        <p className="problem" role="alert">
          {saveProblem}
        </p>
      </div>
    </form>
  );
}
