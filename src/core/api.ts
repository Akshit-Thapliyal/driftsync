import { z } from 'zod';
import { formChangeSchema, formVersionSchema, maxChanges } from './form';
import { maxOperationsPerSync, operationSchema } from './operation';

/** The messages that travel between a device and the server. */

export const roles = ['head-office', 'field'] as const;
export type Role = (typeof roles)[number];

export const createProjectRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  /** A demo is smaller and is deleted sooner. */
  demo: z.boolean().default(false),
});

export const createProjectResponseSchema = z.object({
  projectId: z.string(),
  headOfficeToken: z.string(),
  fieldToken: z.string(),
});
export type CreatedProject = z.infer<typeof createProjectResponseSchema>;

export const projectSummarySchema = z.object({
  name: z.string(),
  role: z.enum(roles),
  formVersion: z.number(),
  expiresAt: z.string(),
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const syncRequestSchema = z.strictObject({
  // Checked one at a time by the server, so one bad operation cannot block the others.
  operations: z.array(z.unknown()).max(maxOperationsPerSync),
  /** "Send me everything after this place in your log." */
  afterPosition: z.number().int().min(0),
  knownFormVersion: z.number().int().min(0),
});
export type SyncRequest = z.infer<typeof syncRequestSchema>;

export const syncResultSchema = z.object({
  opId: z.string(),
  outcome: z.enum(['accepted', 'duplicate', 'rejected']),
  reason: z.string().optional(),
});
export type SyncResult = z.infer<typeof syncResultSchema>;

export const syncResponseSchema = z.object({
  results: z.array(syncResultSchema),
  forms: z.array(formVersionSchema),
  operations: z.array(operationSchema),
  nextPosition: z.number(),
  hasMore: z.boolean(),
});
export type SyncResponse = z.infer<typeof syncResponseSchema>;

export const publishFormRequestSchema = z.strictObject({
  /** The version the changes were made to. Publishing fails if someone else got there first. */
  baseVersion: z.number().int().positive(),
  changes: z.array(formChangeSchema).min(1).max(maxChanges),
});
export type PublishFormRequest = z.infer<typeof publishFormRequestSchema>;

export const publishFormResponseSchema = z.object({ form: formVersionSchema });

export const errorResponseSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
});
