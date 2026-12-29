import { describeAnswer, type FieldAnswer } from '../../core/records';
import { useProject } from '../project-data';
import { SaveStatus } from './save-status';
import { Status } from './status';

export function AnswerRow({ answer }: { answer: FieldAnswer }) {
  const { connection, contents } = useProject();
  const { field, status, value, history } = answer;
  const waiting = history.some((edit) => contents.waiting.has(edit.opId));

  return (
    <div>
      <dt>{field.label}</dt>
      <dd>
        <span className={status === 'empty' ? 'value empty' : 'value'}>
          {describeAnswer(value, field)}
        </span>
        {history.length > 0 ? (
          <SaveStatus status={waiting ? 'waiting' : 'synced'} connection={connection} />
        ) : (
          field.required && <Status tone="plain">Needed</Status>
        )}
      </dd>
    </div>
  );
}
