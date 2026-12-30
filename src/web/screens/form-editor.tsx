import { usePageTitle } from '../page-title';
import { useEffect, useMemo, useState } from 'react';
import { changeForm } from '../../core/change-form';
import type { Field, FormChange } from '../../core/form';
import { AddPanel, ChangePanel, describeType, type PanelKind } from '../components/change-panels';
import { Message } from '../components/message';
import {
  describeChange,
  isPublished,
  measureImpact,
  useFormDraft,
  type Impact,
} from '../form-draft';
import { useProject } from '../project-data';
import { explain, publishForm } from '../server-connection';

type OpenPanel = { fieldId: string; kind: PanelKind } | 'add' | null;

export function FormEditorScreen() {
  const { contents, form, membership, session } = useProject();
  const { forms, operations } = contents;
  const draft = useFormDraft(membership.projectId);
  usePageTitle('Form');
  const [open, setOpen] = useState<OpenPanel>(null);
  const [publishing, setPublishing] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState('');

  const { changes } = draft;
  // The server may have published this draft while its reply was lost on the way.
  const alreadyPublished = isPublished(changes, form);
  useEffect(() => {
    if (!alreadyPublished) return;
    draft.clear();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the news comes from a sync
    setProblem('');
    setDone(describePublished(form.version));
  }, [alreadyPublished, draft, form.version]);
  // Worked out again whenever a newer form arrives, so a kept draft always sits on the latest one.
  const result = useMemo(() => changeForm(forms, changes), [forms, changes]);
  const impact = useMemo(
    () => (changes.length > 0 ? measureImpact(operations, forms, changes) : null),
    [operations, forms, changes],
  );

  if (membership.role !== 'head-office') {
    return <Message title="Only head office can change the form" />;
  }

  function addChange(change: FormChange) {
    const next = changeForm(forms, [...changes, change]);
    if ('problem' in next) return setProblem(next.problem);
    draft.add(change);
    setOpen(null);
    setProblem('');
    setDone('');
  }

  async function publish() {
    setPublishing(true);
    setProblem('');
    setDone('');
    let published = '';
    try {
      const { form: next } = await publishForm(membership.projectId, membership.token, {
        baseVersion: form.version,
        changes,
      });
      draft.clear();
      published = describePublished(next.version);
    } catch (error) {
      setProblem(explain(error));
    }
    // Fetches the new version, whether it is ours or the one that got there first.
    await session.syncNow();
    if (published) setDone(published);
    setPublishing(false);
  }

  const fields = 'fields' in result ? result.fields : form.fields;
  return (
    <div className="form-editor">
      <section>
        <header className="detail-head">
          <h1>Form</h1>
          <span className="mono">
            {changes.length > 0 ? `Draft of v${form.version + 1}` : `v${form.version}`}
          </span>
        </header>
        <ol className="questions">
          {fields.map((field) => (
            <Question
              key={field.id}
              field={field}
              open={open !== null && open !== 'add' && open.fieldId === field.id ? open.kind : null}
              onOpen={(kind) => setOpen(kind && { fieldId: field.id, kind })}
              onChange={addChange}
            />
          ))}
        </ol>
        {open === 'add' ? (
          <AddPanel onChange={addChange} onCancel={() => setOpen(null)} />
        ) : (
          <button className="button quiet" type="button" onClick={() => setOpen('add')}>
            Add a question
          </button>
        )}
      </section>

      <aside className="draft" aria-labelledby="draft-title">
        <h2 id="draft-title">Changes</h2>
        {changes.length === 0 ? (
          <p className="soft">
            Nothing to publish yet. Published versions never change, and devices keep working on the
            version they have.
          </p>
        ) : (
          <>
            <ol className="change-list">
              {changes.map((change, index) => (
                <li key={index}>{describeChange(change, forms, changes.slice(0, index))}</li>
              ))}
            </ol>
            {impact && <ImpactNote impact={impact} />}
            <div className="actions">
              <button
                className="button"
                type="button"
                disabled={publishing || 'problem' in result}
                onClick={() => void publish()}
              >
                {publishing ? 'Publishing…' : `Publish version ${form.version + 1}`}
              </button>
              <button className="button quiet" type="button" onClick={draft.undoLast}>
                Undo last
              </button>
            </div>
          </>
        )}
        <p className="problem" role="alert">
          {problem || ('problem' in result ? result.problem : '')}
        </p>
        <p role="status">{done}</p>
      </aside>
    </div>
  );
}

function describePublished(version: number): string {
  return `Version ${version} is published. Devices get it when they next sync.`;
}

function Question(props: {
  field: Field;
  open: PanelKind | null;
  onOpen: (kind: PanelKind | null) => void;
  onChange: (change: FormChange) => void;
}) {
  const { field, open, onOpen, onChange } = props;
  const choices = field.choices.map((choice) => choice.label).join(', ');
  const actions: [PanelKind, string][] = [['rename', 'Rename']];
  if (field.type === 'text') actions.push(['split', 'Split']);
  if (field.type === 'choice') actions.push(['choices', 'Choices']);
  actions.push(['remove', 'Remove']);

  return (
    <li>
      <div className="question">
        <p>
          <b>{field.label}</b> {field.required && <span className="soft">(needed)</span>}
          <span className="question-type">
            {describeType(field.type)}
            {choices && `: ${choices}`}
          </span>
        </p>
        <div className="question-actions">
          {actions.map(([kind, text]) => (
            <button
              key={kind}
              className="link-button"
              type="button"
              aria-expanded={open === kind}
              aria-label={`${text} ${field.label}`}
              onClick={() => onOpen(open === kind ? null : kind)}
            >
              {text}
            </button>
          ))}
        </div>
      </div>
      {open && (
        <ChangePanel
          key={open}
          kind={open}
          field={field}
          onChange={onChange}
          onCancel={() => onOpen(null)}
        />
      )}
    </li>
  );
}

function ImpactNote({ impact }: { impact: Impact }) {
  const { records, needsPerson, archived, incomplete } = impact;
  return (
    <div className="impact">
      <h3>Effect on the {plural(records, 'inspection')} here</h3>
      <ul>
        <li>
          <b>{plural(Math.max(0, needsPerson), 'answer')}</b> will wait in Review
        </li>
        <li>
          <b>{plural(Math.max(0, archived), 'answer')}</b> will be archived
        </li>
        <li>
          <b>{plural(Math.max(0, incomplete), 'more inspection')}</b> will be incomplete
        </li>
      </ul>
      <p className="soft">Work still on other devices is not counted.</p>
    </div>
  );
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
