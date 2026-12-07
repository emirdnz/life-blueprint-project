import { expect, it } from 'vitest';
import { carryOver } from './carryOver';

const item = (id: string, value = 1) => ({ id, value });
const apply = (
  before: ReturnType<typeof item>[],
  after: ReturnType<typeof item>[],
  latest: ReturnType<typeof item>[],
) => carryOver(before, after, latest, (i) => i.id);

it('saves exactly the new list when nothing else changed', () => {
  const before = [item('a'), item('b'), item('c')];
  for (const after of [
    [item('a'), item('b', 2), item('c')],
    [item('a'), item('c')],
    [item('a'), item('b'), item('c'), item('d')],
    [],
  ]) {
    expect(apply(before, after, before)).toEqual(after);
  }
});

it('keeps what arrived from another device in the meantime', () => {
  const before = [item('a'), item('b')];
  const latest = [item('a', 5), item('b'), item('phone')];
  expect(apply(before, [item('a'), item('b'), item('new')], latest)).toEqual([
    item('a', 5),
    item('b'),
    item('phone'),
    item('new'),
  ]);
  expect(apply(before, [item('a')], latest)).toEqual([item('a', 5), item('phone')]);
});

it('does not bring back what another device deleted, unless it was changed here', () => {
  const before = [item('a'), item('b')];
  expect(apply(before, [item('a', 2), item('b')], [item('a')])).toEqual([item('a', 2)]);
  expect(apply(before, [item('a'), item('b', 2)], [item('a')])).toEqual([item('a'), item('b', 2)]);
});
