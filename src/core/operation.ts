import { z } from 'zod';
import type { Field, FormVersion } from './form';

export const maxTextLength = 2000;
export const maxOperationsPerSync = 100;
/** High enough for any real disagreement, and low enough that one edit always fits in a request. */
export const maxParents = 1000;

const operationIdSchema = z.string().regex(/^[a-z0-9-]{8,40}:[1-9][0-9]{0,9}$/);

export const answerSchema = z.union([z.string().max(maxTextLength), z.number(), z.null()]);

/** null means the person cleared the answer. */
export type Answer = z.infer<typeof answerSchema>;

export const operationSchema = z.strictObject({
  /** "<deviceId>:<sequence number>" */
  opId: operationIdSchema,
  recordId: z.string().regex(/^[a-z0-9-]{8,40}$/),
  fieldId: z.string().regex(/^[a-z0-9-]{1,40}$/),
  value: answerSchema,
  /** The form version the person was looking at. */
  formVersion: z.number().int().positive(),
  /** Edits to this field that the person had already seen. */
  parents: z.array(operationIdSchema).max(maxParents),
  /** A display name. It does not prove who made the edit. */
  author: z.string().trim().min(1).max(60),
  /** The device's own clock. For display only, because device clocks are often wrong. */
  savedAt: z.iso.datetime(),
});

export type Operation = z.infer<typeof operationSchema>;

export type RejectionReason =
  | 'replaces_itself'
  | 'unknown_form_version'
  | 'unknown_field'
  | 'wrong_answer_type'
  | 'id_already_used'
  /** Built on an edit refused in the same request. The device corrects it and sends it again. */
  | 'parent_refused'
  /** Built on an edit the server has never seen. The device leaves that one out and sends it again. */
  | 'parent_unknown'
  | 'project_full';

/** Returns why an operation cannot be accepted, or null when it is fine. */
export function checkAgainstForm(
  operation: Operation,
  form: FormVersion | undefined,
): RejectionReason | null {
  // An edit that replaced itself would vanish from every screen.
  if (operation.parents.includes(operation.opId)) return 'replaces_itself';
  if (!form) return 'unknown_form_version';

  const field = form.fields.find((candidate) => candidate.id === operation.fieldId);
  if (!field) return 'unknown_field';

  return answerFits(operation.value, field) ? null : 'wrong_answer_type';
}

export function answerFits(value: Answer, field: Field): boolean {
  if (value === null) return true;

  switch (field.type) {
    case 'text':
      return typeof value === 'string' && value.trim() !== '';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'date':
      return typeof value === 'string' && z.iso.date().safeParse(value).success;
    case 'choice':
      return field.choices.some((choice) => choice.id === value);
  }
}
