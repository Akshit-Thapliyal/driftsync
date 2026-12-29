import { distinctValues } from '../../core/merge';
import { describeAnswer, type FieldAnswer } from '../../core/records';
import { useProject } from '../project-data';
import { Decision } from './decision';
import { HistoryStrip } from './history-strip';
import { SaveStatus } from './save-status';
import { Status } from './status';

export function AnswerRow({ recordId, answer }: { recordId: string; answer: FieldAnswer }) {
  const { connection, contents, membership } = useProject();
  const { field, status, value, current, history } = answer;
  const waiting = history.some((edit) => contents.waiting.has(edit.opId));
  const canDecide = membership.role === 'head-office';
  const shown =
    status === 'conflict'
      ? distinctValues(current)
          .map((side) => describeAnswer(side, field))
          .join(' / ')
      : describeAnswer(value, field);

  return (
    <div>
      <dt>{field.label}</dt>
      <dd>
        <span className={status === 'empty' ? 'value empty' : 'value'}>{shown}</span>
        <span className="row-status">
          {status === 'conflict' && <Status tone="alarm">Answers differ</Status>}
          {status === 'empty' && field.required && <Status tone="plain">Needed</Status>}
          {history.length > 0 && (
            <SaveStatus status={waiting ? 'waiting' : 'synced'} connection={connection} />
          )}
        </span>
        <HistoryStrip answer={answer} waiting={contents.waiting} />
        {status === 'conflict' &&
          (canDecide ? (
            <Decision recordId={recordId} answer={answer} />
          ) : (
            <p className="whole-row soft">Both answers are kept. Head office will choose.</p>
          ))}
      </dd>
    </div>
  );
}
