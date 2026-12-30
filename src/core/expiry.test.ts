import { expect, it } from 'vitest';
import { expiresAt, shouldNoteUse } from './expiry';

const hour = 3_600_000;
const start = Date.UTC(2026, 11, 1);

it('ends a demo after 24 hours, however much it is used', () => {
  const demo = { demo: true, createdAt: start, lastUsedAt: start + 20 * hour };
  expect(expiresAt(demo)).toBe(start + 24 * hour);
  expect(shouldNoteUse(demo, start + 23 * hour)).toBe(false);
});

it('counts 30 days from the last use for other projects', () => {
  const project = { demo: false, createdAt: start, lastUsedAt: start + 10 * 24 * hour };
  expect(expiresAt(project)).toBe(start + 40 * 24 * hour);
});

it('notes the use of a project at most once an hour', () => {
  const project = { demo: false, createdAt: start, lastUsedAt: start };
  expect(shouldNoteUse(project, start + hour - 1)).toBe(false);
  expect(shouldNoteUse(project, start + hour)).toBe(true);
});
