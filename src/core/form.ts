import { z } from 'zod';

export const fieldTypes = ['text', 'number', 'date', 'choice'] as const;
export type FieldType = (typeof fieldTypes)[number];

export type Choice = { id: string; label: string };

export type Field = {
  /** Permanent. A rename changes the label and never this. */
  id: string;
  label: string;
  type: FieldType;
  required: boolean;
  /** Only used when the type is "choice". */
  choices: Choice[];
};

export type FormVersion = {
  version: number;
  fields: Field[];
  publishedAt: string;
};

const idSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);
const labelSchema = z.string().trim().min(1).max(80);

export const fieldSchema = z.object({
  id: idSchema,
  label: labelSchema,
  type: z.enum(fieldTypes),
  required: z.boolean(),
  choices: z.array(z.object({ id: idSchema, label: labelSchema })).max(20),
});

export const formVersionSchema = z.object({
  version: z.number().int().positive(),
  fields: z.array(fieldSchema).min(1),
  publishedAt: z.string(),
});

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
