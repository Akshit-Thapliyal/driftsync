import { useState } from 'react';
import { AnswerRow } from '../components/answer-row';
import { RefusedAnswers } from '../components/notices';
import { RecordForm } from '../components/record-form';
import { ProjectContext, type ProjectData } from '../project-data';
import { sampleRecord } from './saved-demo';

type Props = {
  data: ProjectData;
  online: boolean;
  look: boolean;
  onSwitch: (online: boolean) => void;
};

/** One inspector's device. Everything below its heading is the same code as in the app. */
export function DevicePanel({ data, online, look, onSwitch }: Props) {
  const { form, person, records, session } = data;
  const [recordId, setRecordId] = useState(sampleRecord);
  const [editing, setEditing] = useState(false);
  const record = records.find((candidate) => candidate.recordId === recordId);

  return (
    <article
      className={`unit ${online ? '' : 'offline'} ${look ? 'look' : ''}`}
      aria-label={`${person}’s device`}
    >
      <header className="unit-head">
        <h2>{person}’s device</h2>
        <button
          className="switch"
          type="button"
          role="switch"
          aria-checked={online}
          aria-label={`Signal for ${person}`}
          onClick={() => onSwitch(!online)}
        >
          {online ? 'Online' : 'Offline'}
          <span className="track" />
        </button>
        <span className="mono">Form v{form.version}</span>
      </header>
      <ProjectContext value={data}>
        <div className="unit-body">
          <RefusedAnswers />
          <div className="unit-record">
            <select
              className="input"
              aria-label={`Inspection on ${person}’s device`}
              value={recordId}
              disabled={editing}
              onChange={(event) => setRecordId(event.target.value)}
            >
              {records.map(({ recordId: id, title }) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
            {!editing && (
              <button
                className="button"
                type="button"
                aria-label={`Edit on ${person}’s device`}
                onClick={() => setEditing(true)}
              >
                Edit
              </button>
            )}
          </div>
          {record && editing && (
            <RecordForm
              form={form}
              answers={record.answers}
              saveLabel="Save on this device"
              onSave={async (changes, formVersion) => {
                await session.save({ recordId, formVersion, changes, author: person });
                setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          )}
          {record && !editing && (
            <dl className="answers">
              {record.answers.map((answer) => (
                <AnswerRow key={answer.field.id} recordId={recordId} answer={answer} />
              ))}
            </dl>
          )}
        </div>
      </ProjectContext>
    </article>
  );
}
