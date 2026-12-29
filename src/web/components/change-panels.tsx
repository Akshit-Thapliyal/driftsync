import { useState, type FormEvent, type ReactNode } from 'react';
import type { Choice, Field, FieldType, FormChange } from '../../core/form';
import { TextInput } from './text-input';

type PanelProps = { field: Field; onChange: (change: FormChange) => void; onCancel: () => void };

export type PanelKind = 'rename' | 'split' | 'choices' | 'remove';

/** The small form that opens under a question when head office changes it. */
export function ChangePanel({ kind, ...props }: PanelProps & { kind: PanelKind }) {
  switch (kind) {
    case 'rename':
      return <RenamePanel {...props} />;
    case 'split':
      return <SplitPanel {...props} />;
    case 'choices':
      return <ChoicesPanel {...props} />;
    case 'remove':
      return <RemovePanel {...props} />;
  }
}

function RenamePanel({ field, onChange, onCancel }: PanelProps) {
  const [label, setLabel] = useState(field.label);
  return (
    <Panel
      hint="Old answers stay as they are."
      action="Rename"
      ready={label.trim() !== '' && label.trim() !== field.label}
      onSubmit={() => onChange({ kind: 'rename', fieldId: field.id, label: label.trim() })}
      onCancel={onCancel}
    >
      <TextInput label="New name" value={label} onChange={setLabel} />
    </Panel>
  );
}

function RemovePanel({ field, onChange, onCancel }: PanelProps) {
  return (
    <Panel
      hint="Old answers are archived and stay visible on each inspection."
      action={`Remove “${field.label}”`}
      ready
      onSubmit={() => onChange({ kind: 'remove', fieldId: field.id })}
      onCancel={onCancel}
    />
  );
}

function SplitPanel({ field, onChange, onCancel }: PanelProps) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  return (
    <Panel
      hint="Old answers are divided at the first space. Any without a space will wait in Review."
      action="Split"
      ready={first.trim() !== '' && second.trim() !== ''}
      onSubmit={() =>
        onChange({
          kind: 'split',
          fieldId: field.id,
          into: [
            { id: crypto.randomUUID(), label: first.trim() },
            { id: crypto.randomUUID(), label: second.trim() },
          ],
        })
      }
      onCancel={onCancel}
    >
      <TextInput label="First part" value={first} onChange={setFirst} />
      <TextInput label="Second part" value={second} onChange={setSecond} />
    </Panel>
  );
}

const askPerson = 'ask-a-person';

function ChoicesPanel({ field, onChange, onCancel }: PanelProps) {
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<Choice[]>([]);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [newLabel, setNewLabel] = useState('');
  const choices = [...field.choices.filter(({ id }) => !removed.includes(id)), ...added];

  function addChoice() {
    const label = newLabel.trim();
    if (label === '') return;
    setAdded([...added, { id: crypto.randomUUID(), label }]);
    setNewLabel('');
  }

  function save() {
    const retired = removed.map((id) => {
      const target = targets[id] ?? askPerson;
      const stillThere = choices.some((choice) => choice.id === target);
      return [id, stillThere ? target : null] as const;
    });
    onChange({
      kind: 'replace-choices',
      fieldId: field.id,
      choices,
      retired: Object.fromEntries(retired),
    });
  }

  return (
    <Panel
      hint="Say what each retired choice becomes. If more than one could fit, ask a person."
      action="Change choices"
      ready={choices.length > 0 && removed.length + added.length > 0}
      onSubmit={save}
      onCancel={onCancel}
    >
      <ul className="choice-editor">
        {field.choices.map((choice) => {
          const isRemoved = removed.includes(choice.id);
          return (
            <li key={choice.id}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={!isRemoved}
                  onChange={() =>
                    setRemoved(
                      isRemoved
                        ? removed.filter((id) => id !== choice.id)
                        : [...removed, choice.id],
                    )
                  }
                />
                <span className={isRemoved ? 'retired' : ''}>{choice.label}</span>
              </label>
              {isRemoved && (
                <label className="becomes">
                  Old answers become
                  <select
                    className="input"
                    value={targets[choice.id] ?? askPerson}
                    onChange={(event) =>
                      setTargets({ ...targets, [choice.id]: event.target.value })
                    }
                  >
                    <option value={askPerson}>Ask a person</option>
                    {choices.map(({ id, label }) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </li>
          );
        })}
        {added.map((choice) => (
          <li key={choice.id}>
            <span>{choice.label} (new)</span>
            <button
              className="link-button"
              type="button"
              onClick={() => setAdded(added.filter((one) => one !== choice))}
            >
              Take out {choice.label}
            </button>
          </li>
        ))}
      </ul>
      <div className="add-choice">
        <TextInput label="New choice" value={newLabel} onChange={setNewLabel} />
        <button className="button quiet" type="button" onClick={addChoice}>
          Add choice
        </button>
      </div>
    </Panel>
  );
}

const typeNames: Record<FieldType, string> = {
  text: 'Text',
  number: 'Number',
  date: 'Date',
  choice: 'Pick one',
};

export function describeType(type: FieldType): string {
  return typeNames[type];
}

export function AddPanel({ onChange, onCancel }: Omit<PanelProps, 'field'>) {
  const [label, setLabel] = useState('');
  const [type, setType] = useState<FieldType>('text');
  const [required, setRequired] = useState(false);
  const [choiceText, setChoiceText] = useState('');
  const choices = choiceText.split('\n').flatMap((line) => (line.trim() ? [line.trim()] : []));

  function save() {
    const newChoices = choices.map((text) => ({
      id: crypto.randomUUID(),
      label: text.slice(0, 80),
    }));
    const id = crypto.randomUUID();
    onChange({
      kind: 'add',
      field: {
        id,
        label: label.trim(),
        type,
        required,
        choices: type === 'choice' ? newChoices : [],
      },
    });
  }

  return (
    <Panel
      hint="If it is needed, existing inspections will show as incomplete until it is answered."
      action="Add question"
      ready={label.trim() !== '' && (type !== 'choice' || choices.length > 0)}
      onSubmit={save}
      onCancel={onCancel}
    >
      <TextInput label="Question" value={label} onChange={setLabel} />
      <label className="field">
        <b>Kind of answer</b>
        <select
          className="input"
          value={type}
          onChange={(event) => setType(event.target.value as FieldType)}
        >
          {Object.entries(typeNames).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
      {type === 'choice' && (
        <label className="field">
          <b>Choices, one per line</b>
          <textarea
            className="input"
            rows={3}
            value={choiceText}
            onChange={(event) => setChoiceText(event.target.value)}
          />
        </label>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={required}
          onChange={(event) => setRequired(event.target.checked)}
        />
        <span>Needed on every inspection</span>
      </label>
    </Panel>
  );
}

function Panel(props: {
  hint: string;
  action: string;
  ready: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  function submit(event: FormEvent) {
    event.preventDefault();
    if (props.ready) props.onSubmit();
  }

  return (
    <form className="change-panel" onSubmit={submit}>
      {props.children}
      <p className="soft">{props.hint}</p>
      <div className="actions">
        <button className="button" type="submit" disabled={!props.ready}>
          {props.action}
        </button>
        <button className="button quiet" type="button" onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
