import { describe, expect, it } from 'vitest';
import type { Rule } from './checks';
import { checkLogStorage } from './log-storage-tests';
import { createMemoryLog } from './memory-log';
import { brokenMethods, type SyncMethod } from './methods';
import { runSchedule } from './run';

async function runSeeds(count: number, method?: SyncMethod) {
  const results = [];
  for (let seed = 1; seed <= count; seed++) results.push(await runSchedule(seed, method));
  return results;
}

it('stores the log in memory exactly as the real server does', () => {
  checkLogStorage(createMemoryLog());
});

describe('the simulator', () => {
  it('plays the same seed the same way twice', async () => {
    expect(await runSchedule(42)).toEqual(await runSchedule(42));
    expect((await runSchedule(43)).trace).not.toEqual((await runSchedule(42)).trace);
  });

  it('really does cause trouble', async () => {
    const results = await runSeeds(50);
    const kinds = new Set(results.flatMap((result) => result.trace.map((event) => event.kind)));
    expect([...kinds].sort()).toEqual([
      'came-online',
      'clock-changed',
      'copied',
      'crashed',
      'form-published',
      'lost',
      'replied',
      'restarted',
      'saved',
      'sent',
      'went-offline',
    ]);
  });

  it('finds nothing wrong with the real sync code', async () => {
    const failed = (await runSeeds(500)).filter((result) => result.failures.length > 0);
    expect(failed.map(({ seed, failures }) => ({ seed, failures }))).toEqual([]);
  });
});

/** If the simulator missed these, its passes would prove nothing. */
describe('catching sync methods that are broken on purpose', () => {
  it.each<[keyof typeof brokenMethods, Rule]>([
    ['newest-clock-wins', 'no-silent-loss'],
    ['confirm-before-saving', 'server-durability'],
    ['keep-duplicates', 'repeat-safety'],
    ['drop-what-does-not-fit', 'no-silent-loss'],
  ])('catches "%s" with the %s rule', async (name, rule) => {
    const results = await runSeeds(150, brokenMethods[name]);
    const caught = results.flatMap((result) => result.failures.map((failure) => failure.rule));
    expect(caught).toContain(rule);
  });
});
