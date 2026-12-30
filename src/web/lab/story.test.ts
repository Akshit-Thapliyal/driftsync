import { expect, it } from 'vitest';
import { brokenMethods } from '../../simulator/methods';
import { runSchedule } from '../../simulator/run';
import { chooseFailure, findStart, tellStory } from './story';

async function firstFailure(method: keyof typeof brokenMethods) {
  for (let seed = 1; seed <= 200; seed++) {
    const { failures, trace } = await runSchedule(seed, brokenMethods[method]);
    const failure = chooseFailure(failures);
    if (failure) return { failure, trace };
  }
  throw new Error(`${method} never failed`);
}

it('tells a much shorter story that still starts with the lost answer', async () => {
  const { failure, trace } = await firstFailure('newest-clock-wins');
  const story = tellStory(trace, failure);
  expect(story.length).toBeLessThan(trace.length);
  expect(trace).toEqual(expect.arrayContaining(story));

  const [lostEdit = ''] = failure.edits;
  const saved = story[findStart(story, failure)];
  expect(saved?.kind).toBe('saved');
  expect(saved?.opIds).toContain(lostEdit.split(' by ')[0]);
});

it('includes the other answer that pushed the lost one out', async () => {
  const { failure, trace } = await firstFailure('newest-clock-wins');
  const story = tellStory(trace, failure);
  expect(story.filter(({ kind }) => kind === 'saved').length).toBeGreaterThan(1);
});

it.each(Object.keys(brokenMethods) as (keyof typeof brokenMethods)[])(
  'has something to show for "%s"',
  async (method) => {
    const { failure, trace } = await firstFailure(method);
    expect(tellStory(trace, failure).length).toBeGreaterThan(0);
  },
);

it('tells the whole day when no single answer can be blamed', async () => {
  const { trace } = await runSchedule(1);
  const failure = { rule: 'convergence' as const, detail: '', edits: [] };
  expect(tellStory(trace, failure)).toEqual(trace);
});
