import type { FieldAnswer } from '../../core/records';
import { showEffect } from './answer-row';

const shownAtFirst = 5;

/** Shows how an answer came to be: who wrote it, on which form version, and what replaced it. */
export function HistoryStrip({ answer, waiting }: { answer: FieldAnswer; waiting: Set<string> }) {
  const { field, current, history, status } = answer;
  if (history.length < 2) return null;

  const hidden = Math.max(0, history.length - shownAtFirst);
  return (
    <ol className="strip" aria-label={`History of ${field.label}`}>
      {hidden > 0 && <li className="replaced">{hidden} earlier</li>}
      {history.slice(hidden).map((edit) => {
        const isCurrent = current.includes(edit);
        const state = !isCurrent
          ? 'replaced'
          : status === 'conflict' || status === 'review'
            ? 'conflict'
            : 'current';
        return (
          <li key={edit.opId} className={waiting.has(edit.opId) ? `${state} local` : state}>
            <span className="answer">{showEffect(edit, field)}</span>
            {!isCurrent && <span className="visually-hidden">(replaced)</span>}
            <span className="mono">
              v{edit.formVersion} {edit.author}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
