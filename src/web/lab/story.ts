import type { Failure } from '../../simulator/checks';
import type { RunResult } from '../../simulator/run';
import type { TraceEvent } from '../../simulator/trace';

/** The mistake in each broken method, in words that fit any day it fails. */
export const whyItFails: Record<string, string> = {
  'newest-clock-wins':
    'Somebody else answered the same question without seeing this answer. This method keeps only the answer with the latest time, so the other one vanished, and nobody was told. A wrong clock makes even the wrong one win.',
  'confirm-before-saving':
    'The server said “saved” before it had written the answer down. Then the server stopped, and the answer was gone. The device believed it was safe and never sent it again.',
  'keep-duplicates':
    'A reply got lost, so the device sent the same answer again, as it should. The server did not recognise it and stored it twice.',
  'drop-what-does-not-fit':
    'The form changed after this answer was written, and the answer did not fit the new form. This method quietly left it out instead of asking somebody.',
};

/** The failure that is easiest to follow: one that names the answer that was lost. */
export function chooseFailure(failures: Failure[]): Failure | undefined {
  return failures.find(({ edits }) => edits.length > 0) ?? failures[0];
}

/**
 * Picks out the moments that matter to one lost answer, because a whole day has hundreds.
 * Those are: every message that carried it, everyone who answered the same question,
 * wrong clocks and crashes on the way, and changes to the form.
 */
export function tellStory(trace: TraceEvent[], failure: Failure): TraceEvent[] {
  // The checks name an edit "<id> by <author>", because a copied device can reuse an ID.
  const lost = failure.edits.map((edit) => edit.split(' by ')[0] ?? edit);
  const carriesIt = ({ opIds = [] }: TraceEvent) => opIds.some((opId) => lost.includes(opId));

  const saved = trace.filter((event) => event.kind === 'saved' && carriesIt(event));
  if (saved.length === 0) return trace;
  const questions = new Set(
    saved.flatMap(({ opIds = [], questions = [] }) =>
      questions.filter((_, index) => lost.includes(opIds[index] ?? '')),
    ),
  );
  const answersIt = (event: TraceEvent) =>
    event.questions?.some((question) => questions.has(question)) ?? false;
  const people = new Set(trace.filter(answersIt).map(({ place }) => place));

  return trace.filter((event) => {
    if (carriesIt(event) || answersIt(event)) return true;
    if (event.kind === 'form-published' || event.kind === 'copied') return true;
    if (event.kind === 'clock-changed') return people.has(event.place);
    return event.place === 'server' && (event.kind === 'crashed' || event.kind === 'restarted');
  });
}

/** Where to start reading: the moment the lost answer was saved. */
export function findStart(events: TraceEvent[], failure: Failure): number {
  const lost = failure.edits.map((edit) => edit.split(' by ')[0] ?? edit);
  const index = events.findIndex(
    ({ kind, opIds = [] }) => kind === 'saved' && opIds.some((opId) => lost.includes(opId)),
  );
  return Math.max(0, index);
}

export type Replay = Pick<RunResult, 'seed' | 'trace'> & { method: string; failure: Failure };
