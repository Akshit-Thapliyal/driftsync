import { describe, expect, it } from 'vitest';
import { distinctValues, findCurrent, sortHistory, type Edit } from './merge';

function edit(
  opId: string,
  value: Edit['value'],
  parents: string[] = [],
  savedAt = '2026-12-01',
): Edit {
  return { opId, value, parents, savedAt, author: 'Asha', formVersion: 1 };
}

const values = (edits: Edit[]) => distinctValues(findCurrent(edits));

describe('finding the current answer', () => {
  it('replaces an edit the author had seen', () => {
    expect(values([edit('a:1', 'Old'), edit('b:1', 'New', ['a:1'])])).toEqual(['New']);
  });

  it('keeps both values when two devices edit without seeing each other', () => {
    const edits = [
      edit('a:1', 'Start'),
      edit('a:2', 'Mira', ['a:1']),
      edit('b:1', 'Meera', ['a:1']),
    ];
    expect(values(edits)).toEqual(['Mira', 'Meera']);
  });

  it('keeps all three values of a three-way conflict', () => {
    expect(values([edit('a:1', 'One'), edit('b:1', 'Two'), edit('c:1', 'Three')])).toHaveLength(3);
  });

  it('treats the same answer from two people as agreement', () => {
    expect(values([edit('a:1', 'Clear'), edit('b:1', 'Clear')])).toEqual(['Clear']);
  });

  it('settles a conflict when someone who saw both sides decides', () => {
    const edits = [edit('a:1', 'Mira'), edit('b:1', 'Meera'), edit('c:1', 'Meera', ['a:1', 'b:1'])];
    expect(values(edits)).toEqual(['Meera']);
  });

  it('reopens the conflict when a late edit had not seen the decision', () => {
    const edits = [
      edit('a:1', 'Mira'),
      edit('b:1', 'Meera'),
      edit('c:1', 'Meera', ['a:1', 'b:1']),
      edit('a:2', 'Myra', ['a:1']),
    ];
    expect(values(edits)).toEqual(['Myra', 'Meera']);
  });

  it('treats clearing an answer as an edit, not as nothing', () => {
    expect(values([edit('a:1', 'Mira'), edit('b:1', null)])).toEqual(['Mira', null]);
  });

  it('ignores clocks completely', () => {
    const newerClockButReplaced = edit('a:1', 'Old', [], '2099-01-01');
    expect(values([newerClockButReplaced, edit('b:1', 'New', ['a:1'], '2001-01-01')])).toEqual([
      'New',
    ]);
  });

  it('gives the same result for every arrival order and for repeats', () => {
    const edits = [
      edit('a:1', 'Start'),
      edit('a:2', 'Mira', ['a:1']),
      edit('b:1', 'Meera', ['a:1']),
      edit('c:1', 'Myra', ['a:2', 'b:1']),
      edit('b:2', 'Maya', ['b:1']),
    ];
    const expected = { current: findCurrent(edits), history: sortHistory(edits) };
    for (const order of allOrders(edits)) {
      expect({ current: findCurrent(order), history: sortHistory(order) }).toEqual(expected);
    }
  });

  it('works when the replaced edit has not arrived yet', () => {
    expect(values([edit('b:1', 'New', ['a:1'])])).toEqual(['New']);
  });
});

describe('sorting history', () => {
  it('puts every edit after the ones it replaced, whatever the clocks say', () => {
    const edits = [
      edit('z:1', 'Third', ['b:1'], '2020-01-01'),
      edit('b:1', 'Second', ['y:1'], '2030-01-01'),
      edit('y:1', 'First', [], '2040-01-01'),
    ];
    expect(sortHistory(edits).map((entry) => entry.value)).toEqual(['First', 'Second', 'Third']);
  });

  it('handles a very long chain without running out of stack', () => {
    const chain = Array.from({ length: 20_000 }, (_, i) =>
      edit(`a:${i + 1}`, `v${i}`, i === 0 ? [] : [`a:${i}`]),
    );
    expect(sortHistory(chain)).toHaveLength(20_000);
  });
});

function allOrders<Item>(items: Item[]): Item[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    allOrders(items.toSpliced(index, 1)).map((rest) => [item, ...rest]),
  );
}
