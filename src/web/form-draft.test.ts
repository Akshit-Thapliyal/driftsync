import { expect, it } from 'vitest';
import type { FormChange } from '../core/form';
import { formV1, operation } from '../simulator/fixtures';
import { measureImpact } from './form-draft';

const askAboutBlocked: FormChange = {
  kind: 'replace-choices',
  fieldId: 'fire-exit',
  choices: [
    { id: 'clear', label: 'Clear' },
    { id: 'damaged', label: 'Damaged' },
  ],
  retired: { blocked: null },
};

it('counts a new answer for review even when the same draft takes another one away', () => {
  const operations = [
    operation('device-aaaa:1', { value: 'Mill' }),
    operation('device-bbbb:1', { value: 'Old mill' }),
    operation('device-aaaa:2', { fieldId: 'fire-exit', value: 'blocked' }),
  ];
  const removeSite: FormChange = { kind: 'remove', fieldId: 'site' };
  const impact = measureImpact(operations, [formV1], [removeSite, askAboutBlocked]);
  expect(impact?.needsPerson).toBe(1);
});
