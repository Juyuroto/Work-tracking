import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectPages, flattenPages, nextPageParam } from './pagination.ts';

test('nextPageParam renvoie le curseur tel quel, undefined en fin de liste', () => {
  assert.equal(nextPageParam({ items: [], next_cursor: 'eyJpIjo0Mn0' }), 'eyJpIjo0Mn0');
  assert.equal(nextPageParam({ items: [], next_cursor: null }), undefined);
});

test('flattenPages concatène les pages dans l’ordre', () => {
  assert.deepEqual(
    flattenPages([
      { items: [1, 2], next_cursor: 'a' },
      { items: [3], next_cursor: null },
    ]),
    [1, 2, 3],
  );
  assert.deepEqual(flattenPages(undefined), []);
});

test('collectPages suit les curseurs jusqu’à la fin et plafonne le nombre de pages', async () => {
  const seen: (string | undefined)[] = [];
  const pages: Record<string, { items: number[]; next_cursor: string | null }> = {
    start: { items: [1], next_cursor: 'a' },
    a: { items: [2, 3], next_cursor: null },
  };
  const items = await collectPages(async (cursor) => {
    seen.push(cursor);
    return pages[cursor ?? 'start'] as { items: number[]; next_cursor: string | null };
  });
  assert.deepEqual(items, [1, 2, 3]);
  assert.deepEqual(seen, [undefined, 'a']);

  let calls = 0;
  await collectPages(async () => {
    calls += 1;
    return { items: [calls], next_cursor: 'x' };
  }, 3);
  assert.equal(calls, 3);
});
