import { z } from 'zod';
import { answerSchema } from '../core/operation';

/**
 * A half-written inspection, kept in this browser until it is saved or cancelled.
 * It includes what was on screen when it was opened. Without that, finishing it later could
 * replace an answer that arrived in between and that the person never saw.
 */
const recordDraftSchema = z.object({
  formVersion: z.number(),
  texts: z.record(z.string(), z.string()),
  starts: z.record(
    z.string(),
    z.object({
      value: answerSchema,
      parents: z.array(z.object({ opId: z.string(), savedAt: z.string() })),
      /** False while people disagree, or the answer does not fit the form. */
      settled: z.boolean(),
    }),
  ),
});
export type RecordDraft = z.infer<typeof recordDraftSchema>;

const keyOf = (name: string) => `driftsync.typing.${name}`;

export function readRecordDraft(name: string): RecordDraft | null {
  try {
    return recordDraftSchema.parse(JSON.parse(localStorage.getItem(keyOf(name)) ?? 'null'));
  } catch {
    return null;
  }
}

export function keepRecordDraft(name: string, draft: RecordDraft): void {
  try {
    localStorage.setItem(keyOf(name), JSON.stringify(draft));
  } catch {
    // Storage is full or blocked. The answers are still on screen and can be saved normally.
  }
}

export function forgetRecordDraft(name: string): void {
  localStorage.removeItem(keyOf(name));
}
