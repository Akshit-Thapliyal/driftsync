import { describeAnswer } from '../../core/answers';
import type { FieldAnswer } from '../../core/records';
import type { Effect } from '../../core/translate';
import { useProject } from '../project-data';
import { Decision } from './decision';
import { HistoryStrip } from './history-strip';
import { SaveStatus } from './save-status';
import { Status } from './status';

export function AnswerRow({ recordId, answer }: { recordId: string; answer: FieldAnswer }) {
  const { connection, contents, membership } = useProject();
  const { field, status, current, history } = answer;
  const waiting = history.some((edit) => contents.waiting.has(edit.opId));
  const canDecide = membership.role === 'head-office';
  const undecided = status === 'conflict' || status === 'review';

  return (
    <div>
      <dt>{field.label}</dt>
      <dd>
        <span className={status === 'empty' ? 'value empty' : 'value'}>
          {showAnswer(answer, current)}
        </span>
        <span className="row-status">
          {undecided && <UndecidedStatus status={status} />}
          {status === 'empty' && field.required && <Status tone="plain">Needed</Status>}
          {history.length > 0 && (
            <SaveStatus status={waiting ? 'waiting' : 'synced'} connection={connection} />
          )}
        </span>
        <HistoryStrip answer={answer} waiting={contents.waiting} />
        {undecided &&
          (canDecide ? (
            <Decision recordId={recordId} answer={answer} />
          ) : (
            <p className="whole-row soft">Nothing is lost. Head office will decide.</p>
          ))}
      </dd>
    </div>
  );
}

/** Nothing to decide here, so every remaining answer is simply shown. */
export function ArchivedRow({ answer }: { answer: FieldAnswer }) {
  const { contents } = useProject();
  return (
    <div>
      <dt>{answer.field.label}</dt>
      <dd>
        <span className="value">{showAnswer(answer, answer.current)}</span>
        <HistoryStrip answer={answer} waiting={contents.waiting} />
      </dd>
    </div>
  );
}

export function UndecidedStatus({ status }: { status: FieldAnswer['status'] }) {
  return <Status tone="alarm">{status === 'review' ? 'Needs review' : 'Answers differ'}</Status>;
}

function showAnswer({ field }: FieldAnswer, current: Effect[]): string {
  const texts = current.map((effect) => showEffect(effect, field));
  return [...new Set(texts)].join(' / ') || 'Not answered';
}

/** An answer that does not fit the newest form is shown exactly as it was written. */
export function showEffect(effect: Effect, field: FieldAnswer['field']): string {
  return effect.placement === 'placed'
    ? describeAnswer(effect.value, field)
    : effect.original.answer;
}
