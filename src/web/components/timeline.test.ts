import { expect, it } from 'vitest';
import type { TraceEvent } from '../../simulator/trace';
import { describeEvent, findOfflineTimes } from './timeline';

const event = (kind: TraceEvent['kind'], place: TraceEvent['place'] = 0): TraceEvent => ({
  at: 0,
  place,
  kind,
  text: kind,
});

it('finds each stretch without signal, including one that has not ended', () => {
  const events = [
    event('went-offline'),
    event('went-offline', 1),
    event('came-online'),
    event('went-offline'),
  ];
  expect(findOfflineTimes(events)).toEqual([
    { place: 0, from: 0, to: 2 },
    { place: 1, from: 1, to: null },
    { place: 0, from: 3, to: null },
  ]);
});

it('names whoever receives a reply, not the server that sent it', () => {
  const lanes = [
    { place: 0, name: 'Asha' },
    { place: 'server' as const, name: 'Server' },
  ];
  const reply = { ...event('replied', 'server'), to: 0, text: 'Receives 1 answer' };
  expect(describeEvent(lanes, reply)).toBe('Asha: Receives 1 answer');
});
