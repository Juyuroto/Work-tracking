import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flattenPages, nextPageParam } from './pagination.ts';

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
