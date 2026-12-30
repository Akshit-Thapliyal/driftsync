import { useState, type FormEvent } from 'react';
import type { AnswerChange } from '../../core/device';
import type { FormVersion } from '../../core/form';
import type { FieldAnswer } from '../../core/records';
import { useProject } from '../project-data';
import {
  forgetRecordDraft,
  keepRecordDraft,
  readRecordDraft,
  type RecordDraft,
} from '../record-draft';
import { explain } from '../server-connection';
import { answerToText, FieldInput, textToAnswer } from './field-input';

type Props = {
  form: FormVersion;
  /** Empty for a new inspection. */
  answers: FieldAnswer[];
  /** Half-written work is kept under this name. Without one, it is not kept. */
  draftName?: string;
  saveLabel: string;
  onSave: (changes: AnswerChange[], formVersion: number) => Promise<void>;
  onCancel: () => void;
};

export function RecordForm(props: Props) {
  const { draftName } = props;
  const { forms } = useProject().contents;
  // Frozen when the form opens. If new data or a new form version arrives while the person is
  // typing, they still finish the form they started, and we know exactly what they had seen.
  const [{ form, starts, firstTexts, wasKept }] = useState(() => {
    const kept = draftName ? readRecordDraft(draftName) : null;
    const keptForm = forms.find(({ version }) => version === kept?.formVersion);
    if (kept && keptForm) {
      return { form: keptForm, starts: kept.starts, firstTexts: kept.texts, wasKept: true };
    }
    const texts = props.answers.map(({ field, value }) => [field.id, answerToText(value)] as const);
    return {
      form: props.form,
      starts: startsOf(props.answers),
      firstTexts: Object.fromEntries(texts),
      wasKept: false,
    };
  });
  const [texts, setTexts] = useState<Record<string, string>>(firstTexts);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saveProblem, setSaveProblem] = useState('');
  const [saving, setSaving] = useState(false);

  const isUnsettled = (fieldId: string) => starts[fieldId]?.settled === false;
  const unsettled = form.fields.filter(({ id }) => isUnsettled(id));

  function type(fieldId: string, text: string) {
    const next = { ...texts, [fieldId]: text };
    setTexts(next);
    if (draftName) keepRecordDraft(draftName, { formVersion: form.version, starts, texts: next });
  }

  function cancel() {
    if (draftName) forgetRecordDraft(draftName);
    props.onCancel();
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
      if (draftName) forgetRecordDraft(draftName);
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
      } else if (result.value !== (starts[field.id]?.value ?? null)) {
        const parents = starts[field.id]?.parents ?? [];
        changes.push({ fieldId: field.id, value: result.value, parents });
      }
    }
    return { changes, found };
  }

  return (
    <form className="record-form" onSubmit={(event) => void save(event)} noValidate>
      {wasKept && (
        <p className="soft" role="status">
          You did not finish this last time, so your answers were kept. Cancel removes them.
        </p>
      )}
      {form.fields
        .filter(({ id }) => !isUnsettled(id))
        .map((field) => (
          <FieldInput
            key={field.id}
            field={field}
            text={texts[field.id] ?? ''}
            problem={problems[field.id]}
            onChange={(text) => type(field.id, text)}
          />
        ))}
      {unsettled.length > 0 && (
        <p className="soft">
          Not shown here: {unsettled.map(({ label }) => label).join(', ')}. Head office has to
          settle this first.
        </p>
      )}
      <div className="actions">
        <button className="button" type="submit" disabled={saving}>
          {saving ? 'Saving…' : props.saveLabel}
        </button>
        <button className="button quiet" type="button" onClick={cancel}>
          Cancel
        </button>
        <p className="problem" role="alert">
          {saveProblem}
        </p>
      </div>
    </form>
  );
}

function startsOf(answers: FieldAnswer[]): RecordDraft['starts'] {
  return Object.fromEntries(
    answers.map(({ field, value, current, status }) => [
      field.id,
      {
        value,
        parents: current.map(({ opId, savedAt }) => ({ opId, savedAt })),
        settled: status !== 'conflict' && status !== 'review',
      },
    ]),
  );
}
