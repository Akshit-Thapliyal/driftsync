import { z } from 'zod';

export const maxFields = 30;
export const maxChoices = 20;
/** How many changes one version can bring. */
export const maxChanges = 50;
export const fieldTypes = ['text', 'number', 'date', 'choice'] as const;

const idSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);
const labelSchema = z.string().trim().min(1).max(80);

const choicesSchema = z.array(z.object({ id: idSchema, label: labelSchema })).max(maxChoices);
export type Choice = z.infer<typeof choicesSchema>[number];

export const fieldSchema = z.object({
  /** Permanent and never reused. A rename changes the label and never this. */
  id: idSchema,
  label: labelSchema,
  type: z.enum(fieldTypes),
  required: z.boolean(),
  /** Only used when the type is "choice". */
  choices: choicesSchema,
});
export type Field = z.infer<typeof fieldSchema>;
export type FieldType = Field['type'];

/** The five things head office can do to a form. Each one also says how old answers translate. */
export const formChangeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('rename'), fieldId: idSchema, label: labelSchema }),
  z.object({ kind: z.literal('add'), field: fieldSchema }),
  z.object({ kind: z.literal('remove'), fieldId: idSchema }),
  z.object({
    kind: z.literal('split'),
    fieldId: idSchema,
    into: z.tuple([
      z.object({ id: idSchema, label: labelSchema }),
      z.object({ id: idSchema, label: labelSchema }),
    ]),
  }),
  z.object({
    kind: z.literal('replace-choices'),
    fieldId: idSchema,
    choices: choicesSchema.min(1),
    /** Says what each retired choice becomes. null means "ask a person". */
    retired: z.record(idSchema, idSchema.nullable()),
  }),
]);
export type FormChange = z.infer<typeof formChangeSchema>;

export const formVersionSchema = z.object({
  version: z.number().int().positive(),
  fields: z.array(fieldSchema).min(1),
  /** What turned the previous version into this one. Empty for version 1. */
  changes: z.array(formChangeSchema).default([]),
  publishedAt: z.string(),
});
export type FormVersion = z.infer<typeof formVersionSchema>;

/** The form every new project starts with. */
export const firstFormFields: Field[] = [
  { id: 'site', label: 'Site', type: 'text', required: true, choices: [] },
  { id: 'inspected-on', label: 'Inspected on', type: 'date', required: true, choices: [] },
  { id: 'contact', label: 'Site contact', type: 'text', required: false, choices: [] },
  { id: 'floors', label: 'Number of floors', type: 'number', required: false, choices: [] },
  {
    id: 'fire-exit',
    label: 'Fire exit',
    type: 'choice',
    required: true,
    choices: [
      { id: 'clear', label: 'Clear' },
      { id: 'damaged', label: 'Damaged' },
      { id: 'blocked', label: 'Blocked' },
    ],
  },
  { id: 'notes', label: 'Notes', type: 'text', required: false, choices: [] },
];
